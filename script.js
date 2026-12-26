(() => {
"use strict";

const pageNames = ["hero", "about", "company", "certificates", "location", "contact"];
let activePage = "hero";
const pageHistory = ["hero"];
let toastTimer = 0;
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

function activatePage(name, push = true) {
  if (!pageNames.includes(name) || name === activePage) return;
  const current = $('.pg[data-page="' + activePage + '"]');
  const next = $('.pg[data-page="' + name + '"]');
  if (!next) return;
  if (push) pageHistory.push(name);
  if (current) {
    current.classList.add("leaving");
    current.setAttribute("aria-hidden", "true");
    window.setTimeout(() => current.classList.remove("on", "leaving"), 330);
  }
  next.classList.add("on");
  next.setAttribute("aria-hidden", "false");
  activePage = name;
  if (name === "contact") loadDailyPreview();
}
function goBack() {
  if (pageHistory.length > 1) pageHistory.pop();
  const previous = pageHistory[pageHistory.length - 1] || "hero";
  activatePage(previous, false);
}
document.addEventListener("click", event => {
  const back = event.target.closest("[data-back]");
  if (back) {
    event.preventDefault();
    goBack();
    return;
  }
  const route = event.target.closest("[data-go]");
  if (route) {
    event.preventDefault();
    activatePage(route.getAttribute("data-go"), true);
  }
  const placeholderLink = event.target.closest("[data-placeholder-link]");
  if (placeholderLink) event.preventDefault();
});

function updateClock() {
  const now = new Date();
  const clock = $("#lClk");
  const greeting = $("#gTx");
  if (clock) clock.textContent = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true
  }).format(now);
  if (greeting) {
    const hour = now.getHours();
    greeting.textContent = hour < 12 ? "Good Morning" : hour < 17 ? "Good Afternoon" : "Good Evening";
  }
}
updateClock();
window.setInterval(updateClock, 1000);

// A slower, character-by-character typewriter keeps each line legible on narrow screens.
const taglineSets = [
  ["Dreaming big. Building bigger.", "Turning visions into reality.", "Innovation is my language."],
  ["Where passion meets purpose.", "Crafting experiences that inspire.", "Let's create something extraordinary."],
  ["Building ideas into impact.", "Creating with purpose and clarity.", "Always learning. Always moving."]
];
let taglineIndex = 0;
let typewriterTimer = 0;
let typewriterGeneration = 0;
function typewriterSequence() {
  const nodes = [$("#twA"), $("#twB"), $("#twC")];
  if (!nodes.every(Boolean)) return;
  const generation = ++typewriterGeneration;
  window.clearTimeout(typewriterTimer);
  nodes.forEach((node, index) => {
    node.classList.remove("is-typing", "is-changing");
    node.textContent = "";
  });
  let line = 0;
  let char = 0;
  const words = taglineSets[taglineIndex];
  const typeNext = () => {
    if (generation !== typewriterGeneration) return;
    if (line >= nodes.length) {
      typewriterTimer = window.setTimeout(() => {
        taglineIndex = (taglineIndex + 1) % taglineSets.length;
        typewriterSequence();
      }, 4100);
      return;
    }
    const node = nodes[line];
    const value = words[line];
    node.classList.add("is-typing");
    node.textContent = value.slice(0, char + 1);
    char += 1;
    if (char >= value.length) {
      node.classList.remove("is-typing");
      line += 1;
      char = 0;
      typewriterTimer = window.setTimeout(typeNext, 240);
    } else {
      typewriterTimer = window.setTimeout(typeNext, 24 + (value[char] === " " ? 12 : 0));
    }
  };
  typeNext();
}
if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  // Keep the complete copy visible when motion is reduced.
} else {
  typewriterSequence();
}

// Same-origin content store. Text and image URLs are loaded from R2 via the portfolio Worker.
let cmsFields = {};
function textKey(element) { return "text." + element.dataset.cmsText; }
function imageKey(element) { return "image." + element.dataset.cmsImage; }
function applyCmsFields(fields) {
  cmsFields = Object.assign({}, fields || {});
  $$("[data-cms-text]").forEach(element => {
    const key = textKey(element);
    if (typeof cmsFields[key] === "string") element.textContent = cmsFields[key];
  });
  $$("[data-cms-image]").forEach(element => {
    const key = imageKey(element);
    if (typeof cmsFields[key] === "string" && cmsFields[key]) element.src = cmsFields[key];
  });
  syncContactActions();
}
function syncContactActions() {
  const phone = $('[data-cms-text="contact.phone"]');
  const email = $('[data-cms-text="contact.email"]');
  const phoneButton = $('[data-copy^="+"]');
  const emailButton = $('[data-copy*="@"]');
  if (phone && phoneButton) phoneButton.dataset.copy = phone.textContent.trim();
  if (email && emailButton) emailButton.dataset.copy = email.textContent.trim();
}
async function fetchCmsContent() {
  try {
    const response = await fetch("/api/portfolio/content", {
      credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" }
    });
    if (!response.ok) return;
    const data = await response.json();
    applyCmsFields(data.fields || {});
  } catch (error) {
    console.warn("Portfolio content could not be refreshed.", error);
  }
}
fetchCmsContent();

