"use strict";

const { getSql } = require("../lib/cms.js");
const fallbackIcon = "https://res.cloudinary.com/mcrxhhen/image/upload/c_fill,g_face,w_192,h_192,b_rgb:07110f,f_png,q_auto/v1797329529/ce0f3517ca896eac7772cadf4c67aa0d41/team/53e01752-e3fa-4f14-8faa-8dd5fa0f23ec-1797329528671-u2hvku.jpg";

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.statusCode = 405;
    return res.end();
  }
  try {
    const sql = getSql();
    const rows = await sql.query(
      "SELECT content_type, updated_at FROM portfolio_cms_assets WHERE asset_key = $1 LIMIT 1",
      ["site-icon"]
    );
    const custom = rows.length > 0;
    const iconUrl = custom
      ? "/api/assets/site-icon?v=" + encodeURIComponent(new Date(rows[0].updated_at).getTime())
      : fallbackIcon;
    const iconType = custom ? rows[0].content_type : "image/png";
    const manifest = {
      id: "/",
      name: "Fabrice IGIRANEZA — Founder & Managing Director, Altuvera Safaris",
      short_name: "Fabrice IGIRANEZA",
      description: "Tourism specialist and Founder & Managing Director of Altuvera Safaris, creating thoughtful journeys across East Africa.",
      start_url: "/",
      scope: "/",
      display: "standalone",
      background_color: "#f4f3eb",
      theme_color: "#f4f3eb",
      icons: [
        { src: iconUrl, sizes: "192x192", type: iconType, purpose: "any maskable" },
        { src: iconUrl, sizes: "512x512", type: iconType, purpose: "any maskable" }
      ]
    };
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    return res.end(JSON.stringify(manifest));
  } catch (error) {
    console.error("Portfolio manifest error:", error);
    res.statusCode = 500;
    return res.end(JSON.stringify({ error: "Manifest unavailable." }));
  }
};