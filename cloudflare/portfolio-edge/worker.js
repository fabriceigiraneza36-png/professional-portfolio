"use strict";

const ORIGIN = "https://fabrice36.vercel.app";
const PUBLIC_SHOTS = "https://pub-f48ee2024d3a41c5ba0bc4e7b2fe6c38.r2.dev";
const MANIFEST_KEY = "portfolio/workshots/live/manifest.json";
const STATUS_KEY = "portfolio/workshots/live/refresh-state.json";
const CONTACT_DAILY_KEY = "portfolio/workshots/contact-daily/latest.json";
const CONTACT_DAILY_STATUS_KEY = "portfolio/workshots/contact-daily/status.json";
const REFRESH_INTERVAL = 10 * 60 * 1000;
const CAPTURE_PIPELINE_VERSION = "six-pages-ready-data-20261226-v2";
const DAILY_CAPTURE_VERSION = "six-pages-ready-data-20261226-v2";
const TARGETS = [
  {
    key: "altuvera-home",
    label: "Home",
    url: "https://www.altuverasafaris.com/",
    readySelector: ".home-root[data-altuvera-capture-ready='true']"
  },
  {
    key: "altuvera-destinations",
    label: "Destinations",
    url: "https://www.altuverasafaris.com/destinations",
    readySelector: "#popular[data-altuvera-capture-ready='true']"
  },
  {
    key: "altuvera-explore",
    label: "Explore",
    url: "https://www.altuverasafaris.com/explore",
    readySelector: ".ex-page[data-altuvera-capture-ready='true'] .ex-featured-destinations[data-altuvera-capture-ready='true']"
  },
  {
    key: "altuvera-about",
    label: "About Altuvera",
    url: "https://www.altuverasafaris.com/about",
    readySelector: ".about-root[data-altuvera-capture-ready='true']"
  }
];

