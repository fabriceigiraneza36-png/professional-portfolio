"use strict";

const { getSql, send, getSession, sameOrigin } = require("../lib/cms.js");
const { DEFAULT_CONTENT, cleanContent } = require("../lib/content.js");

module.exports = async function handler(req, res) {
  try {
    const sql = getSql();

    if (req.method === "GET") {
      const rows = await sql.query(
        "SELECT content_value, updated_at FROM portfolio_cms_content WHERE content_key = $1 LIMIT 1",
        ["main"]
      );
      const stored = rows.length && rows[0].content_value && typeof rows[0].content_value === "object"
        ? rows[0].content_value
        : {};
      return send(res, 200, {
        content: Object.assign({}, DEFAULT_CONTENT, stored),
        updatedAt: rows.length ? rows[0].updated_at : null
      });
    }

    if (req.method !== "PUT") {
      res.setHeader("Allow", "GET, PUT");
      return send(res, 405, { error: "Method not allowed." });
    }

    if (!sameOrigin(req)) return send(res, 403, { error: "Request origin not allowed." });
    const session = getSession(req);
    if (!session) return send(res, 401, { error: "Sign in to edit portfolio content." });

    const body = req.body && typeof req.body === "object" ? req.body : {};
    let content;
    try {
      content = cleanContent(body.content);
    } catch (error) {
      return send(res, 400, { error: error.message || "Some content fields are invalid." });
    }

    const rows = await sql.query(
      "INSERT INTO portfolio_cms_content (content_key, content_value, updated_at) " +
      "VALUES ($1, $2::jsonb, NOW()) " +
      "ON CONFLICT (content_key) DO UPDATE SET content_value = EXCLUDED.content_value, updated_at = NOW() " +
      "RETURNING updated_at",
      ["main", JSON.stringify(content)]
    );

    return send(res, 200, {
      saved: true,
      content,
      updatedAt: rows[0] ? rows[0].updated_at : new Date().toISOString()
    });
  } catch (error) {
    console.error("Portfolio CMS content error:", error);
    return send(res, 500, { error: "Portfolio content could not be saved. Please try again." });
  }
};