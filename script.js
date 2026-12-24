(() => {
  "use strict";

  const loader = document.getElementById("loader");
  const progressLabel = document.getElementById("ld-num");
  const progressBar = document.getElementById("ld-f");
  const year = document.getElementById("year");
  const hero = document.getElementById("hero");
  const about = document.getElementById("about");
  const screenshotsView = document.getElementById("selected-work");
  const contactView = document.getElementById("contact");
  const learnButton = document.getElementById("btn-learn");
  const backButton = document.getElementById("btn-back");
  const aboutHome = document.getElementById("about-home");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const nativeRailTimeline = !reduceMotion && !!window.CSS &&
    typeof window.CSS.supports === "function" &&
    window.CSS.supports("view-timeline-name: --work-gallery") &&
    window.CSS.supports("animation-timeline: --work-gallery") &&
    window.CSS.supports("animation-range: 10% 90%");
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

  const portfolioViews = [hero, about, screenshotsView, contactView].filter(Boolean);
  const viewSlugs = { hero: "home", about: "bio", "selected-work": "screenshots", contact: "contact" };
  const slugViews = { home: "hero", bio: "about", screenshots: "selected-work", contact: "contact" };
  const viewContent = { hero: ".hero-grid", about: ".about-grid", "selected-work": ".work-shell", contact: ".contact-shell" };

  function currentViewFromHash() {
    const slug = String(window.location.hash || "").replace(/^#/, "").toLowerCase();
    return slugViews[slug] || "hero";
  }

  function setView(view, direction, updateHistory = true) {
    const viewId = typeof view === "boolean" ? (view ? "about" : "hero") : view;
    const target = portfolioViews.find((item) => item.id === viewId);
    if (!target) return;

    portfolioViews.forEach((item) => {
      const active = item === target;
      item.classList.toggle("is-active", active);
      item.classList.toggle("hidden", !active);
      item.setAttribute("aria-hidden", String(!active));
      if (active) item.scrollTop = 0;
    });

    document.querySelectorAll("[data-view-target]").forEach((control) => {
      const active = control.dataset.viewTarget === viewId;
      if (active) control.setAttribute("aria-current", "page");
      else control.removeAttribute("aria-current");
    });

    const content = target.querySelector(viewContent[viewId] || "h1");
    if (content && !reduceMotion && typeof content.animate === "function") {
      const fromX = direction === "right" ? -26 : 26;
      content.animate([
        { opacity: .68, transform: "translate3d(" + fromX + "px, 10px, 0)", filter: "blur(3px)" },
        { opacity: 1, transform: "translate3d(0, 0, 0)", filter: "blur(0)" }
      ], { duration: 420, easing: "cubic-bezier(.22,.8,.22,1)" });
    }

    if (updateHistory) {
      const slug = viewSlugs[viewId] || "home";
      const nextHash = "#" + slug;
      if (window.location.hash !== nextHash) {
        window.history.pushState({ portfolioView: viewId }, "", nextHash);
      }
    }
  }

  document.querySelectorAll("[data-view-target]").forEach((control) => {
    control.addEventListener("click", (event) => {
      if (control.tagName === "A") event.preventDefault();
      setView(control.dataset.viewTarget, "left");
    });
  });
  if (learnButton) learnButton.addEventListener("click", () => setView("about", "left"));
  if (backButton) backButton.addEventListener("click", () => setView("hero", "right"));
  if (aboutHome) aboutHome.addEventListener("click", (event) => {
    event.preventDefault();
    setView("hero", "right");
  });
  window.addEventListener("popstate", () => setView(currentViewFromHash(), "right", false));
  window.addEventListener("hashchange", () => setView(currentViewFromHash(), "right", false));
  setView(currentViewFromHash(), "left", false);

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
  const contactYear = document.getElementById("contact-year");
  if (contactYear) contactYear.textContent = String(new Date().getFullYear());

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
    document.querySelectorAll(".site-screenshot[data-workshot-key][data-workshot-device]").forEach((image) => {
      const shot = screenshots[image.dataset.workshotKey];
      if (!shot) return;
      const isMobile = image.dataset.workshotDevice === "mobile";
      const variant = isMobile
        ? (shot.mobile || (shot.mobileUrl ? { url: shot.mobileUrl } : null))
        : (shot.desktop || (shot.desktopUrl ? { url: shot.desktopUrl } : shot.url ? { url: shot.url } : null));
      const url = variant && variant.url;
      if (!url || image.dataset.liveWorkshotUrl === url) return;

      const preload = new Image();
      preload.decoding = "async";
      preload.onload = () => {
        image.src = url;
        image.dataset.liveWorkshotUrl = url;
        image.closest(".work-card")?.classList.add("preview-loaded");
      };
      preload.onerror = () => console.warn("A saved portfolio screenshot could not be loaded.", image.dataset.workshotKey, image.dataset.workshotDevice);
      preload.src = url;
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
        if (state === "queued" && job < 4) await delay(3500);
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

  const workCards = Array.from(document.querySelectorAll(".work-card"));
  const previewStates = new WeakMap();
  const visibleWorkCards = new Set();

  function stopPreviewAutoScroll(card) {
    const state = previewStates.get(card);
    if (!state) return;
    state.visible = false;
    if (state.timer) window.clearTimeout(state.timer);
    if (state.animation) state.animation.cancel();
    state.timer = null;
    state.animation = null;
    card.querySelectorAll(".device-screen .site-screenshot").forEach((image) => {
      image.style.transform = "";
    });
  }

  function activePreviewScreen(card) {
    return Array.from(card.querySelectorAll(".device-screen")).find((screen) => screen.getClientRects().length > 0);
  }

  async function runPreviewScrollCycle(card, state) {
    if (!state.visible || document.visibilityState !== "visible" || reduceMotion) return;
    const screen = activePreviewScreen(card);
    const image = screen && screen.querySelector(".site-screenshot");
    if (!screen || !image || !image.complete || image.naturalHeight < 2) {
      state.timer = window.setTimeout(() => runPreviewScrollCycle(card, state), 1800);
      return;
    }
    const distance = Math.max(0, image.getBoundingClientRect().height - screen.clientHeight);
    if (distance < 18) return;

    const duration = Math.max(10000, Math.min(32000, distance * 15));
    const down = image.animate(
      [{ transform: "translate3d(0,0,0)" }, { transform: "translate3d(0,-" + distance + "px,0)" }],
      { duration, easing: "linear", fill: "forwards" }
    );
    state.animation = down;
    try { await down.finished; } catch { return; }
    if (!state.visible || document.visibilityState !== "visible") return;

    const up = image.animate(
      [{ transform: "translate3d(0,-" + distance + "px,0)" }, { transform: "translate3d(0,0,0)" }],
      { duration, easing: "linear", fill: "forwards" }
    );
    state.animation = up;
    try { await up.finished; } catch { return; }
    if (state.visible && document.visibilityState === "visible") runPreviewScrollCycle(card, state);
  }

  function startPreviewAutoScroll(card) {
    if (reduceMotion) return;
    let state = previewStates.get(card);
    if (!state) {
      state = { visible: false, timer: null, animation: null };
      previewStates.set(card, state);
    }
    state.visible = true;
    if (state.timer) window.clearTimeout(state.timer);
    if (state.animation) state.animation.cancel();
    state.timer = window.setTimeout(() => runPreviewScrollCycle(card, state), 10000);
  }

  if (!reduceMotion && "IntersectionObserver" in window) {
    const workObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const card = entry.target;
        if (entry.isIntersecting && entry.intersectionRatio >= .28) {
          card.classList.add("is-visible");
          visibleWorkCards.add(card);
          startPreviewAutoScroll(card);
        } else {
          visibleWorkCards.delete(card);
          stopPreviewAutoScroll(card);
        }
      });
    }, { threshold: [0, .28, .55], rootMargin: "0px 0px -20px 0px" });
    workCards.forEach((card, index) => {
      card.classList.add("has-motion");
      card.style.setProperty("--reveal-delay", Math.min(index * 90, 270) + "ms");
      workObserver.observe(card);
    });
  } else {
    workCards.forEach((card) => card.classList.add("is-visible"));
  }

  const workScrollOuter = document.getElementById("work-scroll-outer");
  const workStickyStage = document.getElementById("work-sticky-stage");
  const workRailWindow = document.getElementById("work-rail-window");
  const workRailTrack = document.getElementById("work-grid");
  const workSlidePrev = document.querySelector("[data-work-slide-prev]");
  const workSlideNext = document.querySelector("[data-work-slide-next]");
  const workSlideCurrent = document.querySelector("[data-work-slide-current]");
  const workSlideTotal = document.querySelector("[data-work-slide-total]");
  const workSlideProgress = document.querySelector("[data-work-slide-progress]");
  let workRailMetrics = { start: 0, travel: 0, height: 0, count: workCards.length };
  let workRailFrame = 0;
  let workRailLayoutFrame = 0;

  function clampRailProgress(value) {
    return Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  }

  function measureWorkRail() {
    if (!workScrollOuter || !workStickyStage || !workRailWindow || !workRailTrack ||
        !screenshotsView || !screenshotsView.clientHeight || !workCards.length) return false;
    const viewportHeight = screenshotsView.clientHeight;
    const mobile = window.matchMedia("(max-width: 760px)").matches;
    const slideDistance = Math.max(mobile ? 280 : 340, Math.round(viewportHeight * (mobile ? .74 : .8)));
    const travel = slideDistance * Math.max(0, workCards.length - 1);
    workStickyStage.style.height = viewportHeight + "px";
    workStickyStage.style.setProperty("--work-stage-height", viewportHeight + "px");
    workScrollOuter.style.height = (viewportHeight + travel) + "px";
    workRailTrack.style.setProperty("--work-slide-count", String(workCards.length));
    workRailTrack.style.width = (workCards.length * 100) + "%";
    const timelineSpan = (viewportHeight * 2) + travel;
    workScrollOuter.style.setProperty("--work-range-start", ((viewportHeight / timelineSpan) * 100).toFixed(4) + "%");
    workScrollOuter.style.setProperty("--work-range-end", (((viewportHeight + travel) / timelineSpan) * 100).toFixed(4) + "%");
    workRailTrack.style.setProperty("--work-rail-end-x", "-" + Math.round(workRailWindow.clientWidth * (workCards.length - 1)) + "px");
    const viewRect = screenshotsView.getBoundingClientRect();
    const outerRect = workScrollOuter.getBoundingClientRect();
    workRailMetrics = {
      start: outerRect.top - viewRect.top + screenshotsView.scrollTop,
      travel,
      height: viewportHeight,
      count: workCards.length
    };
    if (workSlideTotal) workSlideTotal.textContent = String(workCards.length).padStart(2, "0");
    return true;
  }

  function renderWorkRail() {
    workRailFrame = 0;
    if (!workStickyStage || !screenshotsView || !screenshotsView.classList.contains("is-active")) return;
    if (!workRailMetrics.height && !measureWorkRail()) return;
    const travel = workRailMetrics.travel;
    const localScroll = screenshotsView.scrollTop - workRailMetrics.start;
    const progress = travel > 0 ? clampRailProgress(localScroll / travel) : 0;
    const activeIndex = Math.round(progress * Math.max(0, workRailMetrics.count - 1));
    const horizontalDistance = Math.max(0, workRailWindow.clientWidth) * Math.max(0, workRailMetrics.count - 1);
    if (!nativeRailTimeline) workRailTrack.style.transform = "translate3d(" + (-horizontalDistance * progress).toFixed(2) + "px,0,0)";
    if (workSlideCurrent) workSlideCurrent.textContent = String(activeIndex + 1).padStart(2, "0");
    if (workSlideProgress) workSlideProgress.style.width = (progress * 100).toFixed(2) + "%";
    if (workSlidePrev) workSlidePrev.disabled = activeIndex === 0;
    if (workSlideNext) workSlideNext.disabled = activeIndex >= workRailMetrics.count - 1;
    workCards.forEach((card, index) => {
      const active = index === activeIndex;
      card.classList.toggle("is-active", active);
      card.setAttribute("aria-hidden", String(!active));
      card.querySelectorAll("a[href],button:not([disabled]),input,select,textarea,[tabindex]").forEach((element) => {
        if (!element.hasAttribute("data-original-tabindex")) {
          element.dataset.originalTabindex = element.getAttribute("tabindex") ?? "";
        }
        element.tabIndex = active ? (element.dataset.originalTabindex === "" ? 0 : Number(element.dataset.originalTabindex)) : -1;
      });
    });
  }

  function scheduleWorkRailFrame() {
    if (workRailFrame) return;
    workRailFrame = window.requestAnimationFrame(renderWorkRail);
  }

  function scheduleWorkRailLayout() {
    if (workRailLayoutFrame) window.cancelAnimationFrame(workRailLayoutFrame);
    workRailLayoutFrame = window.requestAnimationFrame(() => {
      workRailLayoutFrame = 0;
      if (!measureWorkRail()) return;
      renderWorkRail();
    });
  }

  function goToWorkSlide(index) {
    if (!workScrollOuter || !screenshotsView || !workCards.length) return;
    if (!workRailMetrics.height) measureWorkRail();
    const safeIndex = Math.min(workCards.length - 1, Math.max(0, index));
    const fraction = workCards.length > 1 ? safeIndex / (workCards.length - 1) : 0;
    const destination = workRailMetrics.start + workRailMetrics.travel * fraction;
    screenshotsView.scrollTo({
      top: Math.max(0, destination),
      behavior: reduceMotion ? "auto" : "smooth"
    });
  }

  if (!reduceMotion && workScrollOuter && workStickyStage && workRailWindow && workRailTrack && screenshotsView) {
    screenshotsView.addEventListener("scroll", scheduleWorkRailFrame, { passive: true });
    window.addEventListener("resize", scheduleWorkRailLayout, { passive: true });
    window.addEventListener("orientationchange", scheduleWorkRailLayout, { passive: true });
    if (window.visualViewport) window.visualViewport.addEventListener("resize", scheduleWorkRailLayout, { passive: true });
    if (workSlidePrev) workSlidePrev.addEventListener("click", () => {
      const active = Number(workSlideCurrent?.textContent || "1") - 1;
      goToWorkSlide(active - 1);
    });
    if (workSlideNext) workSlideNext.addEventListener("click", () => {
      const active = Number(workSlideCurrent?.textContent || "1") - 1;
      goToWorkSlide(active + 1);
    });
    workStickyStage.addEventListener("keydown", (event) => {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        goToWorkSlide(Number(workSlideCurrent?.textContent || "1"));
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        goToWorkSlide(Number(workSlideCurrent?.textContent || "1") - 2);
      }
    });
    const railViewObserver = new MutationObserver(() => {
      if (screenshotsView.classList.contains("is-active")) scheduleWorkRailLayout();
    });
    railViewObserver.observe(screenshotsView, { attributes: true, attributeFilter: ["class"] });
    window.setTimeout(scheduleWorkRailLayout, 160);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") {
      visibleWorkCards.forEach(stopPreviewAutoScroll);
    } else {
      visibleWorkCards.forEach(startPreviewAutoScroll);
    }
  });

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