// Contact's screenshot chooser intentionally samples six real pages. Each selector
// represents the point where that page's backend-driven data has finished loading.
const DAILY_TARGETS = [
  TARGETS[0],
  {
    key: "altuvera-about",
    label: "About Altuvera",
    url: "https://www.altuverasafaris.com/about",
    readySelector: ".about-root[data-altuvera-capture-ready='true']"
  },
  {
    key: "altuvera-explore",
    label: "Explore",
    url: "https://www.altuverasafaris.com/explore",
    readySelector: ".ex-page[data-altuvera-capture-ready='true']:has(.ex-featured-destinations[data-altuvera-capture-ready='true']):has(.ex-testi[data-altuvera-capture-ready='true'])"
  },
  {
    key: "altuvera-contact",
    label: "Contact",
    url: "https://www.altuverasafaris.com/contact",
    readySelector: ".ct-page[data-altuvera-capture-ready='true']"
  },
  {
    key: "altuvera-destinations",
    label: "Destinations",
    url: "https://www.altuverasafaris.com/destinations",
    readySelector: "#countries[data-altuvera-capture-ready='true'] ~ #popular[data-altuvera-capture-ready='true']"
  },
  {
    key: "altuvera-team",
    label: "Team",
    url: "https://www.altuverasafaris.com/team",
    readySelector: ".tm-root[data-altuvera-capture-ready='true']"
  }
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

async function cleanupRetiredWorkshots(env) {
  const manifest = await readJson(env.PORTFOLIO_SHOTS, MANIFEST_KEY, { screenshots: {} });
  const screenshots = Object.assign({}, manifest.screenshots || {});
  const retired = screenshots["volcanoes-national-park"];
  const objectKeys = [];
  if (retired && typeof retired === "object") {
    [
      retired.objectKey,
      retired.mobileObjectKey,
      retired.desktop && retired.desktop.objectKey,
      retired.mobile && retired.mobile.objectKey
    ].forEach((key) => {
      if (typeof key === "string" &&
          (key.startsWith("portfolio/workshots/live/volcanoes-national-park-") ||
           key.startsWith("portfolio/workshots/admin/volcanoes-national-park-"))) {
        objectKeys.push(key);
      }
    });
    delete screenshots["volcanoes-national-park"];
    await writeJson(env.PORTFOLIO_SHOTS, MANIFEST_KEY, {
      screenshots,
      updatedAt: new Date().toISOString()
    });
  }
  objectKeys.push("portfolio/workshots/v2/volcanoes-national-park.jpg");
  await deleteObjectKeys(env.PORTFOLIO_SHOTS, objectKeys);
}

async function workshotManifest(env) {
  await cleanupRetiredWorkshots(env);
  const [manifest, status, contactDailyData, contactDailyStatus] = await Promise.all([
    readJson(env.PORTFOLIO_SHOTS, MANIFEST_KEY, { screenshots: {}, updatedAt: null }),
    readJson(env.PORTFOLIO_SHOTS, STATUS_KEY, { state: "idle", updatedAt: null }),
    readJson(env.PORTFOLIO_SHOTS, CONTACT_DAILY_KEY, { contactDaily: null }),
    readJson(env.PORTFOLIO_SHOTS, CONTACT_DAILY_STATUS_KEY, { state: "idle" })
  ]);
  if (contactDailyData.contactDaily && contactDailyData.contactDaily.objectKey &&
      contactDailyStatus.state !== "capturing") {
    try {
      await cleanupDailyScreenshotVersions(env, contactDailyData.contactDaily.objectKey);
    } catch (error) {
      console.error("Previous daily Altuvera screenshot cleanup will retry:", error);
    }
  }
  return jsonResponse({
    screenshots: manifest.screenshots || {},
    updatedAt: manifest.updatedAt || null,
    status,
    contactDaily: contactDailyData.contactDaily || null,
    contactDailyStatus
  });
}

function staleWorkshotTargets(manifest, now) {
  const screenshots = manifest && manifest.screenshots || {};
  return TARGETS.filter((target) => {
    const entry = screenshots[target.key];
    const desktopReady = Boolean(entry && entry.desktop && entry.desktop.url);
    const mobileReady = Boolean(entry && entry.mobile && entry.mobile.url);
    const updatedAt = entry && Date.parse(entry.updatedAt || "");
    return !desktopReady || !mobileReady ||
      entry.captureVersion !== CAPTURE_PIPELINE_VERSION ||
      !updatedAt || now - updatedAt >= REFRESH_INTERVAL;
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

async function cleanupDailyScreenshotVersions(env, activeObjectKey) {
  const keys = await listObjectKeys(env.PORTFOLIO_SHOTS, "portfolio/workshots/contact-daily/");
  const previousImages = keys.filter((key) =>
    key !== activeObjectKey && /\.(jpe?g|png|webp)$/i.test(key)
  );
  return deleteObjectKeys(env.PORTFOLIO_SHOTS, previousImages);
}

async function removeOlderWorkshotVersions(env, targetKey, activeObjectKeys) {
  const livePrefix = "portfolio/workshots/live/" + targetKey + "-";
  const legacyAdminPrefix = "portfolio/workshots/admin/" + targetKey + "-";
  const keep = new Set((Array.isArray(activeObjectKeys) ? activeObjectKeys : [activeObjectKeys])
    .filter((key) => typeof key === "string" && key.startsWith(livePrefix)));
  const [liveKeys, legacyAdminKeys] = await Promise.all([
    listObjectKeys(env.PORTFOLIO_SHOTS, livePrefix),
    listObjectKeys(env.PORTFOLIO_SHOTS, legacyAdminPrefix)
  ]);
  return deleteObjectKeys(env.PORTFOLIO_SHOTS, [
    ...liveKeys.filter((key) => !keep.has(key)),
    ...legacyAdminKeys
  ]);
}

async function purgeLegacyFallbacksWhenComplete(env, screenshots) {
  const allReady = TARGETS.every((target) => {
    const entry = screenshots && screenshots[target.key];
    return Boolean(entry && entry.desktop && entry.desktop.objectKey && entry.mobile && entry.mobile.objectKey);
  });
  if (!allReady) return 0;

  let removed = 0;
  for (const target of TARGETS) {
    const entry = screenshots[target.key];
    if (!entry) continue;
    removed += await removeOlderWorkshotVersions(env, target.key, [
      entry.desktop && entry.desktop.objectKey,
      entry.mobile && entry.mobile.objectKey
    ]);
  }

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
    if (!entry) continue;
    const marker = 'data-workshot-key="' + target.key + '"';
    let cursor = 0;
    while (true) {
      const markerIndex = output.indexOf(marker, cursor);
      if (markerIndex < 0) break;
      const tagStart = output.lastIndexOf("<img", markerIndex);
      const tagEnd = output.indexOf(">", markerIndex);
      if (tagStart < 0 || tagEnd < 0) break;
      const tag = output.slice(tagStart, tagEnd + 1);
      const mobile = tag.includes('data-workshot-device="mobile"');
      const variant = mobile
        ? (entry.mobile || (entry.mobileUrl ? { url: entry.mobileUrl } : null) || (entry.url ? { url: entry.url } : null))
        : (entry.desktop || (entry.desktopUrl ? { url: entry.desktopUrl } : null) || (entry.url ? { url: entry.url } : null));
      if (!variant || !variant.url) {
        cursor = tagEnd + 1;
        continue;
      }
      const updatedTag = tag
        .replace(/src="[^"]*"/, 'src="' + variant.url + '"')
        .replace(/\sdata-live-workshot-url="[^"]*"/, "");
      const withMarker = updatedTag.replace(/>$/, ' data-live-workshot-url="' + variant.url + '">');
      output = output.slice(0, tagStart) + withMarker + output.slice(tagEnd + 1);
      cursor = tagStart + withMarker.length;
    }
  }
  return output;
}

async function captureWorkshotVariant(env, target, device) {
  const mobile = device === "mobile";
  const options = {
    url: target.url,
    viewport: {
      width: mobile ? 390 : 1440,
      height: mobile ? 844 : 1000,
      deviceScaleFactor: 1
    },
    gotoOptions: { waitUntil: "networkidle2", timeout: 60000 },
    waitForSelector: {
      selector: target.readySelector,
      timeout: 90000,
      visible: true
    },
    waitForTimeout: 1400,
    actionTimeout: 120000,
    screenshotOptions: {
      type: "jpeg",
      quality: 81,
      fullPage: true,
      encoding: "binary"
    }
  };

  let image = null;
  let lastStatus = "unknown";
  for (let attempt = 0; attempt < 4; attempt += 1) {
    image = await env.BROWSER.quickAction("screenshot", options);
    if (image && image.ok) break;
    lastStatus = image && image.status ? image.status : "unknown";
    if (String(lastStatus) !== "429" || attempt === 3) {
      throw new Error(device + " browser capture failed for " + target.key + " (" + lastStatus + ").");
    }
    await new Promise((resolve) => setTimeout(resolve, 1800 * (attempt + 1)));
  }

  if (!image || !image.ok) {
    throw new Error(device + " browser capture failed for " + target.key + " (" + lastStatus + ").");
  }
  const bytes = await image.arrayBuffer();
  if (bytes.byteLength < 5000) {
    throw new Error(device + " capture was unexpectedly small for " + target.key + ".");
  }
  return bytes;
}

async function captureOneWorkshot(env, target) {
  const desktopBytes = await captureWorkshotVariant(env, target, "desktop");
  await new Promise((resolve) => setTimeout(resolve, 1800));
  const mobileBytes = await captureWorkshotVariant(env, target, "mobile");

  const current = await readJson(env.PORTFOLIO_SHOTS, MANIFEST_KEY, { screenshots: {} });
  const screenshots = Object.assign({}, current.screenshots || {});
  const timestamp = Date.now();
  const updatedAt = new Date(timestamp).toISOString();
  const variants = [
    { device: "desktop", bytes: desktopBytes },
    { device: "mobile", bytes: mobileBytes }
  ];
  const entry = {
    updatedAt,
    manual: false,
    captureVersion: CAPTURE_PIPELINE_VERSION
  };

  for (const variant of variants) {
    const objectKey = "portfolio/workshots/live/" + target.key + "-" + variant.device + "-" + timestamp + ".jpg";
    await env.PORTFOLIO_SHOTS.put(objectKey, variant.bytes, {
      httpMetadata: {
        contentType: "image/jpeg",
        cacheControl: "public, max-age=31536000, immutable"
      }
    });
    entry[variant.device] = {
      url: PUBLIC_SHOTS + "/" + objectKey + "?v=" + timestamp,
      objectKey,
      source: "automatic-capture",
      updatedAt
    };
  }

  delete entry.manual;
  entry.url = entry.desktop.url;
  entry.objectKey = entry.desktop.objectKey;
  entry.mobileUrl = entry.mobile.url;
  entry.mobileObjectKey = entry.mobile.objectKey;
  screenshots[target.key] = entry;
  await writeJson(env.PORTFOLIO_SHOTS, MANIFEST_KEY, { screenshots, updatedAt });

  const deletedPreviousVersions = await removeOlderWorkshotVersions(env, target.key, [
    entry.desktop.objectKey,
    entry.mobile.objectKey
  ]);
  const deletedLegacyFallbacks = await purgeLegacyFallbacksWhenComplete(env, screenshots);

  return {
    key: target.key,
    desktop: entry.desktop,
    mobile: entry.mobile,
    deletedPreviousVersions,
    deletedLegacyFallbacks
  };
}

async function captureDailyContactScreenshot(env, scheduledTime = Date.now()) {
  const day = new Date(Number(scheduledTime) || Date.now()).toISOString().slice(0, 10);
  const [saved, savedStatus] = await Promise.all([
    readJson(env.PORTFOLIO_SHOTS, CONTACT_DAILY_KEY, { contactDaily: null }),
    readJson(env.PORTFOLIO_SHOTS, CONTACT_DAILY_STATUS_KEY, { state: "idle" })
  ]);
  if (saved.contactDaily && saved.contactDaily.day === day &&
      saved.contactDaily.url && saved.contactDaily.captureVersion === DAILY_CAPTURE_VERSION) {
    const deletedPreviousScreenshots = await cleanupDailyScreenshotVersions(env, saved.contactDaily.objectKey);
    return { state: "ready", contactDaily: saved.contactDaily, reused: true, deletedPreviousScreenshots };
  }

  const now = Date.now();
  const currentRunAge = savedStatus.startedAt ? now - Date.parse(savedStatus.startedAt) : Infinity;
  if (savedStatus.day === day && savedStatus.state === "capturing" && currentRunAge < 180000) {
    return { state: "capturing", day, startedAt: savedStatus.startedAt };
  }

  const target = DAILY_TARGETS[Math.floor(Math.random() * DAILY_TARGETS.length)];
  const scrollRatio = Number((0.2 + Math.random() * 0.58).toFixed(3));
  const startedAt = new Date(now).toISOString();
  await writeJson(env.PORTFOLIO_SHOTS, CONTACT_DAILY_STATUS_KEY, {
    state: "capturing",
    day,
    pageKey: target.key,
    startedAt,
    scrollRatio
  });

  let objectKey = null;
  let manifestSwitched = false;
  try {
    const scrollScript = `(() => {
      const run = async () => {
        const marker = document.querySelector(${JSON.stringify(target.readySelector)});
        if (!marker || marker.getAttribute("data-altuvera-capture-ready") !== "true") {
          document.documentElement.setAttribute("data-portfolio-daily-capture", "not-ready");
          return;
        }
        const maximum = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        const scrollY = Math.round(maximum * ${scrollRatio});
        window.scrollTo({ top: scrollY, left: 0, behavior: "instant" });
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

        const visibleImages = Array.from(document.images).filter((image) => {
          const rect = image.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 &&
            rect.bottom > 0 && rect.right > 0 &&
            rect.top < window.innerHeight && rect.left < window.innerWidth;
        });
        const settleImage = (image) => {
          if (image.complete) {
            return image.decode ? image.decode().catch(() => undefined) : Promise.resolve();
          }
          return new Promise((resolve) => {
            let finished = false;
            const finish = () => {
              if (finished) return;
              finished = true;
              image.removeEventListener("load", finish);
              image.removeEventListener("error", finish);
              resolve();
            };
            image.addEventListener("load", finish, { once: true });
            image.addEventListener("error", finish, { once: true });
            setTimeout(finish, 4800);
          }).then(() => image.decode ? image.decode().catch(() => undefined) : undefined);
        };
        await Promise.all([
          document.fonts && document.fonts.ready ? document.fonts.ready.catch(() => undefined) : Promise.resolve(),
          Promise.all(visibleImages.map(settleImage))
        ]);
        await new Promise((resolve) => setTimeout(resolve, 350));
        document.documentElement.setAttribute("data-portfolio-daily-capture", "ready");
        document.documentElement.setAttribute("data-portfolio-daily-scroll", String(scrollY));
        document.documentElement.setAttribute("data-portfolio-daily-assets", "ready");
      };
      run().catch((error) => {
        document.documentElement.setAttribute("data-portfolio-daily-capture", "asset-wait-error");
        console.error("Daily screenshot asset readiness check failed:", error);
      });
    })();`;
    const options = {
      url: target.url,
      viewport: { width: 1440, height: 900, deviceScaleFactor: 1 },
      gotoOptions: { waitUntil: "networkidle2", timeout: 60000 },
      waitForSelector: {
        selector: target.readySelector,
        timeout: 90000,
        visible: true
      },
      addScriptTag: [{ content: scrollScript }],
      waitForTimeout: 8500,
      actionTimeout: 120000,
      screenshotOptions: {
        type: "jpeg",
        quality: 86,
        fullPage: false,
        encoding: "binary"
      }
    };

    let image = null;
    let lastStatus = "unknown";
    for (let attempt = 0; attempt < 4; attempt += 1) {
      image = await env.BROWSER.quickAction("screenshot", options);
      if (image && image.ok) break;
      lastStatus = image && image.status ? image.status : "unknown";
      if (String(lastStatus) !== "429" || attempt === 3) {
        throw new Error("Daily Browser Run capture failed for " + target.key + " (" + lastStatus + ").");
      }
      await new Promise((resolve) => setTimeout(resolve, 1800 * (attempt + 1)));
    }
    if (!image || !image.ok) throw new Error("Daily Browser Run capture failed for " + target.key + " (" + lastStatus + ").");

    const bytes = await image.arrayBuffer();
    if (bytes.byteLength < 5000) throw new Error("Daily capture was unexpectedly small for " + target.key + ".");

    const timestamp = Date.now();
    const updatedAt = new Date(timestamp).toISOString();
    objectKey = "portfolio/workshots/contact-daily/" + day + "-" + target.key + "-" + timestamp + ".jpg";
    await env.PORTFOLIO_SHOTS.put(objectKey, bytes, {
      httpMetadata: {
        contentType: "image/jpeg",
        cacheControl: "public, max-age=31536000, immutable"
      }
    });
    const verifiedImage = await env.PORTFOLIO_SHOTS.head(objectKey);
    if (!verifiedImage || verifiedImage.size < 5000) {
      throw new Error("The replacement daily screenshot could not be verified in R2.");
    }

    const entry = {
      day,
      pageKey: target.key,
      pageLabel: target.label || target.key,
      url: PUBLIC_SHOTS + "/" + objectKey + "?v=" + timestamp,
      objectKey,
      scrollRatio,
      scrollPercent: Math.round(scrollRatio * 100),
      viewport: "1440x900",
      source: "daily-random-page-capture",
      captureVersion: DAILY_CAPTURE_VERSION,
      updatedAt
    };
    await writeJson(env.PORTFOLIO_SHOTS, CONTACT_DAILY_KEY, {
      contactDaily: entry,
      updatedAt
    });
    manifestSwitched = true;

    // Only after the new object is verified in R2 and the manifest points to it,
    // purge every previous image in the daily folder (including unreferenced orphans).
    let deletedPreviousScreenshots = 0;
    let cleanupPending = false;
    try {
      deletedPreviousScreenshots = await cleanupDailyScreenshotVersions(env, objectKey);
    } catch (cleanupError) {
      cleanupPending = true;
      console.error("Previous daily screenshot cleanup will retry:", cleanupError);
    }
    const completed = {
      state: "ready",
      day,
      pageKey: target.key,
      updatedAt,
      scrollPercent: entry.scrollPercent,
      deletedPreviousScreenshots,
      cleanupPending
    };
    await writeJson(env.PORTFOLIO_SHOTS, CONTACT_DAILY_STATUS_KEY, completed);
    return { state: "ready", contactDaily: entry, deletedPreviousScreenshots, cleanupPending };
  } catch (error) {
    if (objectKey && !manifestSwitched) {
      try {
        await env.PORTFOLIO_SHOTS.delete(objectKey);
      } catch (cleanupError) {
        console.error("Could not remove an unpublished failed daily screenshot:", cleanupError);
      }
    }
    await writeJson(env.PORTFOLIO_SHOTS, CONTACT_DAILY_STATUS_KEY, {
      state: "failed",
      day,
      pageKey: target.key,
      startedAt,
      failedAt: new Date().toISOString(),
      message: String(error && error.message || "Daily screenshot capture failed.")
    });
    throw error;
  }
}

async function refreshDailyContactScreenshot(request, env, incoming) {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  let refererOrigin = "";
  try {
    refererOrigin = referer ? new URL(referer).origin : "";
  } catch {
    refererOrigin = "";
  }
  const allowedOrigin = origin === incoming.origin ||
    ((origin === null || origin === "null") && refererOrigin === incoming.origin);
  if (!allowedOrigin) return jsonResponse({ error: "Origin not allowed." }, 403);
  try {
    const result = await captureDailyContactScreenshot(env, Date.now());
    return jsonResponse(result, result.state === "capturing" ? 202 : 200);
  } catch (error) {
    console.error("Daily Altuvera contact screenshot failed:", error);
    return jsonResponse({ state: "failed", error: String(error && error.message || "Capture failed.") }, 502);
  }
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
  const pipelineChanged = savedStatus.pipelineVersion !== CAPTURE_PIPELINE_VERSION;
  const statusAge = savedStatus.updatedAt ? now - Date.parse(savedStatus.updatedAt) : Infinity;
  const startedAge = savedStatus.startedAt ? now - Date.parse(savedStatus.startedAt) : Infinity;

  if (savedStatus.state === "refreshing" && startedAge < 60000) {
    return jsonResponse({
      state: "refreshing",
      currentKey: savedStatus.currentKey || null,
      startedAt: savedStatus.startedAt || null
    }, 202);
  }

  let attemptedKeys = !pipelineChanged && Array.isArray(savedStatus.attemptedKeys)
    ? savedStatus.attemptedKeys.slice() : [];
  let errors = !pipelineChanged && Array.isArray(savedStatus.errors) ? savedStatus.errors.slice() : [];
  let captured = pipelineChanged ? 0 : Number(savedStatus.captured || 0);
  let batchStartedAt = !pipelineChanged && savedStatus.batchStartedAt
    ? savedStatus.batchStartedAt : new Date(now).toISOString();

  if (savedStatus.state === "refreshing" && startedAge >= 60000) {
    errors.push({
      key: savedStatus.currentKey || "unknown",
      message: "The previous capture request did not finish before its execution window ended."
    });
  }

  if (!pipelineChanged && savedStatus.state === "ready" && statusAge < REFRESH_INTERVAL) {
    return jsonResponse({ state: "ready", remaining: 0, updatedAt: savedStatus.updatedAt });
  }

  if (!pipelineChanged && (savedStatus.state === "partial" || savedStatus.state === "failed") && statusAge < 60000) {
    return jsonResponse({
      state: savedStatus.state,
      remaining: 0,
      updatedAt: savedStatus.updatedAt,
      errors
    });
  }

  if (!pipelineChanged && (savedStatus.state === "ready" || savedStatus.state === "partial" || savedStatus.state === "failed")) {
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
      pipelineVersion: CAPTURE_PIPELINE_VERSION,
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
    pipelineVersion: CAPTURE_PIPELINE_VERSION,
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
      pipelineVersion: CAPTURE_PIPELINE_VERSION,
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
      pipelineVersion: CAPTURE_PIPELINE_VERSION,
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

const PORTFOLIO_CONTENT_KEY = "portfolio/cms/site-content.json";

const PORTFOLIO_LOCATION_KEY = "portfolio/location/tracker.json";
const LOCATION_PAIRING_TTL_MS = 10 * 60 * 1000;

function emptyLocationTracker() {
  return {
    tracking: { enabled: false, source: null, startedAt: null, stoppedAt: null },
    latest: null,
    device: { tokenHash: null, label: null, pairedAt: null, lastSeenAt: null },
    pairing: null,
    updatedAt: null
  };
}

async function readLocationTracker(env) {
  const saved = await readJson(env.PORTFOLIO_SHOTS, PORTFOLIO_LOCATION_KEY, emptyLocationTracker());
  const fallback = emptyLocationTracker();
  return {
    tracking: Object.assign({}, fallback.tracking, saved && saved.tracking || {}),
    latest: saved && saved.latest && typeof saved.latest === "object" ? saved.latest : null,
    device: Object.assign({}, fallback.device, saved && saved.device || {}),
    pairing: saved && saved.pairing && typeof saved.pairing === "object" ? saved.pairing : null,
    updatedAt: saved && saved.updatedAt || null
  };
}

async function hashLocationSecret(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(value || "")));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function randomLocationSecret(byteCount = 32) {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function publicLocationTrackerState(state) {
  return {
    tracking: state.tracking,
    latest: state.latest,
    device: {
      paired: Boolean(state.device && state.device.tokenHash),
      label: state.device && state.device.label || null,
      pairedAt: state.device && state.device.pairedAt || null,
      lastSeenAt: state.device && state.device.lastSeenAt || null
    },
    updatedAt: state.updatedAt
  };
}

function sanitizeLocationUpdate(body, source, deviceLabel) {
  const latitude = Number(body && (body.latitude ?? body.lat));
  const longitude = Number(body && (body.longitude ?? body.lng));
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
  const accuracy = Number(body && body.accuracy);
  const altitude = Number(body && body.altitude);
  const speed = Number(body && body.speed);
  const heading = Number(body && body.heading);
  return {
    latitude: Number(latitude.toFixed(6)),
    longitude: Number(longitude.toFixed(6)),
    accuracy: Number.isFinite(accuracy) && accuracy >= 0 ? Math.min(accuracy, 100000) : null,
    altitude: Number.isFinite(altitude) ? altitude : null,
    speed: Number.isFinite(speed) && speed >= 0 ? speed : null,
    heading: Number.isFinite(heading) && heading >= 0 ? heading : null,
    source,
    deviceLabel: String(deviceLabel || "").slice(0, 80) || (source === "native" ? "Android companion" : "Portfolio browser"),
    receivedAt: new Date().toISOString()
  };
}

async function portfolioLocationAdminRoute(request, env, incoming) {
  if (request.method === "GET") {
    if (!(await isAdminRequest(request, env))) {
      return adminJson({ error: "Admin session expired. Sign in again." }, 401);
    }
    const state = await readLocationTracker(env);
    return adminJson(publicLocationTrackerState(state));
  }
  if (request.method !== "POST") return adminJson({ error: "Method not allowed." }, 405);
  if (!isSamePortfolioOrigin(request, incoming)) return adminJson({ error: "Origin not allowed." }, 403);
  if (!(await isAdminRequest(request, env))) {
    return adminJson({ error: "Admin session expired. Sign in again." }, 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return adminJson({ error: "Invalid location-tracking request." }, 400);
  }
  const action = String(body && body.action || "");
  const state = await readLocationTracker(env);
  const now = new Date().toISOString();

  if (action === "start-browser") {
    if (state.tracking.enabled && state.tracking.source === "native") {
      return adminJson({ error: "The Android companion is already tracking this device." }, 409);
    }
    state.tracking = { enabled: true, source: "browser", startedAt: now, stoppedAt: null };
  } else if (action === "update-browser") {
    if (!state.tracking.enabled || state.tracking.source !== "browser") {
      return adminJson({ error: "Browser location tracking is not active." }, 409);
    }
    const location = sanitizeLocationUpdate(body, "browser", "Portfolio browser");
    if (!location) return adminJson({ error: "A valid latitude and longitude are required." }, 400);
    state.latest = location;
  } else if (action === "stop") {
    state.tracking = Object.assign({}, state.tracking, { enabled: false, stoppedAt: now });
  } else if (action === "pair-device") {
    const pairingCode = String(Number.parseInt(randomLocationSecret(4), 16) % 100000000).padStart(8, "0");
    state.pairing = {
      codeHash: await hashLocationSecret(pairingCode),
      expiresAt: new Date(Date.now() + LOCATION_PAIRING_TTL_MS).toISOString(),
      attempts: 0
    };
    state.updatedAt = now;
    await writeJson(env.PORTFOLIO_SHOTS, PORTFOLIO_LOCATION_KEY, state);
    return adminJson({ pairingCode, expiresAt: state.pairing.expiresAt });
  } else if (action === "revoke-device") {
    state.device = { tokenHash: null, label: null, pairedAt: null, lastSeenAt: null };
    state.pairing = null;
    if (state.tracking.source === "native") {
      state.tracking = Object.assign({}, state.tracking, { enabled: false, stoppedAt: now });
    }
  } else {
    return adminJson({ error: "Unknown location-tracking action." }, 400);
  }

  state.updatedAt = now;
  await writeJson(env.PORTFOLIO_SHOTS, PORTFOLIO_LOCATION_KEY, state);
  return adminJson({ saved: true, ...publicLocationTrackerState(state) });
}

async function portfolioLocationClaimRoute(request, env) {
  if (request.method !== "POST") return adminJson({ error: "Method not allowed." }, 405);
  let body;
  try {
    body = await request.json();
  } catch {
    return adminJson({ error: "Invalid pairing request." }, 400);
  }
  const code = String(body && body.code || "").replace(/\s+/g, "");
  const deviceLabel = String(body && body.deviceLabel || "Android companion").trim().slice(0, 80);
  if (!/^\d{8}$/.test(code)) return adminJson({ error: "Enter the eight-digit pairing code." }, 400);

  const state = await readLocationTracker(env);
  if (!state.pairing || !state.pairing.expiresAt ||
      Date.parse(state.pairing.expiresAt) <= Date.now()) {
    state.pairing = null;
    await writeJson(env.PORTFOLIO_SHOTS, PORTFOLIO_LOCATION_KEY, state);
    return adminJson({ error: "This pairing code has expired. Generate a new code in the admin panel." }, 410);
  }
  const suppliedHash = await hashLocationSecret(code);
  if (!safeEqual(suppliedHash, String(state.pairing.codeHash || ""))) {
    state.pairing.attempts = Number(state.pairing.attempts || 0) + 1;
    if (state.pairing.attempts >= 8) state.pairing = null;
    await writeJson(env.PORTFOLIO_SHOTS, PORTFOLIO_LOCATION_KEY, state);
    return adminJson({ error: "Pairing code is incorrect or has expired." }, 401);
  }

  const token = randomLocationSecret(32);
  const now = new Date().toISOString();
  state.device = {
    tokenHash: await hashLocationSecret(token),
    label: deviceLabel || "Android companion",
    pairedAt: now,
    lastSeenAt: null
  };
  state.pairing = null;
  state.updatedAt = now;
  await writeJson(env.PORTFOLIO_SHOTS, PORTFOLIO_LOCATION_KEY, state);
  return adminJson({ paired: true, token, deviceLabel: state.device.label });
}

async function portfolioLocationDeviceRoute(request, env) {
  if (request.method !== "POST") return adminJson({ error: "Method not allowed." }, 405);
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  if (!token) return adminJson({ error: "This companion device is not paired." }, 401);

  const state = await readLocationTracker(env);
  const tokenHash = await hashLocationSecret(token);
  if (!state.device || !state.device.tokenHash ||
      !safeEqual(tokenHash, String(state.device.tokenHash))) {
    return adminJson({ error: "The companion pairing is no longer valid. Pair this device again." }, 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return adminJson({ error: "Invalid device location update." }, 400);
  }
  const action = String(body && body.action || "");
  const now = new Date().toISOString();

  if (action === "start") {
    state.tracking = { enabled: true, source: "native", startedAt: now, stoppedAt: null };
    state.device.lastSeenAt = now;
  } else if (action === "update") {
    if (!state.tracking.enabled || state.tracking.source !== "native") {
      return adminJson({ error: "Location tracking was stopped from the admin dashboard." }, 409);
    }
    const location = sanitizeLocationUpdate(body, "native", state.device.label);
    if (!location) return adminJson({ error: "A valid latitude and longitude are required." }, 400);
    state.latest = location;
    state.device.lastSeenAt = now;
  } else if (action === "stop") {
    if (state.tracking.source === "native") {
      state.tracking = Object.assign({}, state.tracking, { enabled: false, stoppedAt: now });
    }
    state.device.lastSeenAt = now;
  } else {
    return adminJson({ error: "Unknown companion-device action." }, 400);
  }

  state.updatedAt = now;
  await writeJson(env.PORTFOLIO_SHOTS, PORTFOLIO_LOCATION_KEY, state);
  return adminJson({ saved: true, ...publicLocationTrackerState(state) });
}

const ADMIN_COOKIE = "portfolio_admin";
const ADMIN_SESSION_SECONDS = 8 * 60 * 60;
const CMS_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function base64UrlEncode(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function base64UrlDecode(value) {
  const normalized = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new TextDecoder().decode(bytes);
}

function safeEqual(left, right) {
  const a = String(left || "");
  const b = String(right || "");
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (a.charCodeAt(index % (a.length || 1)) || 0) ^
      (b.charCodeAt(index % (b.length || 1)) || 0);
  }
  return difference === 0;
}

async function signAdminPayload(payload, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return base64UrlEncode(String.fromCharCode(...new Uint8Array(signature)));
}

async function createAdminToken(secret) {
  const payload = base64UrlEncode(JSON.stringify({
    exp: Date.now() + ADMIN_SESSION_SECONDS * 1000,
    nonce: crypto.randomUUID()
  }));
  const signature = await signAdminPayload(payload, secret);
  return payload + "." + signature;
}

function readAdminCookie(request) {
  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(ADMIN_COOKIE + "="));
  return match ? match.slice(ADMIN_COOKIE.length + 1) : "";
}

async function isAdminRequest(request, env) {
  const secret = env.PORTFOLIO_SESSION_SECRET;
  if (!secret) return false;
  const token = readAdminCookie(request);
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
  try {
    const expected = await signAdminPayload(parts[0], secret);
    if (!safeEqual(expected, parts[1])) return false;
    const payload = JSON.parse(base64UrlDecode(parts[0]));
    return Boolean(payload && Number(payload.exp) > Date.now());
  } catch {
    return false;
  }
}

function isSamePortfolioOrigin(request, incoming) {
  const origin = request.headers.get("origin");
  if (origin) return origin === incoming.origin;
  const referer = request.headers.get("referer");
  try {
    return Boolean(referer) && new URL(referer).origin === incoming.origin;
  } catch {
    return false;
  }
}

function adminJson(payload, status = 200, cookie = null) {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store, max-age=0",
    "x-content-type-options": "nosniff"
  });
  if (cookie) headers.append("set-cookie", cookie);
  return new Response(JSON.stringify(payload), { status, headers });
}

async function readPortfolioFields(env) {
  const saved = await readJson(env.PORTFOLIO_SHOTS, PORTFOLIO_CONTENT_KEY, { fields: {} });
  return saved && saved.fields && typeof saved.fields === "object" ? saved.fields : {};
}

function validCmsImageUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return false;
  if (value.startsWith("/assets/") && !value.includes("..")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function sanitizePortfolioFields(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const fields = {};
  for (const [key, rawValue] of Object.entries(input)) {
    if (!/^(text|image)\.[a-zA-Z0-9_.-]{1,110}$/.test(key)) continue;
    if (typeof rawValue !== "string") continue;
    if (key.startsWith("text.")) {
      fields[key] = rawValue.slice(0, 5000);
    } else if (key.startsWith("image.") && (!rawValue || validCmsImageUrl(rawValue))) {
      fields[key] = rawValue;
    }
  }
  return fields;
}

async function portfolioContentRoute(request, env, incoming) {
  if (request.method === "GET") {
    return adminJson({ fields: await readPortfolioFields(env) });
  }
  if (request.method !== "POST") return adminJson({ error: "Method not allowed." }, 405);
  if (!isSamePortfolioOrigin(request, incoming)) return adminJson({ error: "Origin not allowed." }, 403);
  if (!(await isAdminRequest(request, env))) return adminJson({ error: "Admin session expired. Sign in again." }, 401);
  let body;
  try {
    body = await request.json();
  } catch {
    return adminJson({ error: "Invalid content payload." }, 400);
  }
  const fields = sanitizePortfolioFields(body && body.fields);
  if (!fields) return adminJson({ error: "Content fields must be an object." }, 400);
  await writeJson(env.PORTFOLIO_SHOTS, PORTFOLIO_CONTENT_KEY, {
    fields,
    updatedAt: new Date().toISOString()
  });
  return adminJson({ saved: true, fields, updatedAt: new Date().toISOString() });
}

async function portfolioAdminRoute(request, env, incoming) {
  if (request.method === "GET" && incoming.pathname.endsWith("/session")) {
    return adminJson({ authenticated: await isAdminRequest(request, env) });
  }
  if (request.method !== "POST") return adminJson({ error: "Method not allowed." }, 405);
  if (!isSamePortfolioOrigin(request, incoming)) return adminJson({ error: "Origin not allowed." }, 403);

  if (incoming.pathname.endsWith("/logout")) {
    return adminJson({ loggedOut: true }, 200,
      ADMIN_COOKIE + "=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict");
  }

  if (!env.PORTFOLIO_ADMIN_PASSWORD || !env.PORTFOLIO_SESSION_SECRET) {
    return adminJson({ error: "Admin access is not configured on the server." }, 503);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return adminJson({ error: "Invalid sign-in request." }, 400);
  }
  const supplied = String(body && body.password || "");
  if (!safeEqual(supplied, env.PORTFOLIO_ADMIN_PASSWORD)) {
    return adminJson({ error: "Incorrect password." }, 401);
  }
  const token = await createAdminToken(env.PORTFOLIO_SESSION_SECRET);
  return adminJson({ authenticated: true }, 200,
    ADMIN_COOKIE + "=" + token + "; Path=/; Max-Age=" + ADMIN_SESSION_SECONDS +
    "; HttpOnly; Secure; SameSite=Strict");
}

async function portfolioMediaUploadRoute(request, env, incoming) {
  if (request.method !== "POST") return adminJson({ error: "Method not allowed." }, 405);
  if (!isSamePortfolioOrigin(request, incoming)) return adminJson({ error: "Origin not allowed." }, 403);
  if (!(await isAdminRequest(request, env))) return adminJson({ error: "Admin session expired. Sign in again." }, 401);
  let body;
  try {
    body = await request.json();
  } catch {
    return adminJson({ error: "Invalid image upload." }, 400);
  }
  const contentType = String(body && body.contentType || "").toLowerCase();
  const data = String(body && body.data || "");
  if (!CMS_IMAGE_TYPES.has(contentType) || !data || data.length > 7 * 1024 * 1024) {
    return adminJson({ error: "Use a JPG, PNG or WebP image under 5 MB." }, 400);
  }
  let bytes;
  try {
    const binary = atob(data);
    if (binary.length > 5 * 1024 * 1024) return adminJson({ error: "Images must be 5 MB or smaller." }, 413);
    bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  } catch {
    return adminJson({ error: "The image data could not be decoded." }, 400);
  }
  const extension = contentType === "image/jpeg" ? "jpg" : contentType === "image/png" ? "png" : "webp";
  const objectKey = "portfolio/cms/uploads/" + crypto.randomUUID() + "." + extension;
  await env.PORTFOLIO_SHOTS.put(objectKey, bytes, {
    httpMetadata: {
      contentType,
      cacheControl: "public, max-age=31536000, immutable"
    }
  });
  const verified = await env.PORTFOLIO_SHOTS.head(objectKey);
  if (!verified || verified.size !== bytes.byteLength) {
    await env.PORTFOLIO_SHOTS.delete(objectKey);
    return adminJson({ error: "The uploaded image could not be verified." }, 502);
  }
  return adminJson({ uploaded: true, url: PUBLIC_SHOTS + "/" + objectKey });
}



const PORTFOLIO_POSTS_KEY = "portfolio/posts/posts.json";
const POST_COMMENT_LIMIT = 250;
const POST_VISITOR_LIMIT = 50000;

function cleanPostText(value, maxLength) {
  return String(value || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLength);
}
function normalizePostsStore(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || !Array.isArray(value.posts)) {
    throw new Error("Saved posts data has an invalid format. Existing post records were left untouched.");
  }
  const store = value;
  store.posts = store.posts.filter(post => post && typeof post.id === "string").map(post => {
    post.likedBy = Array.isArray(post.likedBy) ? post.likedBy.slice(-POST_VISITOR_LIMIT) : [];
    post.viewedBy = Array.isArray(post.viewedBy) ? post.viewedBy.slice(-POST_VISITOR_LIMIT) : [];
    post.comments = Array.isArray(post.comments) ? post.comments.slice(-POST_COMMENT_LIMIT) : [];
    delete post.title;
    delete post.caption;
    delete post.location;
    post.alt = "Photo shared by Fabrice IGIRANEZA";
    post.likes = post.likedBy.length;
    post.views = post.viewedBy.length;
    return post;
  });
  return store;
}
async function readPostsStore(env) {
  if (!env || !env.PORTFOLIO_SHOTS) {
    throw new Error("Portfolio post storage is not configured. The PORTFOLIO_SHOTS binding is missing.");
  }
  const object = await env.PORTFOLIO_SHOTS.get(PORTFOLIO_POSTS_KEY);
  if (!object) return { object: null, store: { version: 1, posts: [] } };

  const raw = await object.text();
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    console.error("Portfolio posts data could not be parsed:", error);
    throw new Error("Saved posts data is unreadable. Existing post records were left untouched.");
  }
  return { object, store: normalizePostsStore(parsed) };
}
function postsStorageError(error) {
  const message = error && typeof error.message === "string" ? error.message : "";
  if (/^Saved posts data /i.test(message) ||
      /^Portfolio post storage is not configured/i.test(message) ||
      /^The post feed changed while saving/i.test(message) ||
      /^The saved post could not be verified/i.test(message)) {
    return message;
  }
  console.error("Portfolio posts storage request failed:", error);
  return "The posts storage service could not complete the request. Please retry; existing posts were not intentionally cleared.";
}
function postsStorageStatus(error) {
  const message = error && typeof error.message === "string" ? error.message : "";
  return /Saved posts data|PORTFOLIO_SHOTS binding/i.test(message) ? 503 : 500;
}
async function mutatePostsStore(env, mutation) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const current = await readPostsStore(env);
    const result = mutation(current.store);
    const options = {
      httpMetadata: { contentType: "application/json", cacheControl: "no-store" },
      onlyIf: current.object ? { etagMatches: current.object.etag } : { etagDoesNotMatch: "*" }
    };
    const written = await env.PORTFOLIO_SHOTS.put(PORTFOLIO_POSTS_KEY, JSON.stringify(current.store), options);
    if (written) return result;
  }
  throw new Error("The post feed changed while saving. Please try again.");
}
async function hashPostVisitor(value) {
  const bytes = new TextEncoder().encode(String(value || ""));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, "0")).join("");
}
function toPublicPost(post, viewerHash) {
  return {
    id: post.id,
    image: post.image,
    alt: "Photo shared by Fabrice IGIRANEZA",
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
    likes: Array.isArray(post.likedBy) ? post.likedBy.length : 0,
    views: Array.isArray(post.viewedBy) ? post.viewedBy.length : 0,
    likedByMe: Boolean(viewerHash && Array.isArray(post.likedBy) && post.likedBy.includes(viewerHash)),
    comments: Array.isArray(post.comments) ? post.comments : []
  };
}
function sortedPublicPosts(store, viewerHash) {
  return store.posts.slice().sort((a, b) =>
    String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
  ).map(post => toPublicPost(post, viewerHash));
}
function validPostVisitor(value) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{8,100}$/.test(value);
}
async function portfolioPostsRoute(request, env, incoming) {
  const match = incoming.pathname.match(/^\/api\/portfolio\/posts(?:\/([a-zA-Z0-9_-]{8,80})(?:\/(like|view|comments))?)?$/);
  if (!match) return adminJson({ error: "Post not found." }, 404);
  const postId = match[1] || "";
  const action = match[2] || "";
  const baseRoute = !postId;
  if (request.method === "GET" && baseRoute) {
    try {
      const url = new URL(request.url);
      const identity = url.searchParams.get("viewerId") || "";
      const viewerHash = validPostVisitor(identity) ? await hashPostVisitor(identity) : "";
      const current = await readPostsStore(env);
      return adminJson({ posts: sortedPublicPosts(current.store, viewerHash), updatedAt: new Date().toISOString() });
    } catch (error) {
      return adminJson({
        error: postsStorageError(error),
        code: "POSTS_READ_FAILED"
      }, 503);
    }
  }
  if (!isSamePortfolioOrigin(request, incoming)) return adminJson({ error: "Origin not allowed." }, 403);
  if ((request.method === "POST" && baseRoute) || (request.method === "DELETE" && postId && !action)) {
    if (!(await isAdminRequest(request, env))) return adminJson({ error: "Admin session expired. Sign in again." }, 401);
    if (request.method === "DELETE") {
      try {
        const store = await mutatePostsStore(env, current => {
          current.posts = current.posts.filter(post => post.id !== postId);
          return true;
        });
        const latest = await readPostsStore(env);
        return adminJson({ deleted: true, posts: sortedPublicPosts(latest.store, "") });
      } catch (error) {
        return adminJson({ error: postsStorageError(error), code: "POST_DELETE_FAILED" }, postsStorageStatus(error));
      }
    }
    let body;
    try { body = await request.json(); } catch { return adminJson({ error: "Invalid post content." }, 400); }
    const image = String(body && body.image || "").trim();
    const id = String(body && body.id || "");
    if (!validCmsImageUrl(image)) return adminJson({ error: "Choose a valid HTTPS image or upload a photo." }, 400);
    let savedPost;
    try {
      await mutatePostsStore(env, current => {
        const existing = id ? current.posts.find(post => post.id === id) : null;
        if (id && !existing) throw new Error("Post not found.");
        if (existing) {
          delete existing.title;
          delete existing.caption;
          delete existing.location;
          existing.image = image;
          existing.alt = "Photo shared by Fabrice IGIRANEZA";
          existing.updatedAt = new Date().toISOString();
          savedPost = existing;
        } else {
          const now = new Date().toISOString();
          savedPost = {
            id: crypto.randomUUID(),
            image,
            alt: "Photo shared by Fabrice IGIRANEZA",
            createdAt: now,
            updatedAt: now,
            likedBy: [],
            viewedBy: [],
            comments: []
          };
          current.posts.push(savedPost);
        }
        return true;
      });
      const latest = await readPostsStore(env);
      const persistedPost = latest.store.posts.find(post => post.id === savedPost.id);
      if (!persistedPost || persistedPost.image !== image) {
        throw new Error("The saved post could not be verified in storage. Please retry.");
      }
      return adminJson({
        saved: true,
        post: toPublicPost(persistedPost, ""),
        posts: sortedPublicPosts(latest.store, ""),
        verifiedAt: new Date().toISOString()
      });
    } catch (error) {
      const notFound = error && error.message === "Post not found.";
      const status = notFound ? 404 : postsStorageStatus(error);
      return adminJson({
        error: notFound ? error.message : postsStorageError(error),
        code: notFound ? "POST_NOT_FOUND" : "POST_SAVE_FAILED"
      }, status);
    }
  }
  if (request.method !== "POST" || !postId || !action) return adminJson({ error: "Method not allowed." }, 405);
  let body;
  try { body = await request.json(); } catch { return adminJson({ error: "Invalid post action." }, 400); }
  const identity = String(body && body.visitorId || "");
  if (!validPostVisitor(identity)) return adminJson({ error: "Refresh the page and try again." }, 400);
  const visitorHash = await hashPostVisitor(identity);
  let updatedPost;
  try {
    await mutatePostsStore(env, current => {
      const post = current.posts.find(item => item.id === postId);
      if (!post) throw new Error("Post not found.");
      post.likedBy = Array.isArray(post.likedBy) ? post.likedBy : [];
      post.viewedBy = Array.isArray(post.viewedBy) ? post.viewedBy : [];
      post.comments = Array.isArray(post.comments) ? post.comments : [];
      if (action === "like") {
        const likedIndex = post.likedBy.indexOf(visitorHash);
        if (likedIndex >= 0) post.likedBy.splice(likedIndex, 1);
        else if (post.likedBy.length < POST_VISITOR_LIMIT) post.likedBy.push(visitorHash);
      } else if (action === "view") {
        if (!post.viewedBy.includes(visitorHash) && post.viewedBy.length < POST_VISITOR_LIMIT) post.viewedBy.push(visitorHash);
      } else if (action === "comments") {
        const name = cleanPostText(body && body.name, 32) || "Visitor";
        const commentText = cleanPostText(body && body.text, 500);
        if (!commentText) throw new Error("Write a comment before posting.");
        post.comments.push({ id: crypto.randomUUID(), name, text: commentText, createdAt: new Date().toISOString() });
        if (post.comments.length > POST_COMMENT_LIMIT) post.comments.splice(0, post.comments.length - POST_COMMENT_LIMIT);
      }
      post.likes = post.likedBy.length;
      post.views = post.viewedBy.length;
      post.updatedAt = new Date().toISOString();
      updatedPost = post;
      return true;
    });
    const latest = await readPostsStore(env);
    const finalPost = latest.store.posts.find(post => post.id === postId);
    if (!finalPost) throw new Error("The saved post could not be verified in storage. Please retry.");
    return adminJson({ post: toPublicPost(finalPost, visitorHash), verifiedAt: new Date().toISOString() });
  } catch (error) {
    const notFound = error && error.message === "Post not found.";
    const validationError = error && error.message === "Write a comment before posting.";
    const status = notFound ? 404 : validationError ? 400 : postsStorageStatus(error);
    return adminJson({
      error: notFound || validationError ? error.message : postsStorageError(error),
      code: notFound ? "POST_NOT_FOUND" : validationError ? "COMMENT_REQUIRED" : "POST_ACTION_FAILED"
    }, status);
  }
}

