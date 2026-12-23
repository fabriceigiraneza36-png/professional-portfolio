(() => {
  "use strict";

  const loader = document.getElementById("loader");
  const progressLabel = document.getElementById("ld-num");
  const progressBar = document.getElementById("ld-f");
  const clock = document.getElementById("clock");
  const greeting = document.getElementById("greet");
  const year = document.getElementById("year");
  const hero = document.getElementById("hero");
  const about = document.getElementById("about");
  const learnButton = document.getElementById("btn-learn");
  const backButton = document.getElementById("btn-back");
  const aboutHome = document.getElementById("about-home");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let assetsReady = false;

  function updateClock() {
    if (!clock || !greeting) return;
    const now = new Date();
    const timeParts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Africa/Kigali", hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true
    }).format(now);
    const hour = Number(new Intl.DateTimeFormat("en-US", {
      timeZone: "Africa/Kigali", hour: "2-digit", hourCycle: "h23"
    }).format(now));
    clock.textContent = timeParts;
    greeting.textContent = hour < 12 ? "Good morning," :
      hour < 17 ? "Good afternoon," : hour < 21 ? "Good evening," : "Good night,";
  }

  function setView(showAbout) {
    if (!hero || !about) return;
    hero.classList.toggle("is-active", !showAbout);
    hero.classList.toggle("hidden", showAbout);
    hero.setAttribute("aria-hidden", String(showAbout));
    about.classList.toggle("is-active", showAbout);
    about.classList.toggle("hidden", !showAbout);
    about.setAttribute("aria-hidden", String(!showAbout));
    if (showAbout && backButton) backButton.focus({ preventScroll: true });
    if (!showAbout && learnButton) learnButton.focus({ preventScroll: true });
  }

  function setMetaImage(asset) {
    if (!asset || !asset.url) return;
    const url = new URL(asset.url, window.location.origin).href;
    const og = document.querySelector('meta[property="og:image"]');
    const twitter = document.querySelector('meta[name="twitter:image"]');
    if (og) og.content = url;
    if (twitter) twitter.content = url;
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
      setMetaImage(assets.get("hero-portrait"));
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
    const minimumDuration = 1050;
    const maximumWait = 1900;
    function tick(now) {
      const elapsed = now - start;
      let progress = Math.min(1, elapsed / minimumDuration);
      if (!assetsReady && elapsed < maximumWait) progress = Math.min(.84, progress);
      const value = Math.round(progress * 100);
      if (progressLabel) progressLabel.textContent = String(value);
      if (progressBar) progressBar.style.width = value + "%";
      if (progress < 1) window.requestAnimationFrame(tick);
      else window.setTimeout(finishLoader, 150);
    }
    window.requestAnimationFrame(tick);
  }

  if (year) year.textContent = String(new Date().getFullYear());
  updateClock();
  window.setInterval(updateClock, 1000);
  if (learnButton) learnButton.addEventListener("click", () => setView(true));
  if (backButton) backButton.addEventListener("click", () => setView(false));
  if (aboutHome) aboutHome.addEventListener("click", (event) => {
    event.preventDefault();
    setView(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && about && about.classList.contains("is-active")) setView(false);
  });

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
  runLoader();
  imagePromise.catch(() => {});
})();