// Admin authentication is checked by the Worker. The password and session key are never shipped
// to this page; the Worker issues a short-lived HttpOnly, Secure, SameSite cookie.
const gear = $("#aGear");
const overlay = $("#adminOverlay");
const passwordInput = $("#adminPassword");
const loginView = $("#adminLoginView");
const editorView = $("#adminEditorView");
const editorFields = $("#adminEditorFields");
const adminError = $("#adminError");
const editorMessage = $("#adminEditorMessage");
function showToast(message) {
  const toast = $("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("show"), 2500);
}
function closeAdmin() {
  if (!overlay) return;
  overlay.classList.remove("vis");
  overlay.setAttribute("aria-hidden", "true");
  if (passwordInput) passwordInput.value = "";
  if (adminError) adminError.textContent = "";
  if (gear) gear.focus();
}
function showAdminLogin(message = "") {
  if (loginView) loginView.hidden = false;
  if (editorView) editorView.hidden = true;
  if (adminError) adminError.textContent = message;
  window.setTimeout(() => passwordInput && passwordInput.focus(), 90);
}
function showAdminEditor() {
  if (loginView) loginView.hidden = true;
  if (editorView) editorView.hidden = false;
  renderEditorFields();
}
async function getAdminSession() {
  const response = await fetch("/api/portfolio/admin/session", {
    credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" }
  });
  if (!response.ok) return false;
  const result = await response.json();
  return result.authenticated === true;
}
async function openAdmin() {
  overlay.classList.add("vis");
  overlay.setAttribute("aria-hidden", "false");
  showAdminLogin("");
  try {
    if (await getAdminSession()) {
      await fetchCmsContent();
      showAdminEditor();
    }
  } catch (error) {
    showAdminLogin("Admin service is unavailable. Please try again.");
  }
}
if (gear) gear.addEventListener("click", openAdmin);
$("#adminClose")?.addEventListener("click", closeAdmin);
overlay?.addEventListener("click", event => {
  if (event.target === overlay) closeAdmin();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && overlay?.classList.contains("vis")) closeAdmin();
  if (event.key === "Escape" && $("#dailySlideshow")?.classList.contains("vis")) closeSlideshow();
});

$("#adminForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  if (adminError) adminError.textContent = "";
  const button = $("#lgBtn");
  if (button) button.disabled = true;
  try {
    const response = await fetch("/api/portfolio/admin/login", {
      method: "POST", credentials: "same-origin", cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ password: passwordInput.value })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.authenticated !== true) {
      showAdminLogin(result.error || "The password was not accepted.");
      return;
    }
    passwordInput.value = "";
    await fetchCmsContent();
    showAdminEditor();
  } catch (error) {
    showAdminLogin("Could not reach the admin service. Check your connection.");
  } finally {
    if (button) button.disabled = false;
  }
});

