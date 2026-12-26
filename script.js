(() => {
"use strict";

const pageNames = ["hero", "about", "posts", "company", "certificates", "location", "contact"];
let activePage = "hero";
const pageHistory = ["hero"];
const pageExitTimers = new WeakMap();
let toastTimer = 0;
var adminPosts = [];
let pendingAdminPostImage = null;
let pendingAdminPostImageStorage = null;
let pendingAdminPostPreviewUrl = "";
let adminPostPreviewToken = 0;
let adminPostPreviewTimer = 0;
let adminPostImageTimeoutTimer = 0;
let adminPostPublishInFlight = false;
const $ = (selector, root = document) => root.querySelector(selector);
const selectorAll = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const PAGE_ENTRY_TARGETS = [
  ".backb", ".hero-copy", ".hero-art", ".portrait-panel", ".page-copy",
  ".posts-heading", ".posts-toolbar", ".posts-feed", ".company-art",
  ".cert-shell", ".map-frame", ".contact-shell"
].join(",");

function replayPageEntry(page) {
  selectorAll(PAGE_ENTRY_TARGETS, page).forEach((element, index) => {
    element.classList.remove("page-entry-item");
    element.style.setProperty("--page-entry-index", String(Math.min(index, 7)));
    void element.offsetWidth;
    element.classList.add("page-entry-item");
  });
}


/* Homepage portrait viewer and its deliberate two-second ripple transition. */
let portraitOpenTimer = 0;
let portraitOpenInProgress = false;
const portraitTrigger = $("#heroPortraitTrigger");
const portraitViewer = $("#portraitViewer");
const portraitViewerImage = $("#portraitViewerImage");
const portraitViewerClose = $("#portraitViewerClose");

function cancelPortraitOpening() {
  if (portraitOpenTimer) window.clearTimeout(portraitOpenTimer);
  portraitOpenTimer = 0;
  portraitOpenInProgress = false;
  portraitTrigger?.classList.remove("is-rippling");
  portraitTrigger?.removeAttribute("aria-busy");
}
function closePortraitViewer() {
  if (portraitViewer?.open) portraitViewer.close();
}
portraitTrigger?.addEventListener("click", () => {
  if (portraitOpenInProgress || portraitViewer?.open) return;
  const image = portraitTrigger.querySelector(".hero-portrait");
  if (!image) return;
  portraitOpenInProgress = true;
  portraitTrigger.classList.add("is-rippling");
  portraitTrigger.setAttribute("aria-busy", "true");
  portraitOpenTimer = window.setTimeout(() => {
    portraitOpenTimer = 0;
    portraitOpenInProgress = false;
    portraitTrigger.classList.remove("is-rippling");
    portraitTrigger.removeAttribute("aria-busy");
    if (!portraitViewer || !portraitViewerImage) return;
    portraitViewerImage.src = image.currentSrc || image.src;
    portraitViewerImage.alt = image.alt || "Fabrice IGIRANEZA";
    if (typeof portraitViewer.showModal === "function") {
      portraitViewer.showModal();
      portraitViewer.classList.add("is-visible");
    }
  }, 2000);
});
portraitViewerClose?.addEventListener("click", closePortraitViewer);
portraitViewer?.addEventListener("click", event => {
  if (event.target === portraitViewer) closePortraitViewer();
});
portraitViewer?.addEventListener("close", () => {
  portraitViewer.classList.remove("is-visible");
  if (portraitViewerImage) portraitViewerImage.removeAttribute("src");
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) cancelPortraitOpening();
});
const copyrightYear = $("#copyrightYear");
if (copyrightYear) copyrightYear.textContent = String(new Date().getFullYear());

// Stop accidental native navigation even if the publisher's async handler is unavailable.
// Use delegated handlers so the publisher remains connected even if editor content is
// re-rendered. Native URL validation is disabled on the form; this handler always
// reports a visible, specific result instead of silently blocking submission.
document.addEventListener("submit", event => {
  const form = event.target;
  if (!form || form.id !== "adminPostForm") return;
  event.preventDefault();
  void handleAdminPostSubmit(event);
}, true);
document.addEventListener("click", event => {
  const target = event.target;
  const button = target && typeof target.closest === "function"
    ? target.closest("#adminPostPublish")
    : null;
  if (!button) return;
  event.preventDefault();
  void handleAdminPostSubmit(event);
}, true);


// Interactive map helpers. Map and geocoding are loaded only when the relevant
// location UI is opened; no key or paid map account is required.
const LOCATION_MAP_STYLE = "https://tiles.openfreemap.org/styles/dark";
const LOCATION_MAP_MODULE = "https://cdn.jsdelivr.net/npm/maplibre-gl@6.23.1/dist/maplibre-gl.mjs";
let mapLibraryPromise = null;
let locationMapLibrary = null;
let adminLocationMap = null;
let adminLocationMarker = null;
let adminMapInitialization = null;
let publicLocationMap = null;
let publicLocationMarker = null;
let publicMapInitialization = null;
let selectedAdminLocation = null;
let adminReverseController = null;
let adminReverseTimer = 0;
let adminLocationSelectionVersion = 0;
const ADMIN_LOCATION_BLOCKED_ATTEMPTS_KEY = "portfolio-location-blocked-attempts-v1";
const adminReverseCache = new Map();

function loadLocationMapLibrary() {
  if (!mapLibraryPromise) {
    mapLibraryPromise = import(LOCATION_MAP_MODULE).catch(error => {
      mapLibraryPromise = null;
      throw error;
    });
  }
  return mapLibraryPromise;
}

function getSavedProfileLocation() {
  const latitude = Number.parseFloat(cmsFields["text.location.latitude"]);
  const longitude = Number.parseFloat(cmsFields["text.location.longitude"]);
  const valid = Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
    Number.isFinite(longitude) && longitude >= -180 && longitude <= 180;
  const name = String(cmsFields["text.location.name"] || cmsFields["text.location.address"] || "Kigali, Rwanda").trim();
  const address = String(cmsFields["text.location.address"] || name).trim();
  return {
    lat: valid ? latitude : -1.929771,
    lng: valid ? longitude : 30.127244,
    name: name || "Kigali, Rwanda",
    address: address || name || "Kigali, Rwanda"
  };
}

function createMapCreditControl() {
  return {
    onAdd() {
      const container = document.createElement("div");
      container.className = "maplibregl-ctrl maplibregl-ctrl-attrib map-credit-control";
      const tileCredit = document.createElement("a");
      tileCredit.href = "https://openmaptiles.org/";
      tileCredit.target = "_blank";
      tileCredit.rel = "noopener noreferrer";
      tileCredit.textContent = "© OpenMapTiles";
      const dataCredit = document.createElement("a");
      dataCredit.href = "https://www.openstreetmap.org/copyright";
      dataCredit.target = "_blank";
      dataCredit.rel = "noopener noreferrer";
      dataCredit.textContent = "© OpenStreetMap contributors";
      dataCredit.setAttribute("aria-label", "Map data attribution and licence");
      container.append(tileCredit, document.createTextNode(" "), dataCredit);
      this.container = container;
      return container;
    },
    onRemove() {
      if (this.container) this.container.remove();
      this.container = null;
    }
  };
}

function createLocationPopup(mapLibrary, location) {
  const content = document.createElement("div");
  content.className = "map-location-popup";
  const heading = document.createElement("strong");
  heading.textContent = location.name || "Profile location";
  const address = document.createElement("span");
  address.textContent = location.address || "";
  content.append(heading, address);
  return new mapLibrary.Popup({ offset: 22, closeButton: true, closeOnClick: false }).setDOMContent(content);
}

function showAdminLocationSelection(location) {
  selectedAdminLocation = location;
  const name = $("#adminLocationName");
  const address = $("#adminLocationAddress");
  const latitude = $("#adminLocationLat");
  const longitude = $("#adminLocationLng");
  const confirm = $("#adminLocationConfirm");
  if (name) name.textContent = location.name || "Selected location";
  if (address) address.textContent = location.address || "";
  if (latitude) latitude.textContent = Number(location.lat).toFixed(6);
  if (longitude) longitude.textContent = Number(location.lng).toFixed(6);
  if (confirm) confirm.disabled = Boolean(location.pending) ||
    !Number.isFinite(Number(location.lat)) || !Number.isFinite(Number(location.lng));
}

function setAdminLocationStatus(message) {
  const status = $("#adminLocationStatus");
  if (!status) return;
  const value = String(message || "").trim();
  status.textContent = value;
  status.hidden = !value;
}

async function reverseGeocodeAdminLocation(lat, lng, selectionVersion) {
  const cacheKey = lat.toFixed(5) + "," + lng.toFixed(5);
  const cached = adminReverseCache.get(cacheKey);
  if (cached) {
    if (selectionVersion === adminLocationSelectionVersion) {
      showAdminLocationSelection({ lat, lng, name: cached.name, address: cached.address });
      setAdminLocationStatus("Place details loaded. Confirm to publish this location.");
    }
    return;
  }

  const controller = new AbortController();
  adminReverseController = controller;
  try {
    const url = "https://photon.komoot.io/reverse/?lat=" +
      encodeURIComponent(lat) + "&lon=" + encodeURIComponent(lng);
    const response = await fetch(url, {
      method: "GET",
      mode: "cors",
      signal: controller.signal,
      headers: { Accept: "application/geo+json, application/json" }
    });
    if (!response.ok) throw new Error("Place lookup is temporarily unavailable.");
    const data = await response.json();
    const properties = data && data.features && data.features[0] && data.features[0].properties
      ? data.features[0].properties : {};
    const street = [properties.housenumber, properties.street].filter(Boolean).join(" ");
    const locality = properties.city || properties.town || properties.village ||
      properties.locality || properties.district || properties.county || "";
    const name = properties.name || street || locality || properties.state ||
      properties.country || "Selected location";
    const addressParts = [properties.name && properties.name !== street ? properties.name : "",
      street, locality, properties.state, properties.country].filter(Boolean);
    const uniqueParts = [...new Set(addressParts)];
    const address = uniqueParts.join(", ") || name;
    const place = { name, address };
    adminReverseCache.set(cacheKey, place);
    if (selectionVersion !== adminLocationSelectionVersion) return;
    showAdminLocationSelection({ lat, lng, name, address });
    setAdminLocationStatus("Place details loaded. Confirm to publish this location.");
  } catch (error) {
    if (error && error.name === "AbortError") return;
    if (selectionVersion !== adminLocationSelectionVersion) return;
    const coordinates = lat.toFixed(6) + ", " + lng.toFixed(6);
    showAdminLocationSelection({
      lat, lng,
      name: "Selected location",
      address: coordinates
    });
    setAdminLocationStatus("The place name could not be retrieved. The selected coordinates are ready to save.");
  }
}

function setAdminLocationPoint(lng, lat, options = {}) {
  const safeLng = Number(lng);
  const safeLat = Number(lat);
  if (!Number.isFinite(safeLng) || safeLng < -180 || safeLng > 180 ||
      !Number.isFinite(safeLat) || safeLat < -90 || safeLat > 90) return;

  const selectionVersion = ++adminLocationSelectionVersion;
  window.clearTimeout(adminReverseTimer);
  if (adminReverseController) adminReverseController.abort();
  if (adminLocationMarker) adminLocationMarker.setLngLat([safeLng, safeLat]);
  if (adminLocationMap && options.flyTo !== false) {
    adminLocationMap.flyTo({
      center: [safeLng, safeLat],
      zoom: Math.max(adminLocationMap.getZoom(), options.zoom || 16),
      duration: 850,
      essential: true
    });
  }
  showAdminLocationSelection({
    lat: safeLat,
    lng: safeLng,
    name: "Finding place details…",
    address: "Reading the selected location…",
    pending: true
  });
  setAdminLocationStatus("Finding the place name and address…");
  adminReverseTimer = window.setTimeout(() => {
    reverseGeocodeAdminLocation(safeLat, safeLng, selectionVersion);
  }, 360);
}

async function saveAdminProfileLocation() {
  const location = selectedAdminLocation;
  const button = $("#adminLocationConfirm");
  if (!location || location.pending || !button) return;
  button.disabled = true;
  setAdminLocationStatus("Saving your profile location…");
  const fields = Object.assign({}, cmsFields);
  fields["text.location.name"] = String(location.name || "Selected location").slice(0, 180);
  fields["text.location.address"] = String(location.address || location.name || "Selected location").slice(0, 500);
  fields["text.location.latitude"] = Number(location.lat).toFixed(6);
  fields["text.location.longitude"] = Number(location.lng).toFixed(6);
  try {
    const response = await fetch("/api/portfolio/content", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ fields, imageStorage: cmsImageStorage })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.saved) {
      throw new Error(result.error || "The location could not be saved.");
    }
    applyCmsFields(result.fields || fields, result.imageStorage || cmsImageStorage);
    showAdminLocationSelection({
      lat: Number(fields["text.location.latitude"]),
      lng: Number(fields["text.location.longitude"]),
      name: fields["text.location.name"],
      address: fields["text.location.address"]
    });
    setAdminLocationStatus("Location confirmed and published on your portfolio.");
    if (typeof renderEditorFields === "function") renderEditorFields();
    showToast("Profile location updated.");
  } catch (error) {
    setAdminLocationStatus(error.message || "The location could not be saved. Please try again.");
    button.disabled = false;
  }
}

