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

  function updateClock() {
    if (!clock || !greeting) return;
    const now = new Date();
    const timeParts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Africa/Kigali",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      hour12: true
    }).format(now);
    const hour = Number(new Intl.DateTimeFormat("en-US", {
      timeZone: "Africa/Kigali",
      hour: "2-digit",
      hourCycle: "h23"
    }).format(now));

    clock.textContent = timeParts;
    let salutation = "Good day,";
    if (hour < 12) salutation = "Good morning,";
    else if (hour < 17) salutation = "Good afternoon,";
    else if (hour < 21) salutation = "Good evening,";
    else salutation = "Good night,";
    greeting.textContent = salutation;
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

  function finishLoader() {
    if (!loader) return;
    loader.classList.add("done");
    window.setTimeout(() => loader.remove(), 750);
  }

  function runLoader() {
    if (!loader || reduceMotion) {
      finishLoader();
      return;
    }
    const start = performance.now();
    const duration = 1050;
    function tick(now) {
      const ratio = Math.min(1, (now - start) / duration);
      const value = Math.round(ratio * 100);
      if (progressLabel) progressLabel.textContent = String(value);
      if (progressBar) progressBar.style.width = value + "%";
      if (ratio < 1) window.requestAnimationFrame(tick);
      else window.setTimeout(finishLoader, 180);
    }
    window.requestAnimationFrame(tick);
  }

  if (year) year.textContent = String(new Date().getFullYear());
  updateClock();
  window.setInterval(updateClock, 1000);
  runLoader();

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
    }, { once: true });
  });
})();