function renderEditorFields() {
  if (!editorFields) return;
  editorFields.replaceChildren();
  const groups = [
    { label: "Text and page content", elements: $$("[data-cms-text]") },
    { label: "Portfolio photographs and artwork", elements: $$("[data-cms-image]") }
  ];
  groups.forEach(group => {
    if (!group.elements.length) return;
    const heading = document.createElement("h3");
    heading.className = "admin-editor-section";
    heading.textContent = group.label;
    editorFields.appendChild(heading);
    group.elements.forEach(element => {
      const isImage = element.hasAttribute("data-cms-image");
      const key = isImage ? imageKey(element) : textKey(element);
      if (!key || key.endsWith("undefined")) return;
      const label = document.createElement("label");
      label.className = "admin-field";
      const title = document.createElement("span");
      title.className = "admin-field-label";
      title.textContent = element.dataset.cmsLabel || key;
      label.appendChild(title);
      if (isImage) {
        const urlInput = document.createElement("input");
        urlInput.type = "url";
        urlInput.className = "admin-field-input";
        urlInput.autocomplete = "off";
        urlInput.placeholder = "https://… or /assets/…";
        urlInput.value = cmsFields[key] || element.getAttribute("src") || "";
        urlInput.addEventListener("input", () => { cmsFields[key] = urlInput.value.trim(); });
        label.appendChild(urlInput);
        const upload = document.createElement("input");
        upload.type = "file";
        upload.accept = "image/jpeg,image/png,image/webp";
        upload.className = "admin-file-input";
        upload.setAttribute("aria-label", "Upload " + title.textContent);
        upload.addEventListener("change", () => uploadImage(upload, urlInput, key));
        label.appendChild(upload);
        const hint = document.createElement("small");
        hint.className = "admin-field-hint";
        hint.textContent = "Upload a JPG, PNG or WebP image, or paste a secure image URL.";
        label.appendChild(hint);
      } else {
        const textarea = document.createElement("textarea");
        textarea.className = "admin-field-input admin-field-textarea";
        textarea.rows = Math.max(2, Math.min(5, Math.ceil((element.textContent.length || 60) / 48)));
        textarea.value = cmsFields[key] ?? element.textContent.trim();
        textarea.addEventListener("input", () => { cmsFields[key] = textarea.value; });
        label.appendChild(textarea);
      }
      editorFields.appendChild(label);
    });
  });
}
async function uploadImage(fileInput, urlInput, key) {
  const file = fileInput.files && fileInput.files[0];
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    showToast("Choose a JPG, PNG or WebP image.");
    fileInput.value = "";
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    showToast("Images must be 5 MB or smaller.");
    fileInput.value = "";
    return;
  }
  if (editorMessage) editorMessage.textContent = "Uploading " + file.name + "…";
  try {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("The image could not be read."));
      reader.readAsDataURL(file);
    });
    const response = await fetch("/api/portfolio/media/upload", {
      method: "POST", credentials: "same-origin", cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ name: file.name, contentType: file.type, data: dataUrl.split(",")[1] })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.url) throw new Error(result.error || "Upload failed.");
    cmsFields[key] = result.url;
    urlInput.value = result.url;
    const element = $$("[data-cms-image]").find(item => imageKey(item) === key);
    if (element) element.src = result.url;
    if (editorMessage) editorMessage.textContent = "Image uploaded. Save changes to publish it.";
  } catch (error) {
    if (editorMessage) editorMessage.textContent = error.message || "Image upload failed.";
  } finally {
    fileInput.value = "";
  }
}
$("#adminSave")?.addEventListener("click", async () => {
  const button = $("#adminSave");
  if (button) button.disabled = true;
  if (editorMessage) editorMessage.textContent = "Saving portfolio content…";
  try {
    const response = await fetch("/api/portfolio/content", {
      method: "POST", credentials: "same-origin", cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ fields: cmsFields })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Portfolio content could not be saved.");
    applyCmsFields(result.fields || cmsFields);
    if (editorMessage) editorMessage.textContent = "Changes saved successfully.";
    showToast("Portfolio updated.");
    renderEditorFields();
  } catch (error) {
    if (editorMessage) editorMessage.textContent = error.message || "Save failed.";
  } finally {
    if (button) button.disabled = false;
  }
});
$("#adminLogout")?.addEventListener("click", async () => {
  try {
    await fetch("/api/portfolio/admin/logout", {
      method: "POST", credentials: "same-origin", cache: "no-store"
    });
  } finally {
    closeAdmin();
  }
});

async function copyText(value) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value);
    } else {
      const textarea = document.createElement("textarea");
      textarea.value = value;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      textarea.remove();
    }
    showToast("Copied to clipboard.");
  } catch (error) {
    showToast("Copy failed. Please select the text.");
  }
}
document.addEventListener("click", event => {
  const trigger = event.target.closest("[data-copy]");
  if (trigger) copyText(trigger.getAttribute("data-copy"));
});