function adminLocationPermissionHelp(error) {
  if (error && error.code === 1) {
    return "Location access is blocked. Allow location for this site in your browser settings, then try again.";
  }
  if (error && error.code === 2) {
    return "Device location is unavailable. Turn on Location services on your device, then try again.";
  }
  if (error && error.code === 3) {
    return "The location request timed out. Check that device Location services are on, then try again.";
  }
  return "Location could not be accessed. Allow location for this site and make sure device Location services are on.";
}
function readAdminLocationBlockedAttempts() {
  try {
    const value = Number.parseInt(localStorage.getItem(ADMIN_LOCATION_BLOCKED_ATTEMPTS_KEY) || "0", 10);
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch (error) {
    return 0;
  }
}
function recordAdminLocationBlock(error) {
  const attempts = readAdminLocationBlockedAttempts() + 1;
  try {
    localStorage.setItem(ADMIN_LOCATION_BLOCKED_ATTEMPTS_KEY, String(attempts));
  } catch (storageError) {}
  setAdminLocationStatus(attempts >= 3 ? adminLocationPermissionHelp(error) : "");
}
function clearAdminLocationBlocks() {
  try {
    localStorage.removeItem(ADMIN_LOCATION_BLOCKED_ATTEMPTS_KEY);
  } catch (error) {}
}
function requestAdminDeviceLocation(detectButton) {
  if (!navigator.geolocation) {
    recordAdminLocationBlock({ code: 0 });
    return;
  }
  const secureContext = window.isSecureContext ||
    window.location.protocol === "https:" ||
    window.location.hostname === "localhost" ||
    window.location.hostname.endsWith(".localhost");
  if (!secureContext) {
    recordAdminLocationBlock({ code: 0 });
    return;
  }

  detectButton.disabled = true;
  setAdminLocationStatus("");

  // Called immediately from the button's click handler so the browser can show its native permission prompt.
  try {
    navigator.geolocation.getCurrentPosition(position => {
      const lat = Number(position.coords.latitude);
      const lng = Number(position.coords.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        recordAdminLocationBlock({ code: 0 });
        detectButton.disabled = false;
        return;
      }
      clearAdminLocationBlocks();
      const accuracy = Number(position.coords.accuracy);
      setAdminLocationPoint(lng, lat, {
        zoom: Number.isFinite(accuracy) && accuracy > 700 ? 14 : 16
      });
      detectButton.disabled = false;
    }, error => {
      recordAdminLocationBlock(error);
      detectButton.disabled = false;
    }, {
      enableHighAccuracy: true,
      timeout: 20000,
      maximumAge: 0
    });
  } catch (error) {
    recordAdminLocationBlock(error);
    detectButton.disabled = false;
  }
}

function initAdminLocationControls() {
  const detectButton = $("#adminLocationDetect");
  const confirmButton = $("#adminLocationConfirm");
  if (detectButton && detectButton.dataset.bound !== "true") {
    detectButton.dataset.bound = "true";
    detectButton.addEventListener("click", () => requestAdminDeviceLocation(detectButton));
  }
  if (confirmButton && confirmButton.dataset.bound !== "true") {
    confirmButton.dataset.bound = "true";
    confirmButton.addEventListener("click", saveAdminProfileLocation);
  }
  setAdminLocationStatus("");
}
async function initAdminLocationMap() {
  const container = $("#adminLocationMap");
  if (!container) return;
  initAdminLocationControls();
  if (adminLocationMap) {
    adminLocationMap.resize();
    return;
  }
  if (adminMapInitialization) return adminMapInitialization;

  const initial = getSavedProfileLocation();
  if (!selectedAdminLocation) showAdminLocationSelection(initial);
  setAdminLocationStatus("");
  adminMapInitialization = (async () => {
    const mapLibrary = await loadLocationMapLibrary();
    if (!container.isConnected) return;
    adminLocationMap = new mapLibrary.Map({
      container,
      style: LOCATION_MAP_STYLE,
      center: [initial.lng, initial.lat],
      zoom: 13.5,
      attributionControl: false,
      cooperativeGestures: true,
      dragRotate: false,
      pitchWithRotate: false
    });
    adminLocationMap.addControl(new mapLibrary.NavigationControl({ showCompass: false }), "top-right");
    adminLocationMap.addControl(createMapCreditControl(), "bottom-right");
    adminLocationMarker = new mapLibrary.Marker({ color: "#d9b987", draggable: true })
      .setLngLat([initial.lng, initial.lat])
      .addTo(adminLocationMap);
    adminLocationMap.on("click", event => {
      setAdminLocationPoint(event.lngLat.lng, event.lngLat.lat, { flyTo: false });
    });
    adminLocationMarker.on("dragend", () => {
      const point = adminLocationMarker.getLngLat();
      setAdminLocationPoint(point.lng, point.lat, { flyTo: false });
    });
    adminLocationMap.on("load", () => {
      adminLocationMap.resize();
      setAdminLocationStatus("");
    });
    window.setTimeout(() => adminLocationMap && adminLocationMap.resize(), 250);
  })().catch(error => {
    adminLocationMap = null;
    setAdminLocationStatus("The map could not be loaded. Check your connection and reopen the editor.");
    console.warn("Admin location map failed to load.", error);
  }).finally(() => {
    adminMapInitialization = null;
  });
  return adminMapInitialization;
}

function updatePublicLocationMap() {
  const location = getSavedProfileLocation();
  const label = $("#publicLocationMapLabel");
  if (label) label.textContent = (location.address || location.name).toLocaleUpperCase();
  if (!publicLocationMap || !publicLocationMarker) return;
  publicLocationMarker.setLngLat([location.lng, location.lat]);
  publicLocationMarker.setPopup(createLocationPopup(locationMapLibrary, location));
  publicLocationMap.easeTo({ center: [location.lng, location.lat], duration: 550 });
}

async function renderPublicLocationMap() {
  const container = $("#publicLocationMap");
  if (!container || !container.offsetWidth) return;
  if (publicLocationMap) {
    updatePublicLocationMap();
    window.setTimeout(() => publicLocationMap && publicLocationMap.resize(), 250);
    return;
  }
  if (publicMapInitialization) return publicMapInitialization;

  publicMapInitialization = (async () => {
    const mapLibrary = await loadLocationMapLibrary();
    locationMapLibrary = mapLibrary;
    if (!container.isConnected || !container.offsetWidth) return;
    const location = getSavedProfileLocation();
    publicLocationMap = new mapLibrary.Map({
      container,
      style: LOCATION_MAP_STYLE,
      center: [location.lng, location.lat],
      zoom: 13,
      attributionControl: false,
      cooperativeGestures: true,
      dragRotate: false,
      pitchWithRotate: false
    });
    publicLocationMap.addControl(new mapLibrary.NavigationControl({ showCompass: false }), "top-right");
    publicLocationMap.addControl(createMapCreditControl(), "bottom-right");
    publicLocationMarker = new mapLibrary.Marker({ color: "#d9b987" })
      .setLngLat([location.lng, location.lat])
      .setPopup(createLocationPopup(mapLibrary, location))
      .addTo(publicLocationMap);
    publicLocationMap.on("load", () => publicLocationMap && publicLocationMap.resize());
    window.setTimeout(() => publicLocationMap && publicLocationMap.resize(), 250);
  })().catch(error => {
    publicLocationMap = null;
    publicLocationMarker = null;
    console.warn("Public profile location map failed to load.", error);
    const label = $("#publicLocationMapLabel");
    if (label) label.textContent = "LOCATION MAP UNAVAILABLE";
  }).finally(() => {
    publicMapInitialization = null;
  });
  return publicMapInitialization;
}



function activatePage(name, push = true) {
  if (!pageNames.includes(name) || name === activePage) return;
  if (name !== "hero" && portraitOpenInProgress) cancelPortraitOpening();
  if (activePage === "posts" && name !== "posts") stopPostsPolling();

  const current = $('.pg[data-page="' + activePage + '"]');
  const next = $('.pg[data-page="' + name + '"]');
  if (!next) return;
  if (push) pageHistory.push(name);

  if (current) {
    const pendingExit = pageExitTimers.get(current);
    if (pendingExit) window.clearTimeout(pendingExit);
    current.classList.add("leaving");
    current.setAttribute("aria-hidden", "true");
    const exitTimer = window.setTimeout(() => {
      if (activePage !== current.dataset.page) current.classList.remove("on", "leaving");
      pageExitTimers.delete(current);
    }, 340);
    pageExitTimers.set(current, exitTimer);
  }

  const pendingNextExit = pageExitTimers.get(next);
  if (pendingNextExit) window.clearTimeout(pendingNextExit);
  pageExitTimers.delete(next);
  next.classList.remove("on", "leaving");
  void next.offsetWidth;
  next.classList.add("on");
  next.setAttribute("aria-hidden", "false");
  activePage = name;
  replayPageEntry(next);

  if (name === "location") window.setTimeout(renderPublicLocationMap, 260);
  if (name === "contact") loadDailyPreview();
  if (name === "posts") startPostsPolling();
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

// Staggered per-letter reveal replaces the old character-by-character typing cursor.
const taglineSets = [
  ["Dreaming big. Building bigger.", "Turning visions into reality.", "Innovation is my language."],
  ["Where passion meets purpose.", "Crafting experiences that inspire.", "Let's create something extraordinary."],
  ["Building ideas into impact.", "Creating with purpose and clarity.", "Always learning. Always moving."]
];
let taglineIndex = 0;
let typewriterTimer = 0;
let typewriterGeneration = 0;
const typewriterReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function revealPhrase(node, phrase, lineIndex) {
  node.replaceChildren();
  node.setAttribute("aria-label", phrase);
  node.classList.remove("is-changing", "is-typing", "is-complete", "is-revealing");
  if (typewriterReducedMotion) {
    node.textContent = phrase;
    return;
  }
  const fragment = document.createDocumentFragment();
  const lines = taglineSets[taglineIndex] || [];
  const letterDelay = 24;
  const lineGap = 640;
  const previousLineDelay = lines
    .slice(0, lineIndex)
    .reduce((total, line) => total + Array.from(line).length * letterDelay + lineGap, 0);
  Array.from(phrase).forEach((character, index) => {
    if (character === " ") {
      fragment.appendChild(document.createTextNode(" "));
      return;
    }
    const letter = document.createElement("span");
    letter.className = "text-reveal-char";
    letter.textContent = character;
    letter.setAttribute("aria-hidden", "true");
    letter.style.animationDelay = (previousLineDelay + index * letterDelay) + "ms";
    fragment.appendChild(letter);
  });
  node.appendChild(fragment);
  node.classList.add("is-revealing");
}

function typewriterSequence() {
  const nodes = [$("#twA"), $("#twB"), $("#twC")];
  if (!nodes.every(Boolean)) return;
  window.clearTimeout(typewriterTimer);
  const generation = ++typewriterGeneration;
  if (typewriterReducedMotion) {
    nodes.forEach((node, index) => revealPhrase(node, taglineSets[0][index], index));
    return;
  }

  const revealCurrentSet = () => {
    if (generation !== typewriterGeneration) return;
    if (document.hidden) {
      typewriterTimer = window.setTimeout(revealCurrentSet, 500);
      return;
    }
    nodes.forEach(node => node.classList.add("is-changing"));
    typewriterTimer = window.setTimeout(() => {
      if (generation !== typewriterGeneration) return;
      const phrases = taglineSets[taglineIndex];
      nodes.forEach((node, index) => revealPhrase(node, phrases[index], index));
      typewriterTimer = window.setTimeout(() => {
        if (generation !== typewriterGeneration) return;
        nodes.forEach(node => node.classList.add("is-changing"));
        typewriterTimer = window.setTimeout(() => {
          if (generation !== typewriterGeneration) return;
          taglineIndex = (taglineIndex + 1) % taglineSets.length;
          revealCurrentSet();
        }, 220);
      }, 5200);
    }, 210);
  };
  revealCurrentSet();
}

function syncTypewriterCopy(fields) {
  const keys = ["hero.type1", "hero.type2", "hero.type3"];
  const next = keys.map((key, index) => {
    const value = fields && typeof fields[key] === "string" ? fields[key].trim() : "";
    return value || taglineSets[0][index];
  });
  const changed = next.some((phrase, index) => phrase !== taglineSets[0][index]);
  if (!changed) return;
  taglineSets[0] = next;
  if (taglineIndex === 0) typewriterSequence();
}
typewriterSequence();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !typewriterReducedMotion) typewriterSequence();
});