export default {
  async scheduled(controller, env, ctx) {
    const scheduledTime = controller && controller.scheduledTime ? controller.scheduledTime : Date.now();
    ctx.waitUntil(captureDailyContactScreenshot(env, scheduledTime).catch((error) => {
      console.error("Scheduled daily Altuvera screenshot failed:", error);
    }));
  },
  async fetch(request, env) {
    const incoming = new URL(request.url);

    if (incoming.pathname === "/api/portfolio/admin/login" ||
        incoming.pathname === "/api/portfolio/admin/session" ||
        incoming.pathname === "/api/portfolio/admin/logout") {
      return portfolioAdminRoute(request, env, incoming);
    }


    if (incoming.pathname === "/api/portfolio/location" ||
        incoming.pathname === "/api/portfolio/location/pair" ||
        incoming.pathname === "/api/portfolio/location/revoke") {
      return portfolioLocationAdminRoute(request, env, incoming);
    }
    if (incoming.pathname === "/api/portfolio/location/claim") {
      return portfolioLocationClaimRoute(request, env);
    }
    if (incoming.pathname === "/api/portfolio/location/device") {
      return portfolioLocationDeviceRoute(request, env);
    }

    if (incoming.pathname === "/api/portfolio/content") {
      return portfolioContentRoute(request, env, incoming);
    }

    if (incoming.pathname === "/api/portfolio/media/upload") {
      return portfolioMediaUploadRoute(request, env, incoming);
    }

    if (incoming.pathname.startsWith("/api/portfolio/posts")) {
      return portfolioPostsRoute(request, env, incoming);
    }

    if (incoming.pathname === "/api/visitor-location" && request.method === "GET") {
      return visitorLocation(request);
    }

    if (incoming.pathname === "/api/workshots/manifest" && request.method === "GET") {
      return workshotManifest(env);
    }

    if (incoming.pathname === "/api/workshots/refresh" && request.method === "POST") {
      return startWorkshotRefresh(request, env, incoming);
    }

    if (incoming.pathname === "/api/workshots/contact-daily/refresh" && request.method === "POST") {
      return refreshDailyContactScreenshot(request, env, incoming);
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