// Current daily capture appears on the Contact page. The same API feeds the logo-card slideshow.
let currentManifest = null;
function setDailyPlaceholder(visible) {
  const placeholder = $("#contact-daily-placeholder");
  if (placeholder) placeholder.hidden = !visible;
}
function applyDailyScreenshot(daily, screenshots = {}) {
  const image = $("#contact-daily-shot");
  const pageLabel = $("#contact-daily-page");
  const updatedLabel = $("#contact-daily-updated");
  if (!image) return;
  const fallback = screenshots["altuvera-home"];
  const fallbackUrl = fallback && (fallback.desktop?.url || fallback.desktopUrl || fallback.url);
  const url = daily?.url || fallbackUrl;
  if (!url) {
    setDailyPlaceholder(true);
    return;
  }
  if (image.dataset.liveUrl === url) return;
  const preload = new Image();
  preload.decoding = "async";
  preload.onload = () => {
    image.src = url;
    image.hidden = false;
    image.dataset.liveUrl = url;
    setDailyPlaceholder(false);
    if (pageLabel) pageLabel.textContent = daily?.pageLabel || daily?.pageKey || "Altuvera website";
    if (updatedLabel) {
      const date = new Date(daily?.updatedAt || daily?.day || Date.now());
      updatedLabel.textContent = Number.isNaN(date.getTime()) ? "Daily preview" :
        "Updated " + new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(date);
    }
  };
  preload.onerror = () => {
    if (!image.dataset.liveUrl) setDailyPlaceholder(true);
    console.warn("The daily Altuvera image is currently unavailable.");
  };
  preload.src = url;
}
async function readDailyManifest() {
  const response = await fetch("/api/workshots/manifest", {
    credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" }
  });
  if (!response.ok) throw new Error("The daily screenshot manifest is unavailable.");
  currentManifest = await response.json();
  return currentManifest;
}
async function loadDailyPreview() {
  try {
    let manifest = await readDailyManifest();
    applyDailyScreenshot(manifest.contactDaily, manifest.screenshots);
    const today = new Date().toISOString().slice(0, 10);
    if (manifest.contactDaily?.day === today && manifest.contactDaily.url) return;
    const response = await fetch("/api/workshots/contact-daily/refresh", {
      method: "POST", credentials: "same-origin", cache: "no-store",
      headers: { Accept: "application/json" }
    });
    if (!response.ok && response.status !== 202) return;
    for (let attempt = 0; attempt < 8; attempt++) {
      await new Promise(resolve => window.setTimeout(resolve, 2400));
      manifest = await readDailyManifest();
      applyDailyScreenshot(manifest.contactDaily, manifest.screenshots);
      if (manifest.contactDaily?.day === today && manifest.contactDaily.url) break;
      if (manifest.contactDailyStatus?.state === "failed") break;
    }
  } catch (error) {
    console.warn("Daily screenshot loading was skipped.", error);
  }
}