// Same-origin content store. Text and image URLs are loaded from R2 via the portfolio Worker.// Same-origin content store. Text and image URLs are loaded from R2 via the portfolio Worker.
let cmsFields = {};
let cmsImageStorage = {};
function textKey(element) { return "text." + element.dataset.cmsText; }
function imageKey(element) { return "image." + element.dataset.cmsImage; }
function applyCmsFields(fields, imageStorage) {
  cmsFields = Object.assign({}, fields || {});
  if (imageStorage && typeof imageStorage === "object" && !Array.isArray(imageStorage)) {
    cmsImageStorage = Object.assign({}, imageStorage);
  }
  selectorAll("[data-cms-text]").forEach(element => {
    const key = textKey(element);
    if (typeof cmsFields[key] === "string") element.textContent = cmsFields[key];
  });
  selectorAll("[data-cms-image]").forEach(element => {
    const key = imageKey(element);
    if (typeof cmsFields[key] === "string" && cmsFields[key]) element.src = cmsFields[key];
  });
  syncContactActions();
  syncTypewriterCopy(fields);
  if (activePage === "location") renderPublicLocationMap();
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
    applyCmsFields(data.fields || {}, data.imageStorage || {});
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

let cmsRevision = 0;
let cmsSavedRevision = 0;
let cmsSaveInFlight = false;
let cmsSaveQueued = false;
let cmsAutoSaveTimer = 0;
let cmsSaveMode = "manual";
const CMS_AUTOSAVE_DELAY = 850;
const CMS_SAVE_MODE_KEY = "portfolio-admin-save-mode-v1";

function readCmsSaveMode() {
  try { return localStorage.getItem(CMS_SAVE_MODE_KEY) === "auto" ? "auto" : "manual"; }
  catch (error) { return "manual"; }
}
cmsSaveMode = readCmsSaveMode();

function updateUploadMeter(id, percent) {
  const meter = $("#" + id);
  if (!meter) return;
  const value = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
  meter.hidden = false;
  meter.setAttribute("aria-valuenow", String(value));
  const fill = meter.querySelector(".admin-upload-progress-fill");
  if (fill) fill.style.width = value + "%";
}
function hideUploadMeter(id) {
  const meter = $("#" + id);
  if (!meter) return;
  meter.hidden = true;
  meter.setAttribute("aria-valuenow", "0");
  const fill = meter.querySelector(".admin-upload-progress-fill");
  if (fill) fill.style.width = "0%";
}
function updateAdminSaveModeUI() {
  const toggle = $("#adminAutoSaveMode");
  const status = $("#adminSaveModeStatus");
  const button = $("#adminSave");
  const caption = button && button.querySelector("span");
  if (toggle) toggle.checked = cmsSaveMode === "auto";
  if (status) {
    status.textContent = cmsSaveMode === "auto"
      ? (cmsRevision > cmsSavedRevision ? "Auto-save enabled · changes pending" : "Auto-save enabled")
      : (cmsRevision > cmsSavedRevision ? "Manual save · unsaved changes" : "Manual save mode");
  }
  if (caption) caption.textContent = cmsSaveMode === "auto" ? "SAVE NOW" : "SAVE CHANGES";
  if (button) button.setAttribute("aria-label", cmsSaveMode === "auto" ? "Save changes now" : "Save changes");
}
function scheduleCmsAutoSave() {
  window.clearTimeout(cmsAutoSaveTimer);
  if (cmsSaveMode !== "auto" || cmsRevision <= cmsSavedRevision) return;
  cmsAutoSaveTimer = window.setTimeout(() => {
    cmsAutoSaveTimer = 0;
    void saveCmsContent("auto");
  }, CMS_AUTOSAVE_DELAY);
}
function setCmsField(key, value) {
  if (!key || cmsFields[key] === value) return;
  cmsFields[key] = value;
  cmsRevision += 1;
  updateAdminSaveModeUI();
  if (cmsSaveMode === "auto") scheduleCmsAutoSave();
}
function setCmsSaveMode(mode) {
  cmsSaveMode = mode === "auto" ? "auto" : "manual";
  try { localStorage.setItem(CMS_SAVE_MODE_KEY, cmsSaveMode); } catch (error) {}
  if (cmsSaveMode === "auto") scheduleCmsAutoSave();
  else {
    window.clearTimeout(cmsAutoSaveTimer);
    cmsAutoSaveTimer = 0;
  }
  updateAdminSaveModeUI();
}
async function saveCmsContent(source = "manual") {
  if (cmsSaveInFlight) {
    cmsSaveQueued = true;
    return;
  }
  if (cmsRevision <= cmsSavedRevision) {
    updateAdminSaveModeUI();
    if (source === "manual") showToast("Everything is already saved.");
    return;
  }
  const saveRevision = cmsRevision;
  const snapshot = Object.assign({}, cmsFields);
  const button = $("#adminSave");
  cmsSaveInFlight = true;
  if (button) button.disabled = true;
  if (editorMessage) editorMessage.textContent = source === "auto" ? "Auto-saving changes…" : "Saving portfolio content…";
  try {
    const response = await fetch("/api/portfolio/content", {
      method: "POST", credentials: "same-origin", cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ fields: snapshot, imageStorage: Object.assign({}, cmsImageStorage) })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Portfolio content could not be saved.");
    cmsSavedRevision = Math.max(cmsSavedRevision, saveRevision);
    if (cmsRevision === saveRevision) {
      cmsFields = Object.assign({}, result.fields || snapshot);
      applyCmsFields(cmsFields, result.imageStorage || cmsImageStorage);
      if (editorMessage) editorMessage.textContent = source === "auto" ? "All changes auto-saved." : "Changes saved successfully.";
      if (source === "manual") showToast("Portfolio updated.");
    } else if (editorMessage) {
      editorMessage.textContent = "Earlier changes saved. Newer edits are still pending.";
    }
    updateAdminSaveModeUI();
  } catch (error) {
    if (editorMessage) editorMessage.textContent = (source === "auto" ? "Auto-save failed: " : "Save failed: ") + (error.message || "Please try again.");
    updateAdminSaveModeUI();
  } finally {
    cmsSaveInFlight = false;
    if (button) button.disabled = false;
    const queued = cmsSaveQueued;
    cmsSaveQueued = false;
    if (cmsSaveMode === "auto" && cmsRevision > cmsSavedRevision && (queued || source === "auto")) scheduleCmsAutoSave();
  }
}
$("#adminAutoSaveMode")?.addEventListener("change", event => setCmsSaveMode(event.target.checked ? "auto" : "manual"));
$("#adminSave")?.addEventListener("click", () => {
  window.clearTimeout(cmsAutoSaveTimer);
  cmsAutoSaveTimer = 0;
  void saveCmsContent("manual");
});
updateAdminSaveModeUI();

function parseUploadJson(xhr, fallback) {
  let data = {};
  try { data = xhr.responseText ? JSON.parse(xhr.responseText) : {}; }
  catch (error) { throw new Error(fallback + " The upload service returned an unreadable response."); }
  if (xhr.status < 200 || xhr.status >= 300) {
    throw new Error(data && typeof data.error === "string" && data.error.trim()
      ? data.error.trim() : fallback + " (HTTP " + xhr.status + ").");
  }
  if (data && typeof data.error === "string" && data.error.trim()) throw new Error(data.error.trim());
  return data;
}
function uploadWithProgress(url, body, onProgress, contentType) {
  return new Promise((resolve, reject) => {
    const uploadId = (window.crypto && typeof window.crypto.randomUUID === "function")
      ? window.crypto.randomUUID()
      : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2) + "-" + Math.random().toString(36).slice(2);
    let settled = false;
    const send = attempt => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url, true);
      xhr.withCredentials = true;
      xhr.timeout = 120000;
      xhr.setRequestHeader("Accept", "application/json");
      xhr.setRequestHeader("X-Portfolio-Upload-Id", uploadId);
      if (contentType) xhr.setRequestHeader("Content-Type", contentType);
      if (xhr.upload && typeof onProgress === "function") {
        xhr.upload.addEventListener("progress", event => {
          if (event.lengthComputable && event.total > 0) onProgress(Math.round(event.loaded / event.total * 100));
        });
      }
      const retry = () => {
        if (settled) return;
        if (attempt < 2) {
          window.setTimeout(() => send(attempt + 1), 350 * (attempt + 1));
          return true;
        }
        return false;
      };
      xhr.addEventListener("load", () => {
        if (settled) return;
        if ([500, 502, 503, 504].includes(xhr.status) && retry()) return;
        try {
          const result = parseUploadJson(xhr, "Image upload failed.");
          settled = true;
          if (typeof onProgress === "function") onProgress(100);
          resolve(result);
        } catch (error) {
          settled = true;
          reject(error);
        }
      });
      xhr.addEventListener("error", () => {
        if (retry()) return;
        settled = true;
        reject(new Error("Network error while uploading the image. Please retry."));
      });
      xhr.addEventListener("timeout", () => {
        if (retry()) return;
        settled = true;
        reject(new Error("Image upload timed out. Please retry."));
      });
      xhr.addEventListener("abort", () => {
        if (settled) return;
        settled = true;
        reject(new Error("Image upload was cancelled."));
      });
      try { xhr.send(body); } catch (error) {
        if (retry()) return;
        settled = true;
        reject(error);
      }
    };
    send(0);
  });
}
async function optimizePortfolioImage(file) {
  if (!file || typeof createImageBitmap !== "function") return file;
  let bitmap = null;
  try {
    try { bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch (error) { bitmap = await createImageBitmap(file); }
    const largest = Math.max(bitmap.width, bitmap.height);
    if (largest <= 1920 && file.size <= 420 * 1024) return file;
    const scale = Math.min(1, 1920 / largest);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", 0.82));
    if (!blob || blob.size >= file.size) return file;
    const name = (file.name || "portfolio-image").replace(/\.[^.]+$/, "") + ".webp";
    return new File([blob], name, { type: "image/webp", lastModified: Date.now() });
  } catch (error) {
    return file;
  } finally {
    if (bitmap && typeof bitmap.close === "function") bitmap.close();
  }
}
let lastPasswordTouch = 0;
let lastPasswordTouchToggle = 0;
function toggleAdminPasswordVisibility() {
  if (!passwordInput) return;
  const reveal = passwordInput.type === "password";
  passwordInput.type = reveal ? "text" : "password";
  passwordInput.setAttribute("aria-label", reveal ? "Password, visible" : "Password");
}
passwordInput?.addEventListener("pointerup", event => {
  if (event.pointerType !== "touch") return;
  const now = performance.now();
  if (now - lastPasswordTouch <= 360) {
    lastPasswordTouch = 0;
    lastPasswordTouchToggle = now;
    toggleAdminPasswordVisibility();
  } else {
    lastPasswordTouch = now;
  }
});
passwordInput?.addEventListener("dblclick", event => {
  event.preventDefault();
  if (performance.now() - lastPasswordTouchToggle < 500) return;
  toggleAdminPasswordVisibility();
});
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
  if (passwordInput) {
    passwordInput.value = "";
    passwordInput.type = "password";
    passwordInput.setAttribute("aria-label", "Password");
  }
  if (adminError) adminError.textContent = "";
  stopAdminLiveLocationPolling();
  if (gear) gear.focus();
}
function showAdminLogin(message = "") {
  if (overlay) overlay.classList.remove("editor-open");
  if (loginView) loginView.hidden = false;
  if (editorView) editorView.hidden = true;
  if (adminError) adminError.textContent = message;
  window.setTimeout(() => passwordInput && passwordInput.focus(), 90);
}
function showAdminEditor() {
  if (overlay) overlay.classList.add("editor-open");
  if (loginView) loginView.hidden = true;
  if (editorView) editorView.hidden = false;
  renderEditorFields();
  initAdminLocationMap();
  loadAdminPosts();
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
    const result = await response.json().catch(() => null);
    if (!result || typeof result !== "object") {
      showAdminLogin(`Admin service returned an invalid response (HTTP ${response.status}). Check the portfolio API connection.`);
      return;
    }
    if (!response.ok || result.authenticated !== true) {
      showAdminLogin(result.error || `Sign-in failed (HTTP ${response.status}).`);
      return;
    }
    passwordInput.value = "";
    passwordInput.type = "password";
    passwordInput.setAttribute("aria-label", "Password");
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
    { label: "Text and page content", elements: selectorAll("[data-cms-text]") },
    { label: "Portfolio photographs and artwork", elements: selectorAll("[data-cms-image]") }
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
        urlInput.addEventListener("input", () => {
          const nextValue = urlInput.value.trim();
          if (cmsFields[key] !== nextValue) cmsImageStorage[key] = nextValue ? { source: "url" } : null;
          setCmsField(key, nextValue);
        });
        label.appendChild(urlInput);
        const upload = document.createElement("input");
        upload.type = "file";
        upload.accept = "image/jpeg,image/png,image/webp";
        upload.className = "admin-file-input";
        upload.setAttribute("aria-label", "Upload " + title.textContent);
        upload.addEventListener("change", () => uploadImage(upload, urlInput, key));
        label.appendChild(upload);
        label.addEventListener("paste", event => {
          const file = extractClipboardImageFile(event);
          if (!file) return;
          event.preventDefault();
          void uploadImage(upload, urlInput, key, file);
        });
        const hint = document.createElement("small");
        hint.className = "admin-field-hint";
        hint.textContent = "Upload a JPG, PNG or WebP image, or paste a secure image URL.";
        label.appendChild(hint);
      } else {
        const textarea = document.createElement("textarea");
        textarea.className = "admin-field-input admin-field-textarea";
        textarea.rows = Math.max(2, Math.min(5, Math.ceil((element.textContent.length || 60) / 48)));
        textarea.value = cmsFields[key] ?? element.textContent.trim();
        textarea.addEventListener("input", () => setCmsField(key, textarea.value));
        label.appendChild(textarea);
      }
      editorFields.appendChild(label);
    });
  });
}
async function uploadImage(fileInput, urlInput, key, pastedFile = null) {
  const file = pastedFile || (fileInput.files && fileInput.files[0]);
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
  try {
    if (editorMessage) editorMessage.textContent = "Optimizing " + file.name + "…";
    const optimized = await optimizePortfolioImage(file);
    const form = new FormData();
    form.append("image", optimized, optimized.name || file.name || "portfolio-image");
    updateUploadMeter("adminEditorUploadProgress", 0);
    if (editorMessage) editorMessage.textContent = "Uploading " + file.name + " · 0%";
    const result = await uploadWithProgress("/api/portfolio/media/upload", form, percent => {
      updateUploadMeter("adminEditorUploadProgress", percent);
      if (editorMessage) editorMessage.textContent = "Uploading " + file.name + " · " + percent + "%";
    });
    if (!result.url) throw new Error("Upload did not return a saved image URL.");
    cmsImageStorage[key] = result.storage || { source: "upload", provider: result.provider || "altuvera" };
    setCmsField(key, result.url);
    urlInput.value = result.url;
    const element = selectorAll("[data-cms-image]").find(item => imageKey(item) === key);
    if (element) element.src = result.url;
    if (editorMessage) editorMessage.textContent = cmsSaveMode === "auto"
      ? "Image uploaded · 100% · Auto-saving this change…"
      : "Image uploaded · 100% · Save changes to publish it.";
  } catch (error) {
    if (editorMessage) editorMessage.textContent = error.message || "Image upload failed.";
  } finally {
    hideUploadMeter("adminEditorUploadProgress");
    fileInput.value = "";
  }
}
$("#adminLogout")?.addEventListener("click", async () => {
  try {
    await fetch("/api/portfolio/admin/logout", {
      method: "POST", credentials: "same-origin", cache: "no-store"
    });
  } finally {
    closeAdmin();
  }
});



