"use strict";

const { getSql, ASSETS } = require("../../lib/cms.js");

const allowedKeys = new Set(ASSETS.map((asset) => asset.key));

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.statusCode = 405;
    return res.end("Method not allowed.");
  }

  const key = String((req.query && req.query.key) || "");
  if (!allowedKeys.has(key)) {
    res.statusCode = 404;
    return res.end("Not found.");
  }

  try {
    const sql = getSql();
    const rows = await sql.query(
      "SELECT encode(image_data, 'base64') AS data, content_type, file_name FROM portfolio_cms_assets WHERE asset_key = $1 LIMIT 1",
      [key]
    );
    if (!rows.length) {
      res.statusCode = 404;
      return res.end("Not found.");
    }

    const row = rows[0];
    const buffer = Buffer.from(row.data, "base64");
    res.statusCode = 200;
    res.setHeader("Content-Type", row.content_type);
    res.setHeader("Content-Length", String(buffer.length));
    res.setHeader("Content-Disposition", "inline; filename=\"" + String(row.file_name).replace(/["\r\n]/g, "") + "\"");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    return res.end(buffer);
  } catch (error) {
    console.error("Portfolio CMS image delivery error:", error);
    res.statusCode = 500;
    return res.end("Image unavailable.");
  }
};