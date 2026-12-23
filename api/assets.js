"use strict";

const { getSql, send, getSession, sameOrigin, ASSETS } = require("../lib/cms.js");

const allowedKeys = new Set(ASSETS.map((asset) => asset.key));
const allowedTypes = new Set(["image/webp", "image/jpeg", "image/png", "image/avif"]);

module.exports = async function handler(req, res) {
  try {
    const sql = getSql();

    if (req.method === "GET") {
      const rows = await sql.query(
        "SELECT asset_key, file_name, content_type, byte_size, alt_text, updated_at FROM portfolio_cms_assets ORDER BY asset_key ASC"
      );
      const assets = rows.map((row) => ({
        assetKey: row.asset_key,
        fileName: row.file_name,
        contentType: row.content_type,
        bytes: row.byte_size,
        altText: row.alt_text,
        updatedAt: row.updated_at,
        url: "/api/assets/" + encodeURIComponent(row.asset_key) + "?v=" + encodeURIComponent(new Date(row.updated_at).getTime())
      }));
      return send(res, 200, { assets, slots: ASSETS });
    }

    if (req.method !== "POST" && req.method !== "DELETE") {
      res.setHeader("Allow", "GET, POST, DELETE");
      return send(res, 405, { error: "Method not allowed." });
    }

    if (!sameOrigin(req)) return send(res, 403, { error: "Request origin not allowed." });
    if (!getSession(req)) return send(res, 401, { error: "Sign in to manage portfolio images." });

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const key = String(body.assetKey || "");
    if (!allowedKeys.has(key)) return send(res, 400, { error: "Unknown image slot." });

    if (req.method === "DELETE") {
      await sql.query("DELETE FROM portfolio_cms_assets WHERE asset_key = $1", [key]);
      return send(res, 200, { deleted: key });
    }

    const contentType = String(body.contentType || "").toLowerCase();
    const base64 = String(body.base64 || "");
    if (!allowedTypes.has(contentType)) return send(res, 400, { error: "Use a WebP, JPEG, PNG or AVIF image." });
    if (!base64 || base64.length > 5400000 || !/^[A-Za-z0-9+/]+=*$/.test(base64)) {
      return send(res, 400, { error: "The selected image is invalid or too large." });
    }

    const image = Buffer.from(base64, "base64");
    if (!image.length || image.length > 4000000) {
      return send(res, 413, { error: "Keep each optimized image below 4 MB." });
    }

    const fileName = String(body.fileName || "portfolio-image").replace(/[^\w.-]+/g, "-").slice(0, 120);
    const altText = String(body.altText || "").trim().slice(0, 220);
    const rows = await sql.query(
      "INSERT INTO portfolio_cms_assets (asset_key, file_name, content_type, image_data, byte_size, alt_text, updated_at) " +
      "VALUES ($1, $2, $3, decode($4, 'base64'), $5, $6, NOW()) " +
      "ON CONFLICT (asset_key) DO UPDATE SET file_name = EXCLUDED.file_name, content_type = EXCLUDED.content_type, " +
      "image_data = EXCLUDED.image_data, byte_size = EXCLUDED.byte_size, alt_text = EXCLUDED.alt_text, updated_at = NOW() " +
      "RETURNING asset_key, file_name, content_type, byte_size, alt_text, updated_at",
      [key, fileName, contentType, base64, image.length, altText]
    );

    const row = rows[0];
    return send(res, 200, {
      saved: true,
      asset: {
        assetKey: row.asset_key,
        fileName: row.file_name,
        contentType: row.content_type,
        bytes: row.byte_size,
        altText: row.alt_text,
        updatedAt: row.updated_at,
        url: "/api/assets/" + encodeURIComponent(row.asset_key) + "?v=" + encodeURIComponent(new Date(row.updated_at).getTime())
      }
    });
  } catch (error) {
    console.error("Portfolio CMS asset error:", error);
    return send(res, 500, { error: "The image could not be saved. Please try again." });
  }
};