// Public posts feed. Engagement is persisted by the portfolio Worker and refreshed while visible.
const postsFeed = $("#postsFeed");
const postsStatus = $("#postsStatus");
const postsEmpty = $("#postsEmpty");
const postsModeToggle = $("#postsModeToggle");
const postsCarouselControls = $("#postsCarouselControls");
const postsCarouselPosition = $("#postsCarouselPosition");
let portfolioPosts = [];
let postsPollTimer = 0;
let postsSlideTimer = 0;
let postsMode = "gallery";
let postsModeManuallySet = false;
let postsObserver = null;
let postsUserActiveUntil = 0;
let postsRenderIds = "";
let visitorIdentityCache = "";
const postNumberTimers = new WeakMap();
let postDetailModal = null;
let activePostDetailId = "";
let postDetailReturnFocus = null;
let postDetailImageTimer = 0;
const postCardImageTimers = new WeakMap();
let postImageWarmObserver = null;
const POST_IMAGE_TIMEOUT_MS = 12000;

function failPostCardImage(card, image) {
  if (!card || card.dataset.imageReady === "true" || card.dataset.imageFailed === "true") return;
  card.dataset.imageFailed = "true";
  const timer = postCardImageTimers.get(card);
  if (timer) window.clearTimeout(timer);
  postCardImageTimers.delete(card);
  const media = card.querySelector(".post-media");
  if (media) {
    media.classList.remove("is-loading", "is-loaded");
    media.classList.add("is-error");
    media.setAttribute("aria-label", "Photo unavailable. Open to retry.");
  }
  if (image) image.alt = "Photo unavailable";
}

function getVisitorIdentity() {
  if (visitorIdentityCache) return visitorIdentityCache;
  try {
    let value = localStorage.getItem("altuvera-portfolio-visitor");
    if (!value) {
      value = window.crypto && crypto.randomUUID ? crypto.randomUUID() :
        "v" + Date.now().toString(36) + Math.random().toString(36).slice(2);
      localStorage.setItem("altuvera-portfolio-visitor", value);
    }
    visitorIdentityCache = value;
  } catch (error) {
    visitorIdentityCache = "v" + Date.now().toString(36) + Math.random().toString(36).slice(2);
  }
  return visitorIdentityCache;
}
function shortPostCount(value) {
  const number = Math.max(0, Number(value) || 0);
  return new Intl.NumberFormat(undefined, {
    notation: number >= 10000 ? "compact" : "standard",
    maximumFractionDigits: 1
  }).format(number);
}
function postDate(value) {
  const date = new Date(value || Date.now());
  if (Number.isNaN(date.getTime())) return "Recently";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}