const dailySlideshow = $("#dailySlideshow");
const slideshowImage = $("#slideshowImage");
const slideshowMeta = $("#slideshowMeta");
const slideshowEmpty = $("#slideshowEmpty");
const slideCounter = $("#slideCounter");
let slideshowItems = [];
let slideIndex = 0;
let slideshowTimer = 0;
function collectSlideshowItems(manifest) {
  const items = [];
  if (manifest?.contactDaily?.url) {
    items.push({
      url: manifest.contactDaily.url,
      label: (manifest.contactDaily.pageLabel || manifest.contactDaily.pageKey || "Daily page") + " · Daily capture",
      updatedAt: manifest.contactDaily.updatedAt
    });
  }
  const labels = {
    "altuvera-home": "Home",
    "altuvera-about": "About Altuvera",
    "altuvera-explore": "Explore",
    "altuvera-destinations": "Destinations",
    "altuvera-contact": "Contact",
    "altuvera-team": "Team"
  };
  Object.entries(manifest?.screenshots || {}).forEach(([key, item]) => {
    const title = labels[key] || key.replace(/^altuvera-/, "").replace(/-/g, " ");
    const desktopUrl = item?.desktop?.url || item?.desktopUrl || item?.url;
    const mobileUrl = item?.mobile?.url || item?.mobileUrl;
    if (desktopUrl) items.push({ url: desktopUrl, label: title + " · Desktop", updatedAt: item.updatedAt });
    if (mobileUrl && mobileUrl !== desktopUrl) items.push({ url: mobileUrl, label: title + " · Mobile", updatedAt: item.updatedAt });
  });
  return items.filter((item, index, all) => item.url && all.findIndex(other => other.url === item.url) === index);
}
function renderSlide(nextIndex, animate = true) {
  if (!slideshowItems.length) {
    if (slideshowEmpty) {
      slideshowEmpty.hidden = false;
      slideshowEmpty.textContent = "No Altuvera screenshots are available yet. Please try again later.";
    }
    if (slideCounter) slideCounter.textContent = "0 / 0";
    return;
  }
  slideIndex = (nextIndex + slideshowItems.length) % slideshowItems.length;
  const item = slideshowItems[slideIndex];
  if (slideshowEmpty) slideshowEmpty.hidden = true;
  const preload = new Image();
  preload.onload = () => {
    if (animate) slideshowImage.classList.add("is-transitioning");
    window.setTimeout(() => {
      slideshowImage.src = item.url;
      slideshowImage.hidden = false;
      slideshowImage.alt = "Altuvera website screenshot: " + item.label;
      slideshowImage.classList.remove("is-transitioning");
    }, animate ? 180 : 0);
  };
  preload.onerror = () => {
    if (slideshowEmpty) {
      slideshowEmpty.hidden = false;
      slideshowEmpty.textContent = "This capture could not be loaded.";
    }
  };
  preload.src = item.url;
  const date = item.updatedAt ? new Date(item.updatedAt) : null;
  if (slideshowMeta) slideshowMeta.textContent = item.label +
    (date && !Number.isNaN(date.getTime()) ? " · " + new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date) : "");
  if (slideCounter) slideCounter.textContent = (slideIndex + 1) + " / " + slideshowItems.length;
}
function startSlideshowTimer() {
  window.clearInterval(slideshowTimer);
  slideshowTimer = window.setInterval(() => renderSlide(slideIndex + 1), 5600);
}
async function openSlideshow() {
  dailySlideshow.classList.add("vis");
  dailySlideshow.setAttribute("aria-hidden", "false");
  if (slideshowImage) slideshowImage.hidden = true;
  if (slideshowEmpty) {
    slideshowEmpty.hidden = false;
    slideshowEmpty.textContent = "Loading Altuvera captures…";
  }
  try {
    const manifest = await readDailyManifest();
    slideshowItems = collectSlideshowItems(manifest);
    if (!slideshowItems.length) await loadDailyPreview();
    if (!slideshowItems.length && currentManifest) slideshowItems = collectSlideshowItems(currentManifest);
    renderSlide(0, false);
    startSlideshowTimer();
  } catch (error) {
    slideshowItems = [];
    renderSlide(0, false);
  }
}
function closeSlideshow() {
  if (!dailySlideshow) return;
  dailySlideshow.classList.remove("vis");
  dailySlideshow.setAttribute("aria-hidden", "true");
  window.clearInterval(slideshowTimer);
}
$("#logoShowcase")?.addEventListener("click", openSlideshow);
$("#slideshowClose")?.addEventListener("click", closeSlideshow);
dailySlideshow?.addEventListener("click", event => {
  if (event.target === dailySlideshow) closeSlideshow();
});
$("#slidePrev")?.addEventListener("click", () => { renderSlide(slideIndex - 1); startSlideshowTimer(); });
$("#slideNext")?.addEventListener("click", () => { renderSlide(slideIndex + 1); startSlideshowTimer(); });
document.addEventListener("keydown", event => {
  if (!dailySlideshow?.classList.contains("vis")) return;
  if (event.key === "ArrowLeft") renderSlide(slideIndex - 1);
  if (event.key === "ArrowRight") renderSlide(slideIndex + 1);
});

const loader = $("#loader");
const loaderPhoto = $("#loader-image");
const loaderInitials = $(".loader-initials");
const loaderCount = $("#loader-count");
let photoReady = !loaderPhoto;
if (loaderPhoto) {
  loaderPhoto.addEventListener("load", () => { photoReady = true; });
  loaderPhoto.addEventListener("error", () => {
    loaderPhoto.hidden = true;
    if (loaderInitials) {
      loaderInitials.hidden = false;
      loaderInitials.style.display = "flex";
    }
    photoReady = true;
  });
  if (loaderPhoto.complete) photoReady = true;
}
const loaderStarted = performance.now();
let loaderFinished = false;
let lastCountdown = -1;
function updateLoaderCountdown() {
  const elapsed = performance.now() - loaderStarted;
  const value = Math.max(0, 5 - Math.floor(elapsed / 190));
  if (value !== lastCountdown && loaderCount) {
    loaderCount.textContent = String(value);
    lastCountdown = value;
  }
  if (elapsed < 1120) requestAnimationFrame(updateLoaderCountdown);
}
requestAnimationFrame(updateLoaderCountdown);
function finishLoader() {
  if (loaderFinished) return;
  loaderFinished = true;
  const minDuration = Math.max(0, 1080 - (performance.now() - loaderStarted));
  window.setTimeout(() => loader?.classList.add("done"), minDuration);
}
Promise.race([
  Promise.allSettled([
    document.fonts?.ready || Promise.resolve(),
    new Promise(resolve => {
      if (photoReady) return resolve();
      loaderPhoto?.addEventListener("load", resolve, { once: true });
      loaderPhoto?.addEventListener("error", resolve, { once: true });
    })
  ]),
  new Promise(resolve => window.setTimeout(resolve, 1800))
]).then(finishLoader);
window.addEventListener("load", () => window.setTimeout(finishLoader, 80));

})();