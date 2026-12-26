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

  document.documentElement.style.colorScheme = "dark";
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.setAttribute("content", "#020202");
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

  function setupScrollRevealMotion() {
    const selectors = [
      "#about .about-visual", "#about .about-copy", "#about .about-fact",
      "#contact .contact-copy", "#contact .contact-method",
      ".portfolio-footer"
    ];
    const elements = Array.from(document.querySelectorAll(selectors.join(",")));
    elements.forEach((element, index) => {
      element.classList.add("scroll-reveal");
      element.style.setProperty("--scroll-reveal-delay", (index % 4) * 75 + "ms");
    });
    if (reduceMotion || !("IntersectionObserver" in window)) {
      elements.forEach((element) => element.classList.add("is-in-view"));
      return;
    }
    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in-view");
        currentObserver.unobserve(entry.target);
      });
    }, { threshold: .14, rootMargin: "0px 0px -7% 0px" });
    elements.forEach((element) => observer.observe(element));
  }

  function setupHeroParticleMerging() {
    const canvas = document.getElementById("hero-particles");
    if (!canvas || reduceMotion || !canvas.getContext) return;
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) return;

    const particles = Array.from({ length: 58 }, (_, index) => ({
      x: Math.random(), y: Math.random(),
      vx: 0, vy: 0,
      phase: Math.random() * Math.PI * 2,
      radius: .75 + Math.random() * 1.25,
      group: index % 3
    }));
    const hubs = [
      { x: .24, y: .29 },
      { x: .68, y: .43 },
      { x: .43, y: .78 }
    ];
    let width = 0;
    let height = 0;
    let frame = 0;
    let visible = false;
    let dpr = 1;
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--green-bright").trim() || "#4c784f";

    function resize() {
      const bounds = canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      width = bounds.width;
      height = bounds.height;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw(timestamp) {
      frame = 0;
      if (!visible || document.visibilityState !== "visible" ||
          !hero.classList.contains("is-active")) return;
      context.clearRect(0, 0, width, height);
      const time = timestamp * .0002;
      const points = [];

      particles.forEach((particle) => {
        const hub = hubs[particle.group];
        const driftX = Math.sin(time + particle.phase) * .018;
        const driftY = Math.cos(time * .86 + particle.phase) * .022;
        const dx = (hub.x + driftX - particle.x) * width;
        const dy = (hub.y + driftY - particle.y) * height;
        particle.vx = (particle.vx + dx * .000065 + Math.sin(time * 1.1 + particle.phase) * .0012) * .984;
        particle.vy = (particle.vy + dy * .000065 + Math.cos(time + particle.phase) * .0012) * .984;
        particle.x += particle.vx;
        particle.y += particle.vy;
        if (particle.x < -.02) particle.x = 1.02;
        if (particle.x > 1.02) particle.x = -.02;
        if (particle.y < -.02) particle.y = 1.02;
        if (particle.y > 1.02) particle.y = -.02;
        points.push({ x: particle.x * width, y: particle.y * height, r: particle.radius });
      });

      context.lineWidth = .7;
      for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
          const dx = points[i].x - points[j].x;
          const dy = points[i].y - points[j].y;
          const distance = Math.hypot(dx, dy);
          if (distance > 62) continue;
          context.globalAlpha = (1 - distance / 62) * .2;
          context.strokeStyle = accent;
          context.beginPath();
          context.moveTo(points[i].x, points[i].y);
          context.lineTo(points[j].x, points[j].y);
          context.stroke();
        }
      }
      points.forEach((point) => {
        context.globalAlpha = .4;
        context.fillStyle = accent;
        context.beginPath();
        context.arc(point.x, point.y, point.r, 0, Math.PI * 2);
        context.fill();
      });
      hubs.forEach((hub, index) => {
        const x = hub.x * width;
        const y = hub.y * height;
        const glow = context.createRadialGradient(x, y, 0, x, y, 42);
        glow.addColorStop(0, accent + "24");
        glow.addColorStop(1, accent + "00");
        context.globalAlpha = .55;
        context.fillStyle = glow;
        context.beginPath();
        context.arc(x, y, 42, 0, Math.PI * 2);
        context.fill();
        context.globalAlpha = .42 + Math.sin(time * 2 + index) * .08;
        context.fillStyle = accent;
        context.beginPath();
        context.arc(x, y, 4.5 + Math.sin(time * 2 + index) * 1.4, 0, Math.PI * 2);
        context.fill();
      });
      context.globalAlpha = 1;
      frame = requestAnimationFrame(draw);
    }

    const observer = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      if (visible && !frame && hero.classList.contains("is-active")) {
        resize();
        frame = requestAnimationFrame(draw);
      } else if (!visible && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    }, { threshold: .05 });
    observer.observe(canvas);
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible" && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      } else if (document.visibilityState === "visible" && visible && hero.classList.contains("is-active") && !frame) {
        frame = requestAnimationFrame(draw);
      }
    });
    const viewObserver = new MutationObserver(() => {
      if (hero.classList.contains("is-active") && visible && !frame) frame = requestAnimationFrame(draw);
      else if (!hero.classList.contains("is-active") && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    });
    viewObserver.observe(hero, { attributes: true, attributeFilter: ["class"] });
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

      const loaderAsset = assets.get("about-portrait") || assets.get("hero-portrait") || assets.get("loader-logo");
      const loaderImage = document.getElementById("loader-image");
      const loaderFallback = document.getElementById("loader-fallback");
      if (loaderImage) {
        const revealPortrait = () => {
          loaderImage.hidden = false;
          if (loaderFallback) loaderFallback.hidden = true;
        };
        const showFallback = () => {
          loaderImage.hidden = true;
          if (loaderFallback) loaderFallback.hidden = false;
        };
        loaderImage.onload = revealPortrait;
        loaderImage.onerror = showFallback;
        if (loaderAsset && loaderAsset.url) {
          loaderImage.src = loaderAsset.url;
        } else if (loaderImage.complete) {
          if (loaderImage.naturalWidth > 0) revealPortrait();
          else showFallback();
        }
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

  function applyContactDailyScreenshot(daily, screenshots) {
    const image = document.getElementById("contact-daily-shot");
    const placeholder = document.getElementById("contact-daily-placeholder");
    const pageLabel = document.getElementById("contact-daily-page");
    const updatedLabel = document.getElementById("contact-daily-updated");
    if (!image) return;

    const fallback = screenshots && screenshots["altuvera-home"];
    const fallbackUrl = fallback && (
      fallback.desktop?.url || fallback.desktopUrl || fallback.url
    );
    const url = daily && daily.url ? daily.url : fallbackUrl;
    if (!url) {
      placeholder?.classList.add("is-visible");
      return;
    }
    if (image.dataset.liveContactShotUrl === url) return;

    const preload = new Image();
    preload.decoding = "async";
    preload.onload = () => {
      image.src = url;
      image.alt = daily
        ? "Daily Altuvera Safaris " + (daily.pageLabel || "website") + " screenshot"
        : "Latest saved Altuvera Safaris website preview";
      image.dataset.liveContactShotUrl = url;
      image.hidden = false;
      placeholder?.classList.remove("is-visible");

      if (pageLabel) {
        pageLabel.textContent = daily
          ? (daily.pageLabel || daily.pageKey || "Altuvera website")
          : "Latest saved Altuvera preview";
      }
      if (updatedLabel) {
        const rawDate = daily && (daily.updatedAt || daily.day);
        const date = rawDate ? new Date(rawDate) : null;
        updatedLabel.textContent = date && !Number.isNaN(date.getTime())
          ? (daily && daily.day ? "Updated " : "Saved ") + new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(date)
          : "Daily preview";
      }
    };
    preload.onerror = () => {
      if (!image.dataset.liveContactShotUrl) placeholder?.classList.add("is-visible");
      console.warn("The daily Altuvera website screenshot could not be displayed.");
    };
    preload.src = url;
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
    applyContactDailyScreenshot(manifest.contactDaily, manifest.screenshots);
    return manifest;
  }

  function delay(milliseconds) {
    return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
  }

  async function refreshDailyContactScreenshot() {
    try {
      let manifest = await readWorkshotManifest();
      const today = new Date().toISOString().slice(0, 10);
      if (manifest.contactDaily && manifest.contactDaily.day === today && manifest.contactDaily.url) return;

      const response = await fetch("/api/workshots/contact-daily/refresh", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" }
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok && response.status !== 202) {
        throw new Error(result.error || result.message || "Daily Altuvera capture could not be started.");
      }
      if (result.contactDaily) applyContactDailyScreenshot(result.contactDaily, manifest.screenshots);

      for (let attempt = 0; attempt < 24; attempt += 1) {
        await delay(2500);
        manifest = await readWorkshotManifest();
        if (manifest.contactDaily && manifest.contactDaily.day === today && manifest.contactDaily.url) return;
        if (manifest.contactDailyStatus && manifest.contactDailyStatus.state === "failed") break;
      }
    } catch (error) {
      console.warn("The daily Altuvera contact preview will retry automatically.", error);
    }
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

  function previewFrameOrigin(frame) {
    try { return new URL(frame.src, window.location.href).origin; }
    catch { return ""; }
  }

  function previewFrameCommand(frame, action) {
    const origin = previewFrameOrigin(frame);
    if (!frame || !frame.contentWindow || !origin) return;
    try {
      frame.contentWindow.postMessage({ type: "altuvera:portfolio-preview", action }, origin);
    } catch (error) {
      // The frame can still be on its initial about:blank document before load.
      console.debug("Live preview bridge will retry after the frame loads.", error);
    }
  }

  function fitLiveFrame(frame) {
    const screen = frame && frame.closest(".device-screen");
    if (!screen || !screen.clientWidth || !screen.clientHeight) return;
    const mobile = frame.dataset.previewDevice === "mobile";
    const viewportWidth = mobile ? 390 : 1440;
    const viewportHeight = mobile ? 844 : 900;
    const scale = Math.min(screen.clientWidth / viewportWidth, screen.clientHeight / viewportHeight);
    frame.style.setProperty("--preview-scale", Math.max(.08, scale).toFixed(4));
  }

  const liveDeviceFrames = Array.from(document.querySelectorAll(".site-live-frame"));
  liveDeviceFrames.forEach((frame) => {
    fitLiveFrame(frame);
    frame.addEventListener("load", () => {
      fitLiveFrame(frame);
      const card = frame.closest(".work-card");
      const state = card && previewStates.get(card);
      if (state && state.visible && screenshotsView.classList.contains("is-active")) {
        previewFrameCommand(frame, "start");
      }
    });
  });

  if ("ResizeObserver" in window) {
    const deviceResizeObserver = new ResizeObserver((entries) => {
      entries.forEach((entry) => {
        const frame = entry.target.querySelector(".site-live-frame");
        if (frame) fitLiveFrame(frame);
      });
    });
    document.querySelectorAll(".device-screen").forEach((screen) => deviceResizeObserver.observe(screen));
  } else {
    window.addEventListener("resize", () => liveDeviceFrames.forEach(fitLiveFrame), { passive: true });
  }

  window.addEventListener("message", (event) => {
    if (!event.data || event.data.type !== "altuvera:portfolio-preview-ready") return;
    const frame = liveDeviceFrames.find((candidate) => candidate.contentWindow === event.source);
    if (!frame || event.origin !== previewFrameOrigin(frame)) return;
    const screen = frame.closest(".device-screen");
    if (screen) screen.classList.add("is-live-ready");
    fitLiveFrame(frame);
  });

  function stopPreviewAutoScroll(card) {
    const state = previewStates.get(card);
    if (state) {
      state.visible = false;
      if (state.timer) window.clearTimeout(state.timer);
      state.timer = null;
    }
    card.querySelectorAll(".site-live-frame").forEach((frame) => previewFrameCommand(frame, "stop"));
  }

  function runPreviewScrollCycle(card, state) {
    if (!state.visible || document.visibilityState !== "visible" ||
        !screenshotsView.classList.contains("is-active") || reduceMotion) return;
    card.querySelectorAll(".site-live-frame").forEach((frame) => {
      fitLiveFrame(frame);
      previewFrameCommand(frame, "start");
    });
  }

  function startPreviewAutoScroll(card) {
    if (reduceMotion || document.visibilityState !== "visible" ||
        !screenshotsView.classList.contains("is-active")) return;
    let state = previewStates.get(card);
    if (!state) {
      state = { visible: false, timer: null };
      previewStates.set(card, state);
    }
    state.visible = true;
    if (state.timer) window.clearTimeout(state.timer);
    state.timer = window.setTimeout(() => runPreviewScrollCycle(card, state), 850);
  }

  if (!reduceMotion && "IntersectionObserver" in window) {
    const workObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const card = entry.target;
        if (entry.isIntersecting && entry.intersectionRatio >= .28 && screenshotsView.classList.contains("is-active")) {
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

  if (!reduceMotion && workScrollOuter && workStickyStage && workRailWindow && workRailTrack && screenshotsView) {
    screenshotsView.addEventListener("scroll", scheduleWorkRailFrame, { passive: true });
    window.addEventListener("resize", scheduleWorkRailLayout, { passive: true });
    window.addEventListener("orientationchange", scheduleWorkRailLayout, { passive: true });
    if (window.visualViewport) window.visualViewport.addEventListener("resize", scheduleWorkRailLayout, { passive: true });
    const railViewObserver = new MutationObserver(() => {
      if (screenshotsView.classList.contains("is-active")) scheduleWorkRailLayout();
    });
    railViewObserver.observe(screenshotsView, { attributes: true, attributeFilter: ["class"] });
    window.setTimeout(scheduleWorkRailLayout, 160);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") {
      visibleWorkCards.forEach(stopPreviewAutoScroll);
    } else if (screenshotsView.classList.contains("is-active")) {
      visibleWorkCards.forEach(startPreviewAutoScroll);
    }
  });

  const screenshotsViewObserver = new MutationObserver(() => {
    if (screenshotsView.classList.contains("is-active")) {
      visibleWorkCards.forEach(startPreviewAutoScroll);
    } else {
      visibleWorkCards.forEach(stopPreviewAutoScroll);
    }
    window.setTimeout(scheduleWorkRailLayout, 80);
  });
  screenshotsViewObserver.observe(screenshotsView, { attributes: true, attributeFilter: ["class"] });

  document.querySelectorAll(".site-screenshot").forEach((image) => {
    image.addEventListener("error", () => image.closest(".work-preview")?.classList.add("preview-unavailable"), { once: true });
    image.addEventListener("load", () => image.closest(".work-preview")?.classList.add("preview-loaded"), { once: true });
  });

  setupFingerDepth();
  setupScrollRevealMotion();
  setupHeroParticleMerging();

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
  refreshDailyContactScreenshot();
  runLoader();
  Promise.allSettled([imagePromise, contentPromise]).then(() => {
    if (progressBar && !loader?.classList.contains("done")) progressBar.style.width = "100%";
  });
})();