function makePostNode(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined && text !== null) element.textContent = String(text);
  return element;
}
function makePostAction(iconClass, label, action, count, liked) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "post-action" + (liked ? " is-liked" : "");
  button.dataset.postAction = action;
  button.setAttribute("aria-label", label);
  if (action === "like") button.setAttribute("aria-pressed", liked ? "true" : "false");
  const icon = document.createElement("i");
  icon.className = iconClass;
  button.appendChild(icon);
  const value = makePostNode("span", "post-action-count", "0");
  value.dataset.stat = action === "like" ? "likes" : action === "comment" ? "comments" : "views";
  value.dataset.count = "0";
  button.appendChild(value);
  const metricLabel = action === "like" ? "Likes" : action === "comment" ? "Comments" : "";
  if (metricLabel) button.appendChild(makePostNode("span", "post-stat-label", metricLabel));
  return button;
}
function markPostCardImageReady(card, image) {
  if (!card || !image || card.dataset.imageReady === "true" ||
      !image.naturalWidth || !image.naturalHeight) return;
  card.dataset.imageReady = "true";
  const timer = postCardImageTimers.get(card);
  if (timer) window.clearTimeout(timer);
  postCardImageTimers.delete(card);
  const media = card.querySelector(".post-media");
  if (media) {
    media.classList.remove("is-loading", "is-error");
    media.classList.add("is-loaded");
  }
  if (card.dataset.inView === "true") activatePostCard(card);
}

function makePostCard(post, index = 0) {
  const card = makePostNode("article", "post-card");
  card.dataset.postId = post.id;
  card.dataset.imageReady = "false";
  card.dataset.imageFailed = "false";
  card.dataset.inView = "false";

  const media = makePostNode("button", "post-media is-loading");
  media.type = "button";
  media.dataset.postOpen = "true";
  media.setAttribute("aria-label", "Open photo");
  const image = document.createElement("img");
  image.alt = "Photo shared by Fabrice IGIRANEZA";
  image.loading = index < 2 ? "eager" : "lazy";
  image.decoding = "async";
  image.fetchPriority = index === 0 ? "high" : index < 2 ? "auto" : "low";
  image.addEventListener("load", () => {
    // A successful load is enough to reveal the image; decoding must never block the UI.
    markPostCardImageReady(card, image);
    if (typeof image.decode === "function") image.decode().catch(() => {});
  }, { once: true });
  image.addEventListener("error", () => failPostCardImage(card, image), { once: true });

  media.appendChild(image);
  card.appendChild(media);
  const timeout = window.setTimeout(() => failPostCardImage(card, image), POST_IMAGE_TIMEOUT_MS);
  postCardImageTimers.set(card, timeout);
  image.src = String(post.image || "");

  if (!post.image) {
    failPostCardImage(card, image);
  } else if (image.complete) {
    if (image.naturalWidth > 0) markPostCardImageReady(card, image);
    else failPostCardImage(card, image);
  }
  return card;
}

function observePostImageWarmup() {
  if (!postsFeed || !("IntersectionObserver" in window)) return;
  if (!postImageWarmObserver) {
    postImageWarmObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const image = entry.target.querySelector("img");
        if (image && image.loading === "lazy") {
          image.loading = "eager";
          image.fetchPriority = "low";
        }
        postImageWarmObserver.unobserve(entry.target);
      });
    }, { rootMargin: "620px 0px" });
  }
  selectorAll(".post-card", postsFeed).forEach(card => postImageWarmObserver.observe(card));
}
function ensurePostDetailModal() {
  if (postDetailModal) return postDetailModal;

  const modal = makePostNode("div", "post-detail-modal");
  modal.id = "postDetailModal";
  modal.hidden = true;
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-label", "Photo details");

  const backdrop = makePostNode("button", "post-detail-backdrop");
  backdrop.type = "button";
  backdrop.dataset.postDetailClose = "true";
  backdrop.setAttribute("aria-label", "Close photo details");

  const panel = makePostNode("section", "post-detail-panel");
  const media = makePostNode("div", "post-detail-media");
  const image = document.createElement("img");
  image.className = "post-detail-image";
  image.alt = "Photo shared by Fabrice IGIRANEZA";
  image.decoding = "async";
  media.appendChild(image);

  const side = makePostNode("div", "post-detail-side");
  const top = makePostNode("div", "post-detail-top");
  const author = makePostNode("div", "post-detail-author");
  const avatar = document.createElement("img");
  avatar.src = "/assets/fabrice.jpg";
  avatar.alt = "";
  avatar.loading = "eager";
  const authorCopy = makePostNode("div", "post-detail-author-copy");
  authorCopy.append(
    makePostNode("strong", "", "Fabrice IGIRANEZA"),
    makePostNode("span", "", "PHOTO · FULL DETAILS")
  );
  author.append(avatar, authorCopy);
  const close = makePostNode("button", "post-detail-close");
  close.type = "button";
  close.dataset.postDetailClose = "true";
  close.setAttribute("aria-label", "Close photo details");
  close.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
  top.append(author, close);
  const dateLine = makePostNode("p", "post-detail-date", "Shared photo");
  dateLine.dataset.postDate = "true";

  const actions = makePostNode("div", "post-actions post-detail-actions");
  actions.append(
    makePostAction("fa-regular fa-heart", "Like photo", "like", 0, false),
    makePostAction("fa-regular fa-comment", "Comment on photo", "comment", 0, false)
  );
  const views = makePostNode("div", "post-view-count");
  const eye = makePostNode("i", "fa-regular fa-eye");
  eye.setAttribute("aria-hidden", "true");
  const viewCount = makePostNode("span", "", "0");
  viewCount.dataset.stat = "views";
  viewCount.dataset.count = "0";
  views.append(eye, viewCount, makePostNode("span", "post-stat-label", "Views"));
  actions.appendChild(views);

  const comments = makePostNode("div", "post-comments post-detail-comments");
  comments.dataset.commentList = "true";
  const form = document.createElement("form");
  form.className = "post-comment-form post-detail-comment-form";
  form.dataset.commentForm = "true";

  const name = document.createElement("input");
  name.type = "text";
  name.name = "name";
  name.maxLength = 32;
  name.autocomplete = "nickname";
  name.placeholder = "Your name (optional)";
  name.setAttribute("aria-label", "Your name");

  const input = document.createElement("input");
  input.type = "text";
  input.name = "comment";
  input.maxLength = 500;
  input.required = true;
  input.placeholder = "Write a comment…";
  input.setAttribute("aria-label", "Write a comment");

  const send = makePostNode("button", "post-comment-send");
  send.type = "submit";
  send.setAttribute("aria-label", "Send comment");
  send.innerHTML = '<i class="fa-solid fa-arrow-up" aria-hidden="true"></i>';
  form.append(name, input, send);

  side.append(top, dateLine, actions, comments, form);
  panel.append(media, side);
  modal.append(backdrop, panel);
  document.body.appendChild(modal);

  modal.addEventListener("click", event => {
    const closeTarget = event.target.closest("[data-post-detail-close]");
    if (closeTarget) {
      closePostDetail();
      return;
    }
    const action = event.target.closest("[data-post-action]");
    if (!action || !activePostDetailId) return;
    if (action.dataset.postAction === "like") togglePostLike(activePostDetailId, action);
    if (action.dataset.postAction === "comment") {
      const field = modal.querySelector('[name="comment"]');
      if (field) field.focus({ preventScroll: true });
    }
  });
  modal.addEventListener("submit", event => {
    const commentForm = event.target.closest("[data-comment-form]");
    if (!commentForm) return;
    event.preventDefault();
    submitPostComment(commentForm);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && postDetailModal && !postDetailModal.hidden) closePostDetail();
  });

  postDetailModal = modal;
  return modal;
}
function resetPostDetailCounters(modal) {
  modal.querySelectorAll("[data-stat]").forEach(element => {
    const timer = postNumberTimers.get(element);
    if (timer) window.clearTimeout(timer);
    element.classList.remove("is-rolling", "is-roll-up", "is-roll-down");
    element.dataset.count = "0";
    element.dataset.displayCount = "0";
    element.textContent = "0";
  });
}

