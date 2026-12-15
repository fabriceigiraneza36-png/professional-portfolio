(() => {
  // ===== Loader =====
  const loader = document.getElementById("loader");
  const countEl = loader.querySelector(".loader-count");
  const bar = loader.querySelector(".loader-bar span");
  const app = document.getElementById("app");

  let progress = 0;
  const duration = 1800;
  const start = performance.now();

  function tick(now) {
    const elapsed = now - start;
    progress = Math.min(100, Math.round((elapsed / duration) * 100));
    countEl.textContent = progress;
    bar.style.width = progress + "%";

    if (progress < 100) {
      requestAnimationFrame(tick);
    } else {
      setTimeout(() => {
        loader.classList.add("done");
        app.classList.remove("hidden");
      }, 250);
    }
  }

  requestAnimationFrame(tick);

  // ===== Time & Greeting =====
  const timeEl = document.getElementById("current-time");
  const greetEl = document.getElementById("greeting");

  function updateTime() {
    const now = new Date();
    const h = now.getHours();
    const m = String(now.getMinutes()).padStart(2, "0");
    const s = String(now.getSeconds()).padStart(2, "0");
    const period = h >= 12 ? "PM" : "AM";
    const hour12 = h % 12 || 12;

    timeEl.textContent = `${hour12}:${m}:${s} ${period}`;

    let greeting = "Good Day";
    if (h < 12) greeting = "Good Morning";
    else if (h < 17) greeting = "Good Afternoon";
    else if (h < 21) greeting = "Good Evening";
    else greeting = "Good Night";

    greetEl.textContent = greeting + ",";
  }

  updateTime();
  setInterval(updateTime, 1000);

  // ===== Year =====
  document.getElementById("year").textContent = new Date().getFullYear();

  // ===== Active nav on scroll =====
  const sections = document.querySelectorAll(".section");
  const navLinks = document.querySelectorAll(".nav-link");

  const observer = "IntersectionObserver" in window ? new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const id = entry.target.id;
          navLinks.forEach((link) => {
            link.classList.toggle("active", link.getAttribute("href") === `#${id}`);
          });
        }
      });
    },
    { threshold: 0.4 }
  ) : null;

  if (observer) sections.forEach((s) => observer.observe(s));

  // ===== Mobile nav (simple) =====
  const toggle = document.querySelector(".nav-toggle");
  const links = document.querySelector(".nav-links");

  if (toggle && links) {
    toggle.addEventListener("click", () => {
      const open = links.style.display === "flex";
      links.style.display = open ? "none" : "flex";
      toggle.setAttribute("aria-expanded", String(!open));
      toggle.setAttribute("aria-label", open ? "Open navigation" : "Close navigation");
      if (!open) {
        links.style.position = "absolute";
        links.style.top = "100%";
        links.style.right = "1.5rem";
        links.style.flexDirection = "column";
        links.style.background = "rgba(10,10,10,0.95)";
        links.style.padding = "1.25rem";
        links.style.border = "1px solid rgba(255,255,255,0.08)";
        links.style.borderRadius = "8px";
        links.style.gap = "1rem";
      }
    });

    navLinks.forEach((link) => {
      link.addEventListener("click", () => {
        if (window.innerWidth <= 900) {
          links.style.display = "none";
          toggle.setAttribute("aria-expanded", "false");
          toggle.setAttribute("aria-label", "Open navigation");
        }
      });
    });
  }
})();
