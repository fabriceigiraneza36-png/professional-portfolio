"use strict";

const ORIGIN = "https://fabrice36.vercel.app";
const PUBLIC_SHOTS = "https://pub-f48ee2024d3a41c5ba0bc4e7b2fe6c38.r2.dev";
const MANIFEST_KEY = "portfolio/workshots/live/manifest.json";
const STATUS_KEY = "portfolio/workshots/live/refresh-state.json";
const REFRESH_INTERVAL = 10 * 60 * 1000;
const TARGETS = [
  { key: "altuvera-home", url: "https://www.altuverasafaris.com/" },
  { key: "altuvera-destinations", url: "https://www.altuverasafaris.com/destinations" },
  { key: "volcanoes-national-park", url: "https://www.altuverasafaris.com/destinations/volcanoes-national-park" },
  { key: "altuvera-about", url: "https://www.altuverasafaris.com/about" }
];

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store, max-age=0",
      "x-content-type-options": "nosniff"
    }
  });
}

async function readJson(bucket, key, fallback) {
  const object = await bucket.get(key);
  if (!object) return fallback;
  try {
    return await object.json();
  } catch {
    return fallback;
  }
}

async function writeJson(bucket, key, value) {
  await bucket.put(key, JSON.stringify(value), {
    httpMetadata: {
      contentType: "application/json",
      cacheControl: "no-store, max-age=0"
    }
  });
}

function visitorLocation(request) {
  const geo = request.cf || {};
  return jsonResponse({
    city: String(geo.city || "").trim(),
    region: String(geo.region || "").trim(),
    countryCode: String(geo.country || "").trim().toUpperCase(),
    timezone: String(geo.timezone || "").trim(),
    fetchedAt: new Date().toISOString()
  });
}

async function workshotManifest(env) {
  const [manifest, status] = await Promise.all([
    readJson(env.PORTFOLIO_SHOTS, MANIFEST_KEY, { screenshots: {}, updatedAt: null }),
    readJson(env.PORTFOLIO_SHOTS, STATUS_KEY, { state: "idle", updatedAt: null })
  ]);
  return jsonResponse({
    screenshots: manifest.screenshots || {},
    updatedAt: manifest.updatedAt || null,
    status
  });
}

async function captureWorkshots(env) {
  const current = await readJson(env.PORTFOLIO_SHOTS, MANIFEST_KEY, { screenshots: {} });
  const screenshots = Object.assign({}, current.screenshots || {});
  const captured = [];
  const failures = [];

  const results = [];
  for (let index = 0; index < TARGETS.length; index += 1) {
    const target = TARGETS[index];
    try {
      let image = null;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        image = await env.BROWSER.quickAction("screenshot", {
          url: target.url,
          viewport: { width: 1440, height: 1000, deviceScaleFactor: 1 },
          gotoOptions: { waitUntil: "load", timeout: 45000 },
          waitForTimeout: 1300,
          screenshotOptions: {
            type: "jpeg",
            quality: 84,
            fullPage: false,
            encoding: "binary"
          }
        });
        if (image && image.status !== 429) break;
        if (attempt < 2) {
          const retryAfter = Number(image && image.headers && image.headers.get("retry-after") || 0) * 1000;
          const backoff = Math.max(retryAfter, attempt === 0 ? 10000 : 20000);
          await new Promise((resolve) => setTimeout(resolve, backoff));
        }
      }

      if (!image || !image.ok) {
        const status = image && image.status ? image.status : "unknown";
        throw new Error("Browser capture failed for " + target.key + " (" + status + ").");
      }
      const bytes = await image.arrayBuffer();
      if (bytes.byteLength < 5000) throw new Error("Capture was unexpectedly small for " + target.key + ".");

      const timestamp = Date.now();
      const objectKey = "portfolio/workshots/live/" + target.key + "-" + timestamp + ".jpg";
      const contentType = image.headers.get("content-type") || "image/jpeg";
      const previousObjectKey = screenshots[target.key] && screenshots[target.key].objectKey || null;
      const updatedAt = new Date(timestamp).toISOString();
      const liveEntry = {
        url: PUBLIC_SHOTS + "/" + objectKey + "?v=" + timestamp,
        objectKey,
        updatedAt
      };
      await env.PORTFOLIO_SHOTS.put(objectKey, bytes, {
        httpMetadata: {
          contentType: contentType.includes("image/") ? contentType : "image/jpeg",
          cacheControl: "public, max-age=31536000, immutable"
        }
      });
      screenshots[target.key] = liveEntry;
      await writeJson(env.PORTFOLIO_SHOTS, MANIFEST_KEY, {
        screenshots,
        updatedAt
      });
      results.push({
        status: "fulfilled",
        value: {
          key: target.key,
          objectKey,
          previousObjectKey,
          url: liveEntry.url,
          updatedAt
        }
      });
    } catch (error) {
      results.push({ status: "rejected", reason: error });
    }
  }

  for (let index = 0; index < results.length; index += 1) {
    const result = results[index];
    if (result.status === "fulfilled") {
      const item = result.value;
      captured.push(item);
      screenshots[item.key] = {
        url: item.url,
        objectKey: item.objectKey,
        updatedAt: item.updatedAt
      };
    } else {
      failures.push({
        key: TARGETS[index].key,
        message: String(result.reason && result.reason.message || "Capture failed.")
      });
    }
  }

  const completedAt = new Date().toISOString();
  if (captured.length) {
    await writeJson(env.PORTFOLIO_SHOTS, MANIFEST_KEY, {
      screenshots,
      updatedAt: completedAt
    });
    for (const item of captured) {
      if (item.previousObjectKey && item.previousObjectKey !== item.objectKey) {
        await env.PORTFOLIO_SHOTS.delete(item.previousObjectKey).catch(() => {});
      }
    }
  }

  const finalState = {
    state: captured.length === TARGETS.length ? "ready" : captured.length ? "partial" : "failed",
    captured: captured.length,
    total: TARGETS.length,
    errors: failures,
    updatedAt: completedAt
  };
  await writeJson(env.PORTFOLIO_SHOTS, STATUS_KEY, finalState);
}

