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

function staleWorkshotTargets(manifest, now) {
  const screenshots = manifest && manifest.screenshots || {};
  return TARGETS.filter((target) => {
    const entry = screenshots[target.key];
    const updatedAt = entry && Date.parse(entry.updatedAt || "");
    return !updatedAt || now - updatedAt >= REFRESH_INTERVAL;
  });
}

async function listObjectKeys(bucket, prefix) {
  const keys = [];
  let cursor;
  do {
    const page = await bucket.list({
      prefix,
      limit: 1000,
      ...(cursor ? { cursor } : {})
    });
    for (const object of page.objects || []) {
      if (object && object.key) keys.push(object.key);
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return keys;
}

async function deleteObjectKeys(bucket, keys) {
  let deleted = 0;
  for (let index = 0; index < keys.length; index += 1000) {
    const batch = keys.slice(index, index + 1000);
    if (!batch.length) continue;
    await bucket.delete(batch);
    deleted += batch.length;
  }
  return deleted;
}

async function removeOlderWorkshotVersions(env, targetKey, activeObjectKey) {
  const prefix = "portfolio/workshots/live/" + targetKey + "-";
  const keys = await listObjectKeys(env.PORTFOLIO_SHOTS, prefix);
  const oldKeys = keys.filter((key) => key !== activeObjectKey);
  return deleteObjectKeys(env.PORTFOLIO_SHOTS, oldKeys);
}

async function purgeLegacyFallbacksWhenComplete(env, screenshots) {
  const allReady = TARGETS.every((target) => {
    const entry = screenshots && screenshots[target.key];
    return entry && entry.objectKey && entry.url;
  });
  if (!allReady) return 0;

  let removed = 0;
  for (const target of TARGETS) {
    const current = screenshots[target.key] && screenshots[target.key].objectKey;
    if (current) {
      removed += await removeOlderWorkshotVersions(env, target.key, current);
    }
  }

  // The edge worker rewrites the homepage image src values to the active
  // manifest URLs before these old static fallback files are removed.
  const legacyKeys = await listObjectKeys(env.PORTFOLIO_SHOTS, "portfolio/workshots/v2/");
  removed += await deleteObjectKeys(
    env.PORTFOLIO_SHOTS,
    legacyKeys.filter((key) => key.endsWith(".jpg") || key.endsWith(".jpeg") || key.endsWith(".png") || key.endsWith(".webp"))
  );
  return removed;
}

function rewriteWorkshotFallbacks(html, screenshots) {
  let output = html;
  for (const target of TARGETS) {
    const entry = screenshots && screenshots[target.key];
    if (!entry || !entry.url) continue;

    const marker = 'data-workshot-key="' + target.key + '"';
    const markerIndex = output.indexOf(marker);
    if (markerIndex < 0) continue;

    const tagEnd = output.indexOf(">", markerIndex);
    const srcStart = output.indexOf('src="', markerIndex);
    if (srcStart < 0 || tagEnd < srcStart) continue;

    const srcEnd = output.indexOf('"', srcStart + 5);
    if (srcEnd < 0 || srcEnd > tagEnd) continue;

    const replacement = 'data-live-workshot-url="' + entry.url + '" src="' + entry.url + '"';
    output = output.slice(0, srcStart) + replacement + output.slice(srcEnd + 1);
  }
  return output;
}

async function captureOneWorkshot(env, target) {
  const image = await env.BROWSER.quickAction("screenshot", {
    url: target.url,
    viewport: { width: 1440, height: 1000, deviceScaleFactor: 1 },
    gotoOptions: { waitUntil: "domcontentloaded", timeout: 18000 },
    waitForTimeout: 700,
    actionTimeout: 25000,
    screenshotOptions: {
      type: "jpeg",
      quality: 84,
      fullPage: false,
      encoding: "binary"
    }
  });

  if (!image || !image.ok) {
    const status = image && image.status ? image.status : "unknown";
    throw new Error("Browser capture failed for " + target.key + " (" + status + ").");
  }

  const bytes = await image.arrayBuffer();
  if (bytes.byteLength < 5000) {
    throw new Error("Capture was unexpectedly small for " + target.key + ".");
  }

  const current = await readJson(env.PORTFOLIO_SHOTS, MANIFEST_KEY, { screenshots: {} });
  const screenshots = Object.assign({}, current.screenshots || {});
  const previousObjectKey = screenshots[target.key] && screenshots[target.key].objectKey || null;
  const timestamp = Date.now();
  const objectKey = "portfolio/workshots/live/" + target.key + "-" + timestamp + ".jpg";
  const updatedAt = new Date(timestamp).toISOString();
  const entry = {
    url: PUBLIC_SHOTS + "/" + objectKey + "?v=" + timestamp,
    objectKey,
    updatedAt
  };

  await env.PORTFOLIO_SHOTS.put(objectKey, bytes, {
    httpMetadata: {
      contentType: "image/jpeg",
      cacheControl: "public, max-age=31536000, immutable"
    }
  });
  screenshots[target.key] = entry;
  await writeJson(env.PORTFOLIO_SHOTS, MANIFEST_KEY, {
    screenshots,
    updatedAt
  });

  const deletedPreviousVersions = await removeOlderWorkshotVersions(
    env,
    target.key,
    objectKey
  );
  const deletedLegacyFallbacks = await purgeLegacyFallbacksWhenComplete(env, screenshots);

  return {
    key: target.key,
    ...entry,
    deletedPreviousVersions,
    deletedLegacyFallbacks
  };
}

async function startWorkshotRefresh(request, env, incoming) {
  const origin = request.headers.get("origin");
  if (origin && origin !== incoming.origin) {
    return jsonResponse({ error: "Origin not allowed." }, 403);
  }

  const [manifest, savedStatus] = await Promise.all([
    readJson(env.PORTFOLIO_SHOTS, MANIFEST_KEY, { screenshots: {} }),
    readJson(env.PORTFOLIO_SHOTS, STATUS_KEY, { state: "idle" })
  ]);
  const now = Date.now();
  const statusAge = savedStatus.updatedAt ? now - Date.parse(savedStatus.updatedAt) : Infinity;
  const startedAge = savedStatus.startedAt ? now - Date.parse(savedStatus.startedAt) : Infinity;

  if (savedStatus.state === "refreshing" && startedAge < 60000) {
    return jsonResponse({
      state: "refreshing",
      currentKey: savedStatus.currentKey || null,
      startedAt: savedStatus.startedAt || null
    }, 202);
  }

  let attemptedKeys = Array.isArray(savedStatus.attemptedKeys)
    ? savedStatus.attemptedKeys.slice() : [];
  let errors = Array.isArray(savedStatus.errors) ? savedStatus.errors.slice() : [];
  let captured = Number(savedStatus.captured || 0);
  let batchStartedAt = savedStatus.batchStartedAt || new Date(now).toISOString();

  if (savedStatus.state === "refreshing" && startedAge >= 60000) {
    errors.push({
      key: savedStatus.currentKey || "unknown",
      message: "The previous capture request did not finish before its execution window ended."
    });
  }

  if (savedStatus.state === "ready" && statusAge < REFRESH_INTERVAL) {
    return jsonResponse({ state: "ready", remaining: 0, updatedAt: savedStatus.updatedAt });
  }

  if ((savedStatus.state === "partial" || savedStatus.state === "failed") && statusAge < 60000) {
    return jsonResponse({
      state: savedStatus.state,
      remaining: 0,
      updatedAt: savedStatus.updatedAt,
      errors
    });
  }

  if (savedStatus.state === "ready" || savedStatus.state === "partial" || savedStatus.state === "failed") {
    attemptedKeys = [];
    errors = [];
    captured = 0;
    batchStartedAt = new Date(now).toISOString();
  }

  const stale = staleWorkshotTargets(manifest, now);
  const target = stale.find((item) => !attemptedKeys.includes(item.key));

  if (!target) {
    const finalState = errors.length ? "partial" : "ready";
    const finalStatus = {
      state: finalState,
      captured,
      total: TARGETS.length,
      attemptedKeys,
      errors,
      batchStartedAt,
      updatedAt: new Date(now).toISOString()
    };
    await writeJson(env.PORTFOLIO_SHOTS, STATUS_KEY, finalStatus);
    return jsonResponse({ ...finalStatus, remaining: 0 });
  }

  attemptedKeys.push(target.key);
  const runningStatus = {
    state: "refreshing",
    currentKey: target.key,
    startedAt: new Date(now).toISOString(),
    batchStartedAt,
    attemptedKeys,
    captured,
    errors
  };
  await writeJson(env.PORTFOLIO_SHOTS, STATUS_KEY, runningStatus);

  try {
    const updated = await captureOneWorkshot(env, target);
    captured += 1;
    const refreshedManifest = await readJson(env.PORTFOLIO_SHOTS, MANIFEST_KEY, { screenshots: {} });
    const remaining = staleWorkshotTargets(refreshedManifest, Date.now())
      .filter((item) => !attemptedKeys.includes(item.key)).length;
    const nextState = remaining > 0 ? "queued" : errors.length ? "partial" : "ready";
    const completedStatus = {
      state: nextState,
      captured,
      total: TARGETS.length,
      attemptedKeys,
      errors,
      batchStartedAt,
      lastCapturedKey: target.key,
      updatedAt: new Date().toISOString()
    };
    await writeJson(env.PORTFOLIO_SHOTS, STATUS_KEY, completedStatus);
    return jsonResponse({ ...completedStatus, remaining, updated });
  } catch (error) {
    errors.push({
      key: target.key,
      message: String(error && error.message || "Capture failed.")
    });
    const refreshedManifest = await readJson(env.PORTFOLIO_SHOTS, MANIFEST_KEY, { screenshots: {} });
    const remaining = staleWorkshotTargets(refreshedManifest, Date.now())
      .filter((item) => !attemptedKeys.includes(item.key)).length;
    const nextState = remaining > 0 ? "queued" : "partial";
    const failedStatus = {
      state: nextState,
      captured,
      total: TARGETS.length,
      attemptedKeys,
      errors,
      batchStartedAt,
      failedKey: target.key,
      updatedAt: new Date().toISOString()
    };
    await writeJson(env.PORTFOLIO_SHOTS, STATUS_KEY, failedStatus);
    return jsonResponse({ ...failedStatus, remaining });
  }
}
export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);

    if (incoming.pathname === "/api/visitor-location" && request.method === "GET") {
      return visitorLocation(request);
    }

    if (incoming.pathname === "/api/workshots/manifest" && request.method === "GET") {
      return workshotManifest(env);
    }

    if (incoming.pathname === "/api/workshots/refresh" && request.method === "POST") {
      return startWorkshotRefresh(request, env, incoming);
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
      if ([
        "/admin",
        "/admin.html",
        "/admin.js",
        "/admin.css",
        "/api/auth"
      ].includes(incoming.pathname)) {
        responseHeaders.set("cache-control", "no-store, no-cache, must-revalidate, max-age=0");
        responseHeaders.set("pragma", "no-cache");
        responseHeaders.set("expires", "0");
      }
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

      let responseBody = upstream.body;
      const contentType = responseHeaders.get("content-type") || "";
      if (request.method === "GET" &&
          incoming.pathname === "/" &&
          contentType.toLowerCase().includes("text/html")) {
        const html = await upstream.text();
        const manifest = await readJson(
          env.PORTFOLIO_SHOTS,
          MANIFEST_KEY,
          { screenshots: {} }
        );
        responseBody = rewriteWorkshotFallbacks(html, manifest.screenshots || {});
        responseHeaders.set("cache-control", "no-store, max-age=0, must-revalidate");
      }

      return new Response(responseBody, {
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