function openPostDetail(post, trigger) {
  if (!post || !post.image) return;
  const currentPost = portfolioPosts.find(item => item.id === post.id) || post;
  const modal = ensurePostDetailModal();
  activePostDetailId = currentPost.id;
  modal.dataset.postId = currentPost.id;
  postDetailReturnFocus = trigger || document.activeElement;
  window.clearTimeout(postDetailImageTimer);
  const image = modal.querySelector(".post-detail-image");
  const media = modal.querySelector(".post-detail-media");
  image.onload = null;
  image.onerror = null;
  image.removeAttribute("src");
  image.alt = "Photo shared by Fabrice IGIRANEZA";
  image.loading = "eager";
  image.decoding = "async";
  image.fetchPriority = "high";
  media.classList.remove("is-loaded", "is-error");
  media.classList.add("is-loading");
  media.setAttribute("aria-busy", "true");
  modal._postSnapshot = { comments: -1 };
  resetPostDetailCounters(modal);
  const dateLine = modal.querySelector("[data-post-date]");
  const dateValue = currentPost.createdAt || currentPost.created_at || currentPost.publishedAt || currentPost.published_at;
  if (dateLine) dateLine.textContent = dateValue ? "Shared " + postDate(dateValue) : "A photo shared by Fabrice";
  modal.hidden = false;
  document.body.classList.add("post-detail-open");

  let settled = false;
  const markLoaded = () => {
    if (settled) return;
    if (!image.naturalWidth || !image.naturalHeight) {
      markFailed();
      return;
    }
    settled = true;
    window.clearTimeout(postDetailImageTimer);
    if (activePostDetailId !== currentPost.id || modal.hidden) return;
    media.classList.remove("is-loading", "is-error");
    media.classList.add("is-loaded");
    media.setAttribute("aria-busy", "false");
    if (typeof image.decode === "function") image.decode().catch(() => {});
    const latestPost = portfolioPosts.find(item => item.id === currentPost.id) || currentPost;
    updatePostCard(null, latestPost, true);
  };
  const markFailed = () => {
    if (settled || activePostDetailId !== currentPost.id || modal.hidden) return;
    settled = true;
    window.clearTimeout(postDetailImageTimer);
    media.classList.remove("is-loading", "is-loaded");
    media.classList.add("is-error");
    media.setAttribute("aria-busy", "false");
  };
  image.onload = markLoaded;
  image.onerror = markFailed;
  postDetailImageTimer = window.setTimeout(markFailed, POST_IMAGE_TIMEOUT_MS);
  image.src = currentPost.image;
  updatePostCard(null, currentPost, false);
  recordPostViewOnce(currentPost.id);
  if (image.complete) {
    if (image.naturalWidth > 0) markLoaded();
    else markFailed();
  }

  requestAnimationFrame(() => {
    const close = modal.querySelector(".post-detail-close");
    if (close) close.focus({ preventScroll: true });
  });
}
function closePostDetail() {
  if (!postDetailModal || postDetailModal.hidden) return;
  window.clearTimeout(postDetailImageTimer);
  postDetailModal.hidden = true;
  activePostDetailId = "";
  document.body.classList.remove("post-detail-open");
  if (postDetailReturnFocus && postDetailReturnFocus.isConnected) {
    postDetailReturnFocus.focus({ preventScroll: true });
  }
  postDetailReturnFocus = null;
}
function renderPostComments(container, comments) {
  container.replaceChildren();
  const allComments = Array.isArray(comments) ? comments : [];
  if (!allComments.length) {
    container.appendChild(makePostNode("p", "post-no-comments", "Be the first to comment."));
    return;
  }
  allComments.forEach(comment => {
    const item = makePostNode("p", "post-comment");
    item.appendChild(makePostNode("strong", "", comment.name || "Visitor"));
    item.appendChild(document.createTextNode(" " + (comment.text || "")));
    const timestamp = comment.createdAt || comment.created_at || comment.timestamp;
    if (timestamp) item.appendChild(makePostNode("time", "post-comment-date", postDate(timestamp)));
    container.appendChild(item);
  });
}
function animatePostNumber(element, target, animate) {
  const value = Math.max(0, Math.floor(Number(target) || 0));
  const runningTimer = postNumberTimers.get(element);
  if (runningTimer) window.clearTimeout(runningTimer);
  element.dataset.count = String(value);
  let displayed = Math.max(0, Math.floor(Number(element.dataset.displayCount ?? "0") || 0));

  if (!animate || displayed === value) {
    element.classList.remove("is-rolling", "is-roll-up", "is-roll-down");
    element.textContent = shortPostCount(value);
    element.dataset.displayCount = String(value);
    return;
  }

  const direction = value > displayed ? 1 : -1;
  const distance = Math.abs(value - displayed);
  const stepDelay = Math.max(36, Math.min(105, 1000 / Math.min(distance, 24)));
  const transitionMs = Math.max(28, Math.min(88, stepDelay - 4));

  const step = () => {
    if (!element.isConnected) return;
    if (displayed === value) {
      element.classList.remove("is-rolling", "is-roll-up", "is-roll-down");
      element.textContent = shortPostCount(value);
      element.dataset.displayCount = String(value);
      return;
    }

    const next = displayed + direction;
    const outgoing = document.createElement("span");
    outgoing.className = "post-count-step post-count-current";
    outgoing.textContent = shortPostCount(displayed);
    const incoming = document.createElement("span");
    incoming.className = "post-count-step post-count-next";
    incoming.textContent = shortPostCount(next);
    element.replaceChildren(outgoing, incoming);
    element.style.setProperty("--count-roll-duration", transitionMs + "ms");
    element.classList.remove("is-rolling", "is-roll-up", "is-roll-down");
    element.classList.add(direction > 0 ? "is-roll-up" : "is-roll-down");
    requestAnimationFrame(() => element.classList.add("is-rolling"));

    const transitionTimer = window.setTimeout(() => {
      displayed = next;
      element.dataset.displayCount = String(displayed);
      element.classList.remove("is-rolling", "is-roll-up", "is-roll-down");
      element.textContent = shortPostCount(displayed);
      const pause = Math.max(0, stepDelay - transitionMs);
      const nextTimer = window.setTimeout(step, pause);
      postNumberTimers.set(element, nextTimer);
    }, transitionMs);
    postNumberTimers.set(element, transitionTimer);
  };
  step();
}
function updatePostCard(card, post, animate) {
  if (!postDetailModal || postDetailModal.hidden || activePostDetailId !== post.id) return;
  const comments = Array.isArray(post.comments) ? post.comments : [];
  const values = { likes: post.likes, comments: comments.length, views: post.views };
  Object.keys(values).forEach(key => {
    const node = postDetailModal.querySelector('[data-stat="' + key + '"]');
    if (node) animatePostNumber(node, values[key], animate);
  });
  const like = postDetailModal.querySelector('[data-post-action="like"]');
  if (like) {
    like.classList.toggle("is-liked", Boolean(post.likedByMe));
    like.setAttribute("aria-pressed", post.likedByMe ? "true" : "false");
    const icon = like.querySelector("i");
    if (icon) {
      icon.classList.toggle("fa-solid", Boolean(post.likedByMe));
      icon.classList.toggle("fa-regular", !post.likedByMe);
    }
  }
  const commentList = postDetailModal.querySelector("[data-comment-list]");
  if (commentList && postDetailModal._postSnapshot?.comments !== comments.length) {
    renderPostComments(commentList, comments);
    postDetailModal._postSnapshot = { comments: comments.length };
  }
}
function recordPostViewOnce(postId) {
  const seenKey = "altuvera-post-viewed-" + postId;
  let alreadySeen = false;
  try { alreadySeen = sessionStorage.getItem(seenKey) === "1"; } catch (error) {}
  if (alreadySeen) return;
  try { sessionStorage.setItem(seenKey, "1"); } catch (error) {}
  recordPostView(postId);
}

function activatePostCard(card) {
  if (!card || card.dataset.imageReady !== "true" || card.dataset.inView !== "true") return;
  if (!card.dataset.statsAnimated) {
    card.dataset.statsAnimated = "true";
    const post = portfolioPosts.find(item => item.id === card.dataset.postId);
    if (post) updatePostCard(card, post, true);
  }
  if (card.dataset.viewRecorded === "true") return;
  card.dataset.viewRecorded = "true";
  recordPostViewOnce(card.dataset.postId);
}

function observePostCards() {
  if (postsObserver) postsObserver.disconnect();
  if (!postsFeed || !("IntersectionObserver" in window)) return;
  postsObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      const card = entry.target;
      const inView = entry.isIntersecting && entry.intersectionRatio >= 0.56;
      card.dataset.inView = inView ? "true" : "false";
      if (inView) {
        card.classList.add("is-active");
        activatePostCard(card);
      } else {
        card.classList.remove("is-active");
      }
    });
    updatePostsCarouselPosition();
  }, { threshold: [0.25, 0.56, 0.75] });
  selectorAll(".post-card", postsFeed).forEach(card => postsObserver.observe(card));
}
function currentPostsDefaultMode() {
  return window.matchMedia("(max-width: 720px)").matches ? "carousel" : "gallery";
}
function setPostsMode(mode, manual) {
  if (!postsFeed) return;
  postsMode = mode === "carousel" ? "carousel" : "gallery";
  if (manual) postsModeManuallySet = true;
  postsFeed.dataset.mode = postsMode;
  if (postsModeToggle) {
    postsModeToggle.innerHTML = postsMode === "gallery"
      ? '<i class="fa-solid fa-layer-group" aria-hidden="true"></i>'
      : '<i class="fa-solid fa-grip" aria-hidden="true"></i>';
    postsModeToggle.setAttribute("aria-label", postsMode === "gallery" ? "Switch to slideshow layout" : "Switch to gallery layout");
    postsModeToggle.title = postsMode === "gallery" ? "Switch layout" : "Switch layout";
  }
  if (postsCarouselControls) postsCarouselControls.hidden = postsMode !== "carousel" || window.matchMedia("(max-width: 720px)").matches;
  if (postsObserver) observePostCards();
  updatePostsCarouselPosition();
  restartPostsSlideTimer();
}
function updatePostsCarouselPosition() {
  if (!postsFeed || !postsCarouselPosition) return;
  const cards = selectorAll(".post-card", postsFeed);
  if (!cards.length) {
    postsCarouselPosition.textContent = "00 / 00";
    return;
  }
  let activeIndex = cards.findIndex(card => card.classList.contains("is-active"));
  if (activeIndex < 0) activeIndex = Math.max(0, cards.findIndex(card => card.getBoundingClientRect().left >= postsFeed.getBoundingClientRect().left - 12));
  postsCarouselPosition.textContent = String(activeIndex + 1).padStart(2, "0") + " / " + String(cards.length).padStart(2, "0");
}
function renderPosts() {
  if (!postsFeed) return;
  const ids = portfolioPosts.map(post => post.id).join("|");
  if (portfolioPosts.length > 0 && ids === postsRenderIds && selectorAll(".post-card", postsFeed).length === portfolioPosts.length) {
    portfolioPosts.forEach(post => {
      const card = postsFeed.querySelector('[data-post-id="' + CSS.escape(post.id) + '"]');
      if (card && card.dataset.statsAnimated === "true") updatePostCard(card, post, true);
    });
    return;
  }
  postsRenderIds = ids;
  postsFeed.replaceChildren();
  portfolioPosts.forEach((post, index) => postsFeed.appendChild(makePostCard(post, index)));
  if (postsStatus) postsStatus.textContent = portfolioPosts.length + (portfolioPosts.length === 1 ? " published moment" : " published moments");
  if (postsEmpty) postsEmpty.hidden = portfolioPosts.length !== 0;
  postsFeed.hidden = portfolioPosts.length === 0;
  observePostCards();
  observePostImageWarmup();
  setPostsMode(postsMode);
  updatePostsCarouselPosition();
}
async function readPostApiResponse(response, fallback) {
  let raw = "";
  try {
    raw = await response.text();
  } catch (error) {
    throw new Error(fallback + " The server response could not be read.");
  }

  let data = null;
  if (raw.trim()) {
    try {
      data = JSON.parse(raw);
    } catch (error) {
      const plain = raw.replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ").trim();
      if (!response.ok && plain) data = { error: plain.slice(0, 220) };
    }
  }

  if (!response.ok) {
    const detail = data && typeof data.error === "string" && data.error.trim()
      ? data.error.trim()
      : fallback + " (HTTP " + response.status + (response.statusText ? " " + response.statusText : "") + ").";
    throw new Error(detail);
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error(fallback + " The posts service returned an unreadable response (HTTP " + response.status + ").");
  }
  if (typeof data.error === "string" && data.error.trim()) {
    throw new Error(data.error.trim());
  }
  return data;
}

async function loadPosts(silent) {
  try {
    const response = await fetch("/api/portfolio/posts?viewerId=" + encodeURIComponent(getVisitorIdentity()), {
      credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" }
    });
    const data = await readPostApiResponse(response, "Posts could not be loaded.");
    if (!Array.isArray(data.posts)) {
      throw new Error("The posts service returned an invalid feed response. No saved posts were changed.");
    }
    portfolioPosts = data.posts;
    renderPosts();
  } catch (error) {
    const detail = error && error.message ? error.message : "Unknown posts error.";
    if (postsStatus && !silent) postsStatus.textContent = "Unable to load posts: " + detail;
    if (!silent && postsFeed && !postsFeed.querySelector(".post-card")) {
      postsFeed.replaceChildren(makePostNode("p", "posts-loading-error", "Unable to load posts. " + detail));
    }
  }
}

