(() => {
  "use strict";

  const loader = document.getElementById("loader");
  const progressLabel = document.getElementById("ld-num");
  const progressBar = document.getElementById("ld-f");
  const year = document.getElementById("year");
  const hero = document.getElementById("hero");
  const about = document.getElementById("about");
  const learnButton = document.getElementById("btn-learn");
  const backButton = document.getElementById("btn-back");
  const aboutHome = document.getElementById("about-home");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let assetsReady = false;
  let contentReady = false;

  function resolveContentLink(key, value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    if (key === "email") return "mailto:" + raw;
    if (key === "whatsappNumber") {
      const digits = raw.replace(/\D/g, "");
      return digits.length >= 8 ? "https://wa.me/" + digits : "";
    }
    try {
      const url = new URL(raw);
      return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
    } catch {
      return "";
    }
  }

  function applyContent(content) {
    document.querySelectorAll("[data-content]").forEach((element) => {
      const key = element.dataset.content;
      if (!Object.prototype.hasOwnProperty.call(content, key)) return;
      const value = String(content[key] == null ? "" : content[key]);
      if (element.tagName === "META") element.content = value;
      else element.textContent = value;
    });

    document.querySelectorAll("[data-content-href]").forEach((element) => {
      const key = element.dataset.contentHref;
      const href = resolveContentLink(key, content[key]);
      if (href) {
        element.href = href;
        element.hidden = false;
      } else {
        element.removeAttribute("href");
        element.hidden = true;
      }
    });
  }

  async function applyPortfolioContent() {
    try {
      const response = await fetch("/api/content", {
        credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" }
      });
      if (!response.ok) return;
      const payload = await response.json();
      if (payload.content && typeof payload.content === "object") applyContent(payload.content);
    } catch (error) {
      console.warn("Portfolio text is using its built-in defaults.", error);
    } finally {
      contentReady = true;
    }
  }

  function setView(showAbout, direction) {
    if (!hero || !about) return;
    const target = showAbout ? about : hero;
    const content = target.querySelector(showAbout ? ".about-grid" : ".hero-grid");

    hero.classList.toggle("is-active", !showAbout);
    hero.classList.toggle("hidden", showAbout);
    hero.setAttribute("aria-hidden", String(showAbout));
    about.classList.toggle("is-active", showAbout);
    about.classList.toggle("hidden", !showAbout);
    about.setAttribute("aria-hidden", String(!showAbout));

    if (content && !reduceMotion && typeof content.animate === "function") {
      const fromX = direction === "left" ? 30 : direction === "right" ? -30 : 0;
      content.animate([
        { opacity: .72, transform: "translate3d(" + fromX + "px, 8px, 0)", filter: "blur(3px)" },
        { opacity: 1, transform: "translate3d(0, 0, 0)", filter: "blur(0)" }
      ], { duration: 390, easing: "cubic-bezier(.22,.8,.22,1)" });
    }

    if (showAbout && backButton) backButton.focus({ preventScroll: true });
    if (!showAbout && learnButton) learnButton.focus({ preventScroll: true });
  }

  function setupFingerDepth() {
    const visual = document.querySelector(".hero-visual");
    if (!visual) return;
    const move = (event) => {
      if (event.pointerType !== "mouse") return;
      const bounds = visual.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const x = ((event.clientX - bounds.left) / bounds.width - .5) * 2;
      const y = ((event.clientY - bounds.top) / bounds.height - .5) * 2;
      visual.style.setProperty("--tilt-x", (x * 3.4).toFixed(2) + "deg");
      visual.style.setProperty("--tilt-y", (y * -3.4).toFixed(2) + "deg");
    };
    const reset = () => {
      visual.style.setProperty("--tilt-x", "0deg");
      visual.style.setProperty("--tilt-y", "0deg");
    };
    visual.addEventListener("pointermove", move, { passive: true });
    visual.addEventListener("pointerleave", reset, { passive: true });
    visual.addEventListener("pointerup", reset, { passive: true });
    visual.addEventListener("pointercancel", reset, { passive: true });
  }


  async function applyPortfolioImages() {
    try {
      const response = await fetch("/api/assets", {
        credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" }
      });
      if (!response.ok) return;
      const payload = await response.json();
      const assets = new Map((Array.isArray(payload.assets) ? payload.assets : [])
        .map((asset) => [asset.assetKey, asset]));

      document.querySelectorAll("[data-site-asset]").forEach((image) => {
        const asset = assets.get(image.dataset.siteAsset);
        if (!asset || !asset.url) return;
        image.src = asset.url;
        if (asset.altText) image.alt = asset.altText;
      });

      const loaderAsset = assets.get("loader-logo");
      const loaderImage = document.getElementById("loader-image");
      const loaderFallback = document.getElementById("loader-fallback");
      if (loaderAsset && loaderImage) {
        loaderImage.onload = () => {
          loaderImage.hidden = false;
          if (loaderFallback) loaderFallback.hidden = true;
        };
        loaderImage.onerror = () => {
          loaderImage.hidden = true;
          if (loaderFallback) loaderFallback.hidden = false;
        };
        loaderImage.src = loaderAsset.url;
      }

      const siteIcon = assets.get("site-icon");
      if (siteIcon && siteIcon.url) {
        const favicon = document.getElementById("site-favicon");
        const apple = document.getElementById("site-apple-icon");
        if (favicon) favicon.href = siteIcon.url;
        if (apple) apple.href = siteIcon.url;
      }
    } catch (error) {
      console.warn("Portfolio images are using their built-in defaults.", error);
    } finally {
      assetsReady = true;
    }
  }

  function finishLoader() {
    if (!loader) return;
    document.body.classList.add("is-ready");
    loader.classList.add("done");
    window.setTimeout(() => loader.remove(), 750);
  }

  function runLoader() {
    if (!loader) return;
    if (reduceMotion) {
      finishLoader();
      return;
    }
    const start = performance.now();
    const minimumDuration = 960;
    const maximumWait = 1700;
    function tick(now) {
      const elapsed = now - start;
      let progress = Math.min(1, elapsed / minimumDuration);
      if ((!assetsReady || !contentReady) && elapsed < maximumWait) progress = Math.min(.84, progress);
      const value = Math.round(progress * 100);
      if (progressLabel) progressLabel.textContent = String(value);
      if (progressBar) progressBar.style.width = value + "%";
      if (progress < 1) window.requestAnimationFrame(tick);
      else window.setTimeout(finishLoader, 150);
    }
    window.requestAnimationFrame(tick);
  }

  if (year) year.textContent = String(new Date().getFullYear());
  if (learnButton) learnButton.addEventListener("click", () => setView(true, "left"));
  if (backButton) backButton.addEventListener("click", () => setView(false, "right"));
  if (aboutHome) aboutHome.addEventListener("click", (event) => {
    event.preventDefault();
    setView(false, "right");
  });
  const storyNav = document.getElementById("nav-story");
  if (storyNav) storyNav.addEventListener("click", () => setView(true, "left"));

  function openPrivateStudio() {
    window.location.assign("/admin");
  }

  let lastStudioKeyAt = 0;
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && about && about.classList.contains("is-active")) {
      setView(false, "right");
    }

    const target = event.target;
    const editing = target && target.closest &&
      target.closest("input, textarea, select, [contenteditable='true']");
    const noModifiers = !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
    if (editing || !noModifiers || event.key !== "." || event.repeat) return;

    event.preventDefault();
    const now = performance.now();
    if (now - lastStudioKeyAt <= 900) {
      lastStudioKeyAt = 0;
      openPrivateStudio();
    } else {
      lastStudioKeyAt = now;
    }
  });

  const homeBrandMark = document.querySelector("#hero .brand-mark");
  if (homeBrandMark) {
    let lastBrandTapAt = 0;
    homeBrandMark.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const now = performance.now();
      if (now - lastBrandTapAt <= 1100) {
        lastBrandTapAt = 0;
        homeBrandMark.classList.remove("studio-armed");
        openPrivateStudio();
        return;
      }
      lastBrandTapAt = now;
      homeBrandMark.classList.add("studio-armed");
      window.setTimeout(() => homeBrandMark.classList.remove("studio-armed"), 1150);
    }, true);
  }

  const visitorClock = document.getElementById("visitor-clock");
  const visitorLocation = document.getElementById("visitor-location");
  const visitorLocationLabel = document.getElementById("visitor-location-label");
  const previewSyncStatus = document.getElementById("preview-sync-status");
  let visitorTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  let visitorCity = "";
  let visitorCountry = "";

  function renderVisitorClock() {
    if (!visitorClock) return;
    let timeText;
    try {
      timeText = new Intl.DateTimeFormat("en-US", {
        timeZone: visitorTimeZone,
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        hour12: true
      }).format(new Date());
    } catch {
      visitorTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      timeText = new Intl.DateTimeFormat("en-US", {
        hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true
      }).format(new Date());
    }
    const placeLabel = [visitorCity, visitorCountry].filter(Boolean).join(", ").toUpperCase();
    visitorClock.textContent = placeLabel ? timeText + " · " + placeLabel : timeText;
  }

  function getPreciseDeviceCoordinates() {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve(null);
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const latitude = Number(position.coords && position.coords.latitude);
          const longitude = Number(position.coords && position.coords.longitude);
          if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
            resolve(null);
            return;
          }
          resolve({ latitude, longitude });
        },
        () => resolve(null),
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 120000
        }
      );
    });
  }

  async function reverseGeocodeVisitor(coordinates) {
    const query = new URLSearchParams({ localityLanguage: "en" });
    if (coordinates) {
      query.set("latitude", String(coordinates.latitude));
      query.set("longitude", String(coordinates.longitude));
    }

    // This key-free endpoint is deliberately called from the visitor's browser.
    // With coordinates, it must receive live coordinates obtained with browser permission.
    const response = await fetch(
      "https://api.bigdatacloud.net/data/reverse-geocode-client?" + query.toString(),
      {
        method: "GET",
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        headers: { Accept: "application/json" }
      }
    );
    if (!response.ok) throw new Error("Reverse geocoding is unavailable (" + response.status + ").");
    return response.json();
  }

  async function getNetworkLocationFallback() {
    const response = await fetch("/api/visitor-location", {
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" }
    });
    if (!response.ok) throw new Error("Network location is unavailable.");
    const place = await response.json();
    let countryName = "";
    if (place.countryCode) {
      try {
        countryName = new Intl.DisplayNames(["en"], { type: "region" }).of(place.countryCode) || "";
      } catch {
        countryName = String(place.countryCode);
      }
    }
    return {
      locality: place.city || place.region || "",
      city: place.city || place.region || "",
      countryName,
      timezone: place.timezone || ""
    };
  }

  async function applyVisitorLocation() {
    renderVisitorClock();
    window.setInterval(renderVisitorClock, 1000);
    if (visitorLocation) visitorLocation.textContent = "Allow location to identify your area…";

    let coordinates = await getPreciseDeviceCoordinates();
    let place = null;
    let precise = false;

    try {
      place = await reverseGeocodeVisitor(coordinates);
      precise = Boolean(coordinates && place && place.lookupSource !== "ipGeolocation");
    } catch (error) {
      // If GPS reverse lookup is temporarily unavailable, retry with the provider's
      // client-side IP estimate, which does not require coordinates.
      if (coordinates) {
        try {
          place = await reverseGeocodeVisitor(null);
        } catch {
          place = null;
        }
      }
      console.warn("Precise visitor reverse geocoding was unavailable.", error);
    }

    if (!place) {
      try {
        place = await getNetworkLocationFallback();
      } catch (error) {
        console.warn("Visitor network location is unavailable.", error);
      }
    }

    if (place) {
      const locality = String(place.locality || "").trim();
      const city = String(place.city || "").trim();
      const subdivision = String(place.principalSubdivision || "").trim();
      visitorCity = locality || city || subdivision;
      visitorCountry = String(place.countryName || "").trim();

      if (!visitorCountry && place.countryCode) {
        try {
          visitorCountry = new Intl.DisplayNames(["en"], { type: "region" }).of(place.countryCode) || "";
        } catch {
          visitorCountry = String(place.countryCode);
        }
      }

      // Use the visitor device's local timezone for the clock, not a capital-city default.
      visitorTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || visitorTimeZone;

      if (visitorLocation) {
        visitorLocation.textContent =
          [visitorCity, visitorCountry].filter(Boolean).join(", ") || "Location unavailable";
      }
      if (visitorLocationLabel) {
        visitorLocationLabel.textContent = precise ? "CURRENT AREA" : "APPROXIMATE AREA";
      }
      renderVisitorClock();
    } else {
      if (visitorLocation) visitorLocation.textContent = "Location unavailable";
      if (visitorLocationLabel) visitorLocationLabel.textContent = "LOCATION UNAVAILABLE";
    }
  }



  function applyWorkshotManifest(manifest) {
    const screenshots = manifest && manifest.screenshots && typeof manifest.screenshots === "object"
      ? manifest.screenshots : {};
    document.querySelectorAll(".site-screenshot[data-workshot-key]").forEach((fallback) => {
      const shot = screenshots[fallback.dataset.workshotKey];
      if (!shot || !shot.url || fallback.dataset.liveWorkshotUrl === shot.url) return;

      const preview = fallback.closest(".work-preview");
      if (!preview) return;
      const layer = new Image();
      layer.className = "site-screenshot-live";
      layer.alt = "";
      layer.setAttribute("aria-hidden", "true");
      layer.decoding = "async";
      layer.onload = () => {
        const previousLayers = Array.from(preview.querySelectorAll(".site-screenshot-live"));
        const tag = preview.querySelector(".preview-tag");
        if (tag) preview.insertBefore(layer, tag);
        else preview.appendChild(layer);
        requestAnimationFrame(() => layer.classList.add("is-visible"));
        fallback.dataset.liveWorkshotUrl = shot.url;
        window.setTimeout(() => previousLayers.forEach((oldLayer) => oldLayer.remove()), 720);
        preview.classList.add("preview-loaded");
      };
      layer.onerror = () => layer.remove();
      layer.src = shot.url;
    });
  }

  async function readWorkshotManifest() {
    const response = await fetch("/api/workshots/manifest", {
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" }
    });
    if (!response.ok) throw new Error("Live preview manifest unavailable.");
    const manifest = await response.json();
    applyWorkshotManifest(manifest);
    return manifest;
  }

  function delay(milliseconds) {
    return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
  }

  async function refreshWorkshots() {
    try {
      let manifest = await readWorkshotManifest();
      let state = manifest.status && manifest.status.state || "idle";

      for (let job = 0; job < 5; job += 1) {
        const response = await fetch("/api/workshots/refresh", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { Accept: "application/json" }
        });
        const result = await response.json();
        state = result.state || state;

        if (previewSyncStatus && state === "refreshing") {
          previewSyncStatus.textContent = "Refreshing live Altuvera previews";
        }

        if (state === "refreshing") {
          for (let attempt = 0; attempt < 28; attempt += 1) {
            await delay(1000);
            manifest = await readWorkshotManifest();
            state = manifest.status && manifest.status.state || state;
            if (state !== "refreshing") break;
          }
        } else {
          manifest = await readWorkshotManifest();
          state = manifest.status && manifest.status.state || state;
        }

        if (state === "ready" || state === "partial" || state === "failed") break;
      }

      if (previewSyncStatus) {
        previewSyncStatus.textContent = state === "ready"
          ? "Latest captures from Altuvera"
          : state === "partial" || state === "failed"
            ? "Saved previews retained; remaining captures will retry"
            : "Refreshing live Altuvera previews";
      }
    } catch (error) {
      if (previewSyncStatus) previewSyncStatus.textContent = "Showing the latest saved previews";
      console.warn("Portfolio previews are using their saved captures.", error);
    }
  }

  const workCards = document.querySelectorAll(".work-card");
  if (!reduceMotion && "IntersectionObserver" in window) {
    const workObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.14, rootMargin: "0px 0px -35px 0px" });
    workCards.forEach((card, index) => {
      card.classList.add("has-motion");
      card.style.setProperty("--reveal-delay", Math.min(index * 85, 255) + "ms");
      workObserver.observe(card);
    });
  }

  document.querySelectorAll(".site-screenshot").forEach((image) => {
    image.addEventListener("error", () => image.closest(".work-preview")?.classList.add("preview-unavailable"), { once: true });
    image.addEventListener("load", () => image.closest(".work-preview")?.classList.add("preview-loaded"), { once: true });
  });

  setupFingerDepth();

  document.querySelectorAll(".portrait-image").forEach((image) => {
    image.addEventListener("error", () => {
      const frame = image.closest(".portrait-frame, .about-photo-frame");
      if (frame) frame.classList.add("portrait-fallback");
    });
    image.addEventListener("load", () => {
      const frame = image.closest(".portrait-frame, .about-photo-frame");
      if (frame) frame.classList.remove("portrait-fallback");
    });
  });

  const imagePromise = applyPortfolioImages();
  const contentPromise = applyPortfolioContent();
  applyVisitorLocation();
  refreshWorkshots();
  runLoader();
  Promise.allSettled([imagePromise, contentPromise]).then(() => {
    if (progressBar && !loader?.classList.contains("done")) progressBar.style.width = "100%";
  });
})();