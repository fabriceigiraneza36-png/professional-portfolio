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

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && about && about.classList.contains("is-active")) {
      setView(false, "right");
    }

    const target = event.target;
    const editing = target && target.closest &&
      target.closest("input, textarea, select, [contenteditable='true']");
    const noModifiers = !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
    if (!editing && noModifiers && event.key === ".") {
      event.preventDefault();
      openPrivateStudio();
    }
  });

  const mobileStudioGesture = window.matchMedia("(max-width: 780px), (pointer: coarse)").matches;
  if (mobileStudioGesture) {
    document.querySelectorAll(".brand-mark").forEach((mark) => {
      let taps = 0;
      let resetTimer = 0;
      mark.addEventListener("click", (event) => {
        event.preventDefault();
        taps += 1;
        window.clearTimeout(resetTimer);
        if (taps === 3) {
          taps = 0;
          openPrivateStudio();
          return;
        }
        resetTimer = window.setTimeout(() => { taps = 0; }, 1500);
      });
    });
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
  runLoader();
  Promise.allSettled([imagePromise, contentPromise]).then(() => {
    if (progressBar && !loader?.classList.contains("done")) progressBar.style.width = "100%";
  });
})();