async function postAction(postId, action, payload) {
  const response = await fetch("/api/portfolio/posts/" + encodeURIComponent(postId) + "/" + action, {
    method: "POST", credentials: "same-origin", cache: "no-store",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(Object.assign({ visitorId: getVisitorIdentity() }, payload || {}))
  });
  const data = await readPostApiResponse(response, "This post action could not be completed.");
  if (!data.post) throw new Error("The posts service did not return the updated post.");
  const index = portfolioPosts.findIndex(post => post.id === postId);
  if (index >= 0) portfolioPosts[index] = data.post;
  updatePostCard(null, data.post, true);
  return data.post;
}
async function recordPostView(postId) {
  try { await postAction(postId, "view", {}); }
  catch (error) { console.warn("Post view could not be recorded.", error); }
}
async function togglePostLike(postId, button) {
  if (button) button.disabled = true;
  try { await postAction(postId, "like", {}); }
  catch (error) { showToast(error.message || "Like could not be saved."); }
  finally { if (button) button.disabled = false; }
}
async function submitPostComment(form) {
  const postId = postDetailModal && postDetailModal.dataset.postId;
  const field = form.querySelector('[name="comment"]');
  const nameField = form.querySelector('[name="name"]');
  const text = field && field.value.trim();
  if (!postId || !text) return;
  const button = form.querySelector("button[type=submit]");
  if (button) button.disabled = true;
  try {
    await postAction(postId, "comments", {
      name: nameField && nameField.value.trim() ? nameField.value.trim() : "Visitor",
      text
    });
    field.value = "";
    showToast("Comment posted.");
  } catch (error) {
    showToast(error.message || "Comment could not be posted.");
  } finally {
    if (button) button.disabled = false;
  }
}
if (postsFeed) {
  postsFeed.addEventListener("click", event => {
    if (postsFeed._suppressNextPostClick) {
      event.preventDefault();
      postsFeed._suppressNextPostClick = false;
      return;
    }
    const opener = event.target.closest("[data-post-open]");
    if (!opener) return;
    const card = opener.closest(".post-card");
    const post = card && portfolioPosts.find(item => item.id === card.dataset.postId);
    if (post) openPostDetail(post, opener);
  });
  postsFeed.addEventListener("scroll", () => {
    updatePostsCarouselPosition();
    postsUserActiveUntil = Date.now() + 4500;
    if (postsSlideTimer) restartPostsSlideTimer();
  }, { passive: true });
  postsFeed.addEventListener("pointerdown", event => {
    if (postsMode !== "carousel" || event.pointerType !== "mouse" || event.button !== 0 ||
        event.target.closest("input,textarea,a,[data-post-action]")) return;
    postsFeed._dragStart = { x: event.clientX, scroll: postsFeed.scrollLeft, pointerId: event.pointerId };
    postsFeed.classList.add("is-dragging");
    postsFeed.setPointerCapture(event.pointerId);
  });
  postsFeed.addEventListener("pointermove", event => {
    if (!postsFeed._dragStart) return;
    postsFeed.scrollLeft = postsFeed._dragStart.scroll - (event.clientX - postsFeed._dragStart.x);
  });
  const endPostDrag = () => {
    const drag = postsFeed._dragStart;
    if (drag && Math.abs(postsFeed.scrollLeft - drag.scroll) > 8) {
      postsFeed._suppressNextPostClick = true;
      window.setTimeout(() => { postsFeed._suppressNextPostClick = false; }, 180);
    }
    postsFeed._dragStart = null;
    postsFeed.classList.remove("is-dragging");
  };
  postsFeed.addEventListener("pointerup", endPostDrag);
  postsFeed.addEventListener("pointercancel", endPostDrag);
  postsFeed.addEventListener("keydown", event => {
    if (postsMode !== "carousel") return;
    if (event.key === "ArrowRight") { event.preventDefault(); movePostsCarousel(1); }
    if (event.key === "ArrowLeft") { event.preventDefault(); movePostsCarousel(-1); }
  });
}

function movePostsCarousel(direction) {
  if (!postsFeed) return;
  const cards = selectorAll(".post-card", postsFeed);
  if (!cards.length) return;
  let current = cards.findIndex(card => card.classList.contains("is-active"));
  if (current < 0) current = 0;
  const next = cards[Math.max(0, Math.min(cards.length - 1, current + direction))];
  if (next) next.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
}
function restartPostsSlideTimer() {
  window.clearInterval(postsSlideTimer);
  if (activePage !== "posts" || postsMode !== "carousel" || document.hidden) return;
  postsSlideTimer = window.setInterval(() => {
    if (Date.now() < postsUserActiveUntil || activePage !== "posts" || postsMode !== "carousel") return;
    const cards = selectorAll(".post-card", postsFeed);
    if (cards.length < 2) return;
    const active = cards.findIndex(card => card.classList.contains("is-active"));
    movePostsCarousel(active >= cards.length - 1 ? -Math.max(1, cards.length - 1) : 1);
  }, 6200);
}
function startPostsPolling() {
  window.clearInterval(postsPollTimer);
  loadPosts(false);
  postsPollTimer = window.setInterval(() => {
    if (activePage === "posts" && !document.hidden) loadPosts(true);
  }, 6500);
  restartPostsSlideTimer();
}
function stopPostsPolling() {
  window.clearInterval(postsPollTimer);
  window.clearInterval(postsSlideTimer);
}
if (postsModeToggle) postsModeToggle.addEventListener("click", () => {
  setPostsMode(postsMode === "gallery" ? "carousel" : "gallery", true);
});
$("#postsPrev")?.addEventListener("click", () => movePostsCarousel(-1));
$("#postsNext")?.addEventListener("click", () => movePostsCarousel(1));
setPostsMode(currentPostsDefaultMode());
window.addEventListener("resize", () => {
  if (!postsModeManuallySet) setPostsMode(currentPostsDefaultMode());
  else if (postsCarouselControls) postsCarouselControls.hidden = postsMode !== "carousel" || window.matchMedia("(max-width: 720px)").matches;
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    window.clearInterval(postsSlideTimer);
  } else if (activePage === "posts") {
    loadPosts(true);
    restartPostsSlideTimer();
  }
});

// Admin post publisher. Uploaded images are stored in the portfolio's R2 media store.
function setAdminPostPublishButton(loading, label) {
  const button = $("#adminPostPublish");
  if (!button) return;
  const busy = Boolean(loading);
  button.disabled = busy;
  button.classList.toggle("is-loading", busy);
  button.setAttribute("aria-busy", busy ? "true" : "false");
  const icon = button.querySelector("i");
  const caption = button.querySelector("span");
  if (icon) icon.className = busy ? "fa-solid fa-spinner fa-spin" : "fa-solid fa-cloud-arrow-up";
  if (caption) caption.textContent = label || "PUBLISH PHOTO";
}

async function loadAdminPosts() {
  const list = $("#adminPostList");
  if (!list) return;
  try {
    const response = await fetch("/api/portfolio/posts", {
      credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" }
    });
    const data = await readPostApiResponse(response, "Published posts could not be loaded.");
    if (!Array.isArray(data.posts)) throw new Error("The posts service returned an invalid feed response.");
    adminPosts = data.posts;
    renderAdminPosts();
  } catch (error) {
    list.replaceChildren(makePostNode("p", "admin-post-list-empty", error.message || "Posts could not be loaded."));
  }
}
function renderAdminPosts() {
  const list = $("#adminPostList");
  const count = $("#adminPostCount");
  if (!list) return;
  if (count) count.textContent = adminPosts.length + (adminPosts.length === 1 ? " image" : " images");
  list.replaceChildren();
  if (!adminPosts.length) {
    list.appendChild(makePostNode("p", "admin-post-list-empty", "No photos published yet."));
    return;
  }
  adminPosts.forEach(post => {
    if (!post.image) return;
    const row = makePostNode("article", "admin-post-row");
    const image = document.createElement("img");
    image.src = post.image;
    image.alt = "";
    image.loading = "lazy";
    const actions = makePostNode("div", "admin-post-row-actions");
    const edit = makePostNode("button", "");
    edit.type = "button";
    edit.dataset.adminPostEdit = post.id;
    edit.setAttribute("aria-label", "Replace photo");
    edit.title = "Replace photo";
    edit.innerHTML = '<i class="fa-solid fa-pen" aria-hidden="true"></i>';
    const remove = makePostNode("button", "is-danger");
    remove.type = "button";
    remove.dataset.adminPostDelete = post.id;
    remove.setAttribute("aria-label", "Delete photo");
    remove.title = "Delete photo";
    remove.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i>';
    actions.append(edit, remove);
    row.append(image, actions);
    list.appendChild(row);
  });
}

function setAdminPostPreview(source, isObjectUrl = false) {
  const wrapper = $("#adminPostPreview");
  const image = $("#adminPostPreviewImage");
  if (pendingAdminPostPreviewUrl && pendingAdminPostPreviewUrl !== source) {
    URL.revokeObjectURL(pendingAdminPostPreviewUrl);
  }
  pendingAdminPostPreviewUrl = isObjectUrl ? source : "";
  const token = ++adminPostPreviewToken;
  window.clearTimeout(adminPostImageTimeoutTimer);
  if (!wrapper || !image) return;

  wrapper.classList.remove("is-loading", "is-ready", "is-invalid");
  image.decoding = "async";
  image.loading = "eager";
  image.fetchPriority = "high";
  if (!source) {
    image.onload = null;
    image.onerror = null;
    image.removeAttribute("src");
    wrapper.hidden = true;
    return;
  }

  wrapper.hidden = false;
  wrapper.classList.add("is-loading");
  image.onload = () => {
    if (token !== adminPostPreviewToken) return;
    window.clearTimeout(adminPostImageTimeoutTimer);
    wrapper.classList.remove("is-loading", "is-invalid");
    wrapper.classList.add("is-ready");
    if (typeof image.decode === "function") image.decode().catch(() => {});
  };
  image.onerror = () => {
    if (token !== adminPostPreviewToken) return;
    window.clearTimeout(adminPostImageTimeoutTimer);
    wrapper.classList.remove("is-loading", "is-ready");
    wrapper.classList.add("is-invalid");
    const message = $("#adminPostFormMessage");
    if (message && !$("#adminPostPublish")?.disabled) {
      message.textContent = "The preview could not load. Check the image URL or choose another photo.";
      message.classList.remove("is-success");
      message.classList.add("is-error");
    }
  };
  adminPostImageTimeoutTimer = window.setTimeout(() => {
    if (token !== adminPostPreviewToken || image.complete) return;
    wrapper.classList.remove("is-loading", "is-ready");
    wrapper.classList.add("is-invalid");
    const message = $("#adminPostFormMessage");
    if (message && !$("#adminPostPublish")?.disabled) {
      message.textContent = "Image preview timed out. Check the URL or choose another photo.";
      message.classList.remove("is-success");
      message.classList.add("is-error");
    }
  }, POST_IMAGE_TIMEOUT_MS);
  image.src = source;
  if (image.complete) {
    if (image.naturalWidth > 0) image.onload();
    else image.onerror();
  }
}
async function confirmAdminPostPreview(source) {
  const wrapper = $("#adminPostPreview");
  const image = $("#adminPostPreviewImage");
  if (!source || !wrapper || !image) {
    throw new Error("Choose an image and wait for its preview before publishing.");
  }

  if (image.getAttribute("src") !== source || wrapper.hidden) {
    setAdminPostPreview(source);
  }

  try {
    if (!image.complete) {
      await new Promise((resolve, reject) => {
        const timer = window.setTimeout(() => {
          cleanup();
          reject(new Error("The image preview timed out. Check the URL or choose another photo."));
        }, 15000);
        const cleanup = () => {
          window.clearTimeout(timer);
          image.removeEventListener("load", onLoad);
          image.removeEventListener("error", onError);
        };
        const onLoad = () => { cleanup(); resolve(); };
        const onError = () => { cleanup(); reject(new Error("The image URL did not return a displayable photo. Use a direct HTTPS image link or upload a file.")); };
        image.addEventListener("load", onLoad, { once: true });
        image.addEventListener("error", onError, { once: true });
        if (image.complete) {
          cleanup();
          if (image.naturalWidth > 0) resolve();
          else reject(new Error("The image URL did not return a displayable photo. Use a direct HTTPS image link or upload a file."));
        }
      });
    }
  } catch (error) {
    throw new Error(error && error.message && error.message.includes("timed out")
      ? error.message
      : "The image preview could not be loaded. Check the URL or choose another photo.");
  }

  if (!image.naturalWidth || !image.naturalHeight) {
    wrapper.classList.remove("is-loading", "is-ready");
    wrapper.classList.add("is-invalid");
    throw new Error("The selected URL is not a displayable image. Use a direct HTTPS image link or upload a photo.");
  }
  wrapper.classList.remove("is-loading", "is-invalid");
  wrapper.classList.add("is-ready");
}