async function startWorkshotRefresh(request, env, context, incoming) {
  const origin = request.headers.get("origin");
  if (origin && origin !== incoming.origin) {
    return jsonResponse({ error: "Origin not allowed." }, 403);
  }

  const state = await readJson(env.PORTFOLIO_SHOTS, STATUS_KEY, { state: "idle" });
  const now = Date.now();
  const startedAt = state.startedAt ? Date.parse(state.startedAt) : 0;
  if (state.state === "refreshing" && startedAt && now - startedAt < 120000) {
    return jsonResponse({ state: "refreshing", startedAt: state.startedAt }, 202);
  }

  const lastCompleted = state.updatedAt ? Date.parse(state.updatedAt) : 0;
  const cooldown = state.state === "ready"
    ? REFRESH_INTERVAL
    : state.state === "partial" || state.state === "failed" ? 60000 : 0;
  if (lastCompleted && now - lastCompleted < cooldown) {
    return jsonResponse({
      state: state.state,
      updatedAt: state.updatedAt,
      captured: state.captured || 0,
      total: TARGETS.length
    });
  }

  const running = { state: "refreshing", startedAt: new Date(now).toISOString() };
  await writeJson(env.PORTFOLIO_SHOTS, STATUS_KEY, running);
  context.waitUntil(captureWorkshots(env).catch(async (error) => {
    await writeJson(env.PORTFOLIO_SHOTS, STATUS_KEY, {
      state: "failed",
      captured: 0,
      total: TARGETS.length,
      errors: [{ message: String(error && error.message || "Capture batch failed.") }],
      updatedAt: new Date().toISOString()
    });
  }));
  return jsonResponse(running, 202);
}

export default {
  async fetch(request, env, context) {
    const incoming = new URL(request.url);

    if (incoming.pathname === "/api/visitor-location" && request.method === "GET") {
      return visitorLocation(request);
    }

    if (incoming.pathname === "/api/workshots/manifest" && request.method === "GET") {
      return workshotManifest(env);
    }

    if (incoming.pathname === "/api/workshots/refresh" && request.method === "POST") {
      return startWorkshotRefresh(request, env, context, incoming);
    }

    const target = new URL(incoming.pathname + incoming.search, ORIGIN);
    const headers = new Headers(request.headers);

    // The upstream Host is derived from ORIGIN. Forward the visitor origin
    // for diagnostics, but use the upstream origin for the CMS same-origin guard.
    headers.delete("host");
    headers.set("x-forwarded-host", incoming.host);
    headers.set("x-forwarded-proto", incoming.protocol.slice(0, -1));

    const clientIp = request.headers.get("cf-connecting-ip");
    if (clientIp) {
      headers.set("x-forwarded-for", clientIp);
      headers.set("x-real-ip", clientIp);
    }

    if (headers.has("origin")) headers.set("origin", ORIGIN);
    const referer = headers.get("referer");
    if (referer) {
      try {
        const parsed = new URL(referer);
        if (parsed.host === incoming.host) {
          headers.set("referer", ORIGIN + parsed.pathname + parsed.search + parsed.hash);
        }
      } catch {
        headers.delete("referer");
      }
    }

    const init = {
      method: request.method,
      headers,
      redirect: "manual"
    };
    if (request.method !== "GET" && request.method !== "HEAD") {
      init.body = request.body;
    }

    try {
      const upstream = await fetch(new Request(target.toString(), init));
      const responseHeaders = new Headers(upstream.headers);
      responseHeaders.set("x-portfolio-edge", "cloudflare");
      responseHeaders.set(
        "x-robots-tag",
        "noindex, nofollow, noarchive, nosnippet, noimageindex"
      );
      responseHeaders.delete("content-length");
      responseHeaders.delete("content-encoding");

      const location = responseHeaders.get("location");
      if (location) {
        try {
          const destination = new URL(location, ORIGIN);
          if (destination.hostname === "vercel.app" ||
              destination.hostname.endsWith(".vercel.app")) {
            responseHeaders.set(
              "location",
              incoming.origin + destination.pathname + destination.search + destination.hash
            );
          }
        } catch {
          // Preserve non-URL Location values unchanged.
        }
      }

      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: responseHeaders
      });
    } catch (error) {
      console.error("Portfolio origin request failed:", error);
      return new Response("The portfolio is temporarily unavailable. Please try again shortly.", {
        status: 502,
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "no-store",
          "x-portfolio-edge": "cloudflare",
          "x-robots-tag": "noindex, nofollow, noarchive"
        }
      });
    }
  }
};
