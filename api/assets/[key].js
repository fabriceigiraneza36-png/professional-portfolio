"use strict";

const { getSql, ASSETS } = require("../../lib/cms.js");

const allowedKeys = new Set(ASSETS.map((asset) => asset.key));
const fallbacks = {
  "hero-portrait": "https://res.cloudinary.com/mcrxhhen/image/upload/c_fill,g_face,w_1000,h_1200,b_rgb:080a09,f_auto,q_auto/v1797329529/ce0f3517ca896eac7772cadf4c67aa0d41/team/53e01752-e3fa-4f14-8faa-8dd5fa0f23ec-1797329528671-u2hvku.jpg",
  "site-icon": "https://res.cloudinary.com/mcrxhhen/image/upload/c_fill,g_face,w_192,h_192,b_rgb:07110f,f_png,q_auto/v1797329529/ce0f3517ca896eac7772cadf4c67aa0d41/team/53e01752-e3fa-4f14-8faa-8dd5fa0f23ec-1797329528671-u2hvku.jpg"
};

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
      if (fallbacks[key]) {
        res.statusCode = 302;
        res.setHeader("Location", fallbacks[key]);
        res.setHeader("Cache-Control", "public, max-age=60, must-revalidate");
        return res.end();
      }
      res.statusCode = 404;
      res.setHeader("Cache-Control", "no-store");
      return res.end("Not found.");
    }

    const row = rows[0];
    const buffer = Buffer.from(row.data, "base64");
    res.statusCode = 200;
    res.setHeader("Content-Type", row.content_type);
    res.setHeader("Content-Length", String(buffer.length));
    res.setHeader("Content-Disposition", "inline; filename=\"" + String(row.file_name).replace(/["\r\n]/g, "") + "\"");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const isSocialPreview = req.query && req.query.social === "1";
    res.setHeader("Cache-Control", isSocialPreview ? "public, max-age=60, must-revalidate" : "public, max-age=31536000, immutable");
    return res.end(buffer);
  } catch (error) {
    console.error("Portfolio CMS image delivery error:", error);
    res.statusCode = 500;
    return res.end("Image unavailable.");
  }
};