function resetAdminPostForm(messageText = "") {
  const form = $("#adminPostForm");
  if (form) form.reset();
  if ($("#adminPostId")) $("#adminPostId").value = "";
  pendingAdminPostImage = null;
  pendingAdminPostImageStorage = null;
  window.clearTimeout(adminPostPreviewTimer);
  setAdminPostPreview("");
  if ($("#adminPostFormMessage")) {
    const message = $("#adminPostFormMessage");
    message.textContent = messageText;
    message.classList.remove("is-error", "is-success");
    if (messageText) message.classList.add("is-success");
  }
  setAdminPostPublishButton(false, "PUBLISH PHOTO");
}
function editAdminPost(postId) {
  const post = adminPosts.find(item => item.id === postId);
  if (!post) return;
  $("#adminPostId").value = post.id;
  $("#adminPostImage").value = post.image || "";
  pendingAdminPostImage = null;
  pendingAdminPostImageStorage = post.imageStorage || (post.image ? { source: "url" } : null);
  setAdminPostPreview(post.image || "");
  setAdminPostPublishButton(false, "SAVE PHOTO");
  $("#adminPostFormMessage").textContent = "Preview the replacement image, then save.";
  $("#adminPostFormMessage").classList.remove("is-error", "is-success");
  $("#adminPostForm").scrollIntoView({ behavior: "smooth", block: "nearest" });
}
async function uploadPostPhoto(file, onProgress) {
  const optimized = await optimizePortfolioImage(file);
  const form = new FormData();
  form.append("image", optimized, optimized.name || "portfolio-photo");
  const data = await uploadWithProgress("/api/portfolio/media/upload", form, onProgress);
  if (!data.url) throw new Error("The upload service did not return a saved image URL.");
  return {
    url: String(data.url),
    storage: data.storage || { source: "upload", provider: data.provider || "altuvera" }
  };
}

$("#adminPostImage")?.addEventListener("input", event => {
  const value = event.target.value.trim();
  pendingAdminPostImageStorage = value ? { source: "url" } : null;
  const message = $("#adminPostFormMessage");
  if (message) {
    message.textContent = "";
    message.classList.remove("is-error", "is-success");
  }
  if (value && pendingAdminPostImage) {
    pendingAdminPostImage = null;
    if ($("#adminPostImageFile")) $("#adminPostImageFile").value = "";
  }
  window.clearTimeout(adminPostPreviewTimer);
  if (!value) {
    if (!pendingAdminPostImage) setAdminPostPreview("");
    return;
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") {
      setAdminPostPreview("");
      return;
    }
    adminPostPreviewTimer = window.setTimeout(() => {
      if ($("#adminPostImage")?.value.trim() === value && !pendingAdminPostImage) {
        setAdminPostPreview(value);
      }
    }, 140);
  } catch (error) {
    setAdminPostPreview("");
  }
});

function extractClipboardImageFile(event) {
  const clipboard = event && event.clipboardData;
  if (!clipboard) return null;
  let file = null;
  const items = Array.from(clipboard.items || []);
  for (const item of items) {
    if (item && item.kind === "file" && /^image\/(jpeg|png|webp)$/i.test(item.type || "")) {
      file = item.getAsFile();
      if (file) break;
    }
  }
  if (!file) {
    const files = Array.from(clipboard.files || []);
    file = files.find(item => /^image\/(jpeg|png|webp)$/i.test(item.type || "")) || null;
  }
  if (!file) return null;
  if (file.name) return file;
  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  try { return new File([file], "clipboard-image." + extension, { type: file.type, lastModified: Date.now() }); }
  catch (error) { return file; }
}
function setPendingAdminPostImage(file, input) {
  const message = $("#adminPostFormMessage");
  if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
    pendingAdminPostImage = null;
    pendingAdminPostImageStorage = null;
    setAdminPostPreview("");
    if (message) {
      message.textContent = "Choose a JPG, PNG or WebP image under 5 MB.";
      message.classList.remove("is-success");
      message.classList.add("is-error");
    }
    if (input) input.value = "";
    return false;
  }
  pendingAdminPostImage = file;
  pendingAdminPostImageStorage = null;
  if ($("#adminPostImage")) $("#adminPostImage").value = "";
  window.clearTimeout(adminPostPreviewTimer);
  setAdminPostPreview(URL.createObjectURL(file), true);
  if (message) {
    message.textContent = "Preview ready. The image will upload when you publish.";
    message.classList.remove("is-error", "is-success");
  }
  return true;
}
$("#adminPostImageFile")?.addEventListener("change", event => {
  const file = event.target.files && event.target.files[0];
  if (file) setPendingAdminPostImage(file, event.target);
});
$("#adminPostForm")?.addEventListener("paste", event => {
  const file = extractClipboardImageFile(event);
  if (!file) return;
  event.preventDefault();
  setPendingAdminPostImage(file, $("#adminPostImageFile"));
});
$("#adminPostReset")?.addEventListener("click", () => resetAdminPostForm());

async function handleAdminPostSubmit(event) {
  event.preventDefault();
  const button = $("#adminPostPublish");
  const message = $("#adminPostFormMessage");
  if (!button || button.disabled || adminPostPublishInFlight) return;
  adminPostPublishInFlight = true;

  const postId = $("#adminPostId").value.trim();
  const defaultLabel = postId ? "SAVE PHOTO" : "PUBLISH PHOTO";
  if (message) {
    message.textContent = "";
    message.classList.remove("is-error", "is-success");
  }

  try {
    let image = $("#adminPostImage").value.trim();
    let imageStorage = pendingAdminPostImageStorage || (image ? { source: "url" } : null);
    if (pendingAdminPostImage) {
      setAdminPostPublishButton(true, "PREPARING IMAGE");
      if (message) message.textContent = "Optimizing your photo for faster loading…";
      updateUploadMeter("adminPostUploadProgress", 0);
      const uploaded = await uploadPostPhoto(pendingAdminPostImage, percent => {
        setAdminPostPublishButton(true, "UPLOADING " + percent + "%");
        if (message) message.textContent = "Uploading your photo · " + percent + "%";
        updateUploadMeter("adminPostUploadProgress", percent);
      });
      image = uploaded.url;
      imageStorage = uploaded.storage;
      pendingAdminPostImageStorage = imageStorage;
      setAdminPostPublishButton(true, "VERIFYING 100%");
      if (message) message.textContent = "Upload complete · 100% · Verifying saved image…";
      updateUploadMeter("adminPostUploadProgress", 100);
      $("#adminPostImage").value = image;
      pendingAdminPostImage = null;
      setAdminPostPreview(image);
    }

    if (!image) throw new Error("Choose a photo or enter a secure HTTPS image link.");
    let parsedImageUrl;
    try { parsedImageUrl = new URL(image); }
    catch (error) { throw new Error("Enter a valid HTTPS image URL or upload a photo."); }
    if (parsedImageUrl.protocol !== "https:") {
      throw new Error("Image links must use HTTPS. You can also upload a photo.");
    }

    setAdminPostPublishButton(true, "CHECKING PREVIEW…");
    if (message) message.textContent = "Checking that the selected photo can be displayed…";
    await confirmAdminPostPreview(image);

    setAdminPostPublishButton(true, "SAVING…");
    if (message) message.textContent = "Saving your post and verifying the stored record…";
    const response = await fetch("/api/portfolio/posts", {
      method: "POST", credentials: "same-origin", cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ id: postId, image, imageStorage })
    });
    const data = await readPostApiResponse(response, "Photo could not be published.");
    if (!data.saved || !data.post || !data.post.id || data.post.image !== image) {
      throw new Error("The posts service did not confirm that your photo was saved. Please retry.");
    }

    if (Array.isArray(data.posts)) {
      adminPosts = data.posts;
      portfolioPosts = data.posts;
      postsRenderIds = "";
      renderAdminPosts();
      renderPosts();
    } else {
      await loadAdminPosts();
      await loadPosts(false);
    }

    hideUploadMeter("adminPostUploadProgress");
    resetAdminPostForm(postId
      ? "Photo updated successfully. Your changes are saved."
      : "Photo published successfully. It is saved and visible in the posts feed.");
    showToast(postId ? "Photo updated successfully." : "Photo published successfully.");
  } catch (error) {
    hideUploadMeter("adminPostUploadProgress");
    if (message) {
      message.textContent = "Failed: " + (error && error.message ? error.message : "The photo could not be saved.");
      message.classList.remove("is-success");
      message.classList.add("is-error");
    }
    setAdminPostPublishButton(false, defaultLabel);
  } finally {
    adminPostPublishInFlight = false;
    if (button.isConnected && button.disabled) {
      setAdminPostPublishButton(false, defaultLabel);
    }
  }
}
$("#adminPostList")?.addEventListener("click", async event => {
  const edit = event.target.closest("[data-admin-post-edit]");
  if (edit) {
    editAdminPost(edit.dataset.adminPostEdit);
    return;
  }
  const remove = event.target.closest("[data-admin-post-delete]");
  if (!remove) return;
  const post = adminPosts.find(item => item.id === remove.dataset.adminPostDelete);
  if (!post || !window.confirm("Delete this published post and its comments?")) return;
  remove.disabled = true;
  try {
    const response = await fetch("/api/portfolio/posts/" + encodeURIComponent(post.id), {
      method: "DELETE", credentials: "same-origin", cache: "no-store",
      headers: { Accept: "application/json" }
    });
    const data = await readPostApiResponse(response, "Post could not be deleted.");
    if (!data.deleted) throw new Error("The posts service did not confirm the deletion.");
    adminPosts = Array.isArray(data.posts) ? data.posts : adminPosts.filter(item => item.id !== post.id);
    portfolioPosts = portfolioPosts.filter(item => item.id !== post.id);
    postsRenderIds = "";
    renderPosts();
    renderAdminPosts();
    showToast("Post deleted.");
  } catch (error) {
    showToast(error.message || "Post could not be deleted.");
  } finally {
    remove.disabled = false;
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
function showLoaderInitials() {
  if (!loaderPhoto || loaderPhoto.naturalWidth > 0) return;
  loaderPhoto.hidden = true;
  if (loaderInitials) {
    loaderInitials.hidden = false;
    loaderInitials.style.display = "flex";
  }
}
if (loaderPhoto) {
  loaderPhoto.addEventListener("error", showLoaderInitials, { once: true });
  if (loaderPhoto.complete && loaderPhoto.naturalWidth === 0) showLoaderInitials();
}
const loaderStarted = performance.now();
let loaderFinished = false;
function finishLoader() {
  if (loaderFinished) return;
  loaderFinished = true;
  const minDuration = Math.max(0, 1080 - (performance.now() - loaderStarted));
  window.setTimeout(() => loader?.classList.add("done"), minDuration);
}
// Keep first paint independent from optional font/image readiness. The portrait
// is preloaded in index.html and the standalone countdown has its own fallback.
window.setTimeout(finishLoader, 0);

})();