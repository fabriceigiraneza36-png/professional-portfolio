"use strict";

const crypto = require("node:crypto");
const { neon } = require("@neondatabase/serverless");

let cachedSql;
const COOKIE_NAME = "portfolio_cms_session";
const SESSION_SECONDS = 60 * 60 * 12;

function getSql() {
  if (!process.env.PORTFOLIO_DATABASE_URL) throw new Error("Portfolio database is not configured.");
  if (!cachedSql) cachedSql = neon(process.env.PORTFOLIO_DATABASE_URL);
  return cachedSql;
}

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

function safeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string") return false;
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function readCookies(req) {
  const result = {};
  String(req.headers.cookie || "").split(";").forEach((part) => {
    const index = part.indexOf("=");
    if (index < 0) return;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (name) result[name] = value;
  });
  return result;
}

function sign(value) {
  return crypto.createHmac("sha256", process.env.PORTFOLIO_CMS_SESSION_SECRET || "")
    .update(value)
    .digest("base64url");
}

function issueSession() {
  const payload = Buffer.from(JSON.stringify({
    role: "owner",
    exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS
  })).toString("base64url");
  return payload + "." + sign(payload);
}

function getSession(req) {
  const token = readCookies(req).portfolio_cms_session;
  if (!token || !process.env.PORTFOLIO_CMS_SESSION_SECRET) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !safeEqual(parts[1], sign(parts[0]))) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    if (payload.role !== "owner" || !Number.isFinite(payload.exp) ||
        payload.exp < Math.floor(Date.now() / 1000)) return null;
    return { role: "owner" };
  } catch {
    return null;
  }
}

function setSessionCookie(res) {
  res.setHeader("Set-Cookie",
    "portfolio_cms_session=" + issueSession() + "; Path=/; Max-Age=" + SESSION_SECONDS + "; HttpOnly; Secure; SameSite=Strict");
}

function clearSessionCookie(res) {
  res.setHeader("Set-Cookie",
    "portfolio_cms_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict");
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return "scrypt$" + salt + "$" + hash;
}

function verifyPassword(password, stored) {
  if (typeof stored !== "string") return false;
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  try {
    const expected = Buffer.from(parts[2], "hex");
    const actual = crypto.scryptSync(password, parts[1], expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

const ASSETS = [
  { key: "hero-portrait", label: "Hero portrait", note: "The large portrait beside the introduction on the home screen." },
  { key: "about-portrait", label: "About portrait", note: "The portrait used on the story/about screen." },
  { key: "loader-logo", label: "Loader portrait", note: "A clear, high-resolution portrait of Fabrice used in the opening animation." },
  { key: "site-icon", label: "Site icon", note: "The browser tab icon and mobile home-screen icon." }
];

module.exports = {
  getSql, send, safeEqual, getSession, setSessionCookie, clearSessionCookie,
  sameOrigin, hashPassword, verifyPassword, ASSETS
};