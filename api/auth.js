"use strict";

const crypto = require("node:crypto");
const {
  getSql, send, safeEqual, getSession, setSessionCookie, clearSessionCookie,
  sameOrigin, hashPassword, verifyPassword
} = require("../lib/cms.js");

function loginFingerprint(req, email) {
  const forwarded = String(req.headers["x-forwarded-for"] || "");
  const ip = (forwarded.split(",")[0] || (req.socket && req.socket.remoteAddress) || "unknown").trim().slice(0, 100);
  return crypto.createHash("sha256").update(email + "|" + ip).digest("hex");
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
      const rows = await sql.query("SELECT email FROM portfolio_cms_admins ORDER BY id ASC LIMIT 1");
      const session = getSession(req);
      return send(res, 200, {
        setupRequired: rows.length === 0,
        authenticated: Boolean(session),
        user: session ? { email: session.email } : null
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

      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return send(res, 400, { error: "Enter a valid email address." });
      }
      if (password.length < 3 || password.length > 200) {
        return send(res, 400, { error: "Password must contain at least 3 characters." });
      }

      const created = await sql.query(
        "INSERT INTO portfolio_cms_admins (email, password_hash) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING email",
        [email, hashPassword(password)]
      );
      if (!created.length) return send(res, 409, { error: "An administrator has already been created." });

      setSessionCookie(res, email);
      return send(res, 201, { authenticated: true, user: { email } });
    }

    if (body.action === "login") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      if (!email || password.length > 200) return send(res, 400, { error: "Enter your administrator credentials." });

      const fingerprint = loginFingerprint(req, email);
      if (await isRateLimited(sql, fingerprint)) {
        return send(res, 429, { error: "Too many attempts. Please try again in 15 minutes." });
      }

      const rows = await sql.query(
        "SELECT email, password_hash FROM portfolio_cms_admins ORDER BY id ASC LIMIT 1"
      );
      if (!rows.length) return send(res, 409, { setupRequired: true, error: "Create the first administrator first." });

      if (rows[0].email !== email || !verifyPassword(password, rows[0].password_hash)) {
        await recordFailedLogin(sql, fingerprint);
        return send(res, 401, { error: "The email or password is incorrect." });
      }

      await sql.query("DELETE FROM portfolio_cms_login_limits WHERE fingerprint = $1", [fingerprint]);
      await sql.query("UPDATE portfolio_cms_admins SET last_login_at = NOW() WHERE email = $1", [email]);
      setSessionCookie(res, email);
      return send(res, 200, { authenticated: true, user: { email } });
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