"use strict";

const crypto = require("node:crypto");
const {
  getSql, send, safeEqual, getSession, setSessionCookie, clearSessionCookie,
  sameOrigin, hashPassword, verifyPassword
} = require("../lib/cms.js");

function loginFingerprint(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "");
  const ip = (forwarded.split(",")[0] || (req.socket && req.socket.remoteAddress) || "unknown")
    .trim().slice(0, 100);
  return crypto.createHash("sha256").update(ip).digest("hex");
}

function normalizeAccessWord(value) {
  return String(value || "")
    .normalize("NFKC")
    .toLocaleLowerCase("en-US")
    .replace(/[\s\p{Cf}]+/gu, "");
}

function validateAccessWord(value, fieldName, optional) {
  const normalized = normalizeAccessWord(value);
  if (!normalized && optional) return "";
  if (!normalized) throw new Error("Enter " + fieldName.toLowerCase() + ".");
  if (normalized.length > 64) throw new Error(fieldName + " must be 64 characters or fewer.");
  return normalized;
}

async function isRateLimited(sql, fingerprint) {
  const rows = await sql.query(
    "SELECT blocked_until FROM portfolio_cms_login_limits WHERE fingerprint = $1 AND blocked_until > NOW() LIMIT 1",
    [fingerprint]
  );
  return rows.length > 0;
}

async function recordFailedLogin(sql, fingerprint) {
  await sql.query(
    "INSERT INTO portfolio_cms_login_limits (fingerprint, attempt_count, window_started_at, blocked_until) " +
    "VALUES ($1, 1, NOW(), NULL) " +
    "ON CONFLICT (fingerprint) DO UPDATE SET " +
    "attempt_count = CASE WHEN portfolio_cms_login_limits.window_started_at < NOW() - INTERVAL '15 minutes' " +
    "THEN 1 ELSE portfolio_cms_login_limits.attempt_count + 1 END, " +
    "window_started_at = CASE WHEN portfolio_cms_login_limits.window_started_at < NOW() - INTERVAL '15 minutes' " +
    "THEN NOW() ELSE portfolio_cms_login_limits.window_started_at END, " +
    "blocked_until = CASE WHEN portfolio_cms_login_limits.window_started_at < NOW() - INTERVAL '15 minutes' " +
    "THEN NULL WHEN portfolio_cms_login_limits.attempt_count + 1 >= 8 " +
    "THEN NOW() + INTERVAL '15 minutes' ELSE portfolio_cms_login_limits.blocked_until END",
    [fingerprint]
  );
}

module.exports = async function handler(req, res) {
  try {
    const sql = getSql();

    if (req.method === "GET") {
      const rows = await sql.query("SELECT id FROM portfolio_cms_admins ORDER BY id ASC LIMIT 1");
      const session = getSession(req);
      return send(res, 200, {
        setupRequired: rows.length === 0,
        authenticated: Boolean(session),
        user: session ? { label: "Portfolio owner" } : null
      });
    }

    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return send(res, 405, { error: "Method not allowed." });
    }
    if (!sameOrigin(req)) return send(res, 403, { error: "Request origin not allowed." });

    const body = req.body && typeof req.body === "object" ? req.body : {};

    if (body.action === "setup") {
      const setupToken = process.env.PORTFOLIO_CMS_SETUP_TOKEN || "";
      if (!setupToken || !safeEqual(body.setupToken, setupToken)) {
        return send(res, 403, { error: "The setup token is invalid." });
      }

      const current = await sql.query("SELECT id FROM portfolio_cms_admins LIMIT 1");
      if (current.length) return send(res, 409, { error: "The initial administrator has already been created." });

      let accessWord;
      let alternateAccessWord;
      try {
        accessWord = validateAccessWord(body.accessWord, "Access word", false);
        alternateAccessWord = validateAccessWord(body.alternateAccessWord, "Second access word", true);
      } catch (error) {
        return send(res, 400, { error: error.message });
      }

      if (alternateAccessWord && safeEqual(accessWord, alternateAccessWord)) {
        return send(res, 400, { error: "Choose two different access words." });
      }

      const created = await sql.query(
        "INSERT INTO portfolio_cms_admins (email, secret_word_hash_1, secret_word_hash_2) " +
        "VALUES (NULL, $1, $2) ON CONFLICT DO NOTHING RETURNING id",
        [hashPassword(accessWord), alternateAccessWord ? hashPassword(alternateAccessWord) : null]
      );
      if (!created.length) return send(res, 409, { error: "An administrator has already been created." });

      setSessionCookie(res);
      return send(res, 201, { authenticated: true, user: { label: "Portfolio owner" } });
    }

    if (body.action === "login") {
      let accessWord;
      try {
        accessWord = validateAccessWord(body.accessWord, "Access word", false);
      } catch (error) {
        return send(res, 400, { error: error.message });
      }

      const fingerprint = loginFingerprint(req);
      if (await isRateLimited(sql, fingerprint)) {
        return send(res, 429, { error: "Too many attempts. Please try again in 15 minutes." });
      }

      const rows = await sql.query(
        "SELECT id, secret_word_hash_1, secret_word_hash_2 FROM portfolio_cms_admins ORDER BY id ASC LIMIT 1"
      );
      if (!rows.length) return send(res, 409, { setupRequired: true, error: "Create the first administrator first." });

      const firstMatch = verifyPassword(accessWord, rows[0].secret_word_hash_1);
      const secondMatch = verifyPassword(accessWord, rows[0].secret_word_hash_2);
      if (!(firstMatch || secondMatch)) {
        await recordFailedLogin(sql, fingerprint);
        return send(res, 401, { error: "That access word was not recognised." });
      }

      await sql.query("DELETE FROM portfolio_cms_login_limits WHERE fingerprint = $1", [fingerprint]);
      await sql.query("UPDATE portfolio_cms_admins SET last_login_at = NOW() WHERE id = $1", [rows[0].id]);
      setSessionCookie(res);
      return send(res, 200, { authenticated: true, user: { label: "Portfolio owner" } });
    }

    if (body.action === "logout") {
      clearSessionCookie(res);
      return send(res, 200, { authenticated: false });
    }

    return send(res, 400, { error: "Unknown authentication action." });
  } catch (error) {
    console.error("Portfolio CMS authentication error:", error);
    return send(res, 500, { error: "The portfolio management service is temporarily unavailable." });
  }
};