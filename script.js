(() => {
"use strict";

const pageNames = ["hero", "about", "posts", "company", "certificates", "location", "contact"];
let activePage = "hero";
const pageHistory = ["hero"];
let toastTimer = 0;
let adminPosts = [];
let pendingAdminPostImage = null;
let pendingAdminPostPreviewUrl = "";
let adminPostPreviewToken = 0;
let adminPostPreviewTimer = 0;
const BROWSER_LOCATION_OPT_IN_KEY = "portfolio-browser-location-opt-in-v1";
let browserLocationWatchId = null, browserLocationServerReady = false, browserLocationPending = null;
let browserLocationLastSentAt = 0, browserLocationLastSentPoint = null;
let adminLiveLocationMap = null, adminLiveLocationMapLibrary = null, adminLiveLocationMarker = null;
let adminLiveLocationPollTimer = 0, adminLiveLocationPollBusy = false, adminLiveLocationMapBusy = false;
let adminLiveLocationFollow = true, adminLiveLocationLastPoint = null, adminLiveLocationState = null;
const $ = (selector, root = document) => root.querySelector(selector);
const selectorAll = (selector, root = document) => Array.from(root.querySelectorAll(selector));

// Stop accidental native navigation even if the publisher's async handler is unavailable.
document.addEventListener("submit", event => {
  if (event.target && event.target.id === "adminPostForm") event.preventDefault();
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
      body: JSON.stringify({ fields })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.saved) {
      throw new Error(result.error || "The location could not be saved.");
    }
    applyCmsFields(result.fields || fields);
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



function locationAgeLabel(value) {
  const timestamp = Date.parse(value || "");
  if (!Number.isFinite(timestamp)) return "No location received yet";
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 10) return "Just updated";
  if (seconds < 60) return seconds + " seconds ago";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes + (minutes === 1 ? " minute ago" : " minutes ago");
  const hours = Math.floor(minutes / 60);
  return hours + (hours === 1 ? " hour ago" : " hours ago");
}
async function getAdminLocationTracker() {
  const response = await fetch("/api/portfolio/location", { credentials:"same-origin", cache:"no-store", headers:{Accept:"application/json"} });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Live location could not be loaded.");
  return data;
}
async function postAdminLocationAction(action, extra = {}, path = "/api/portfolio/location") {
  const response = await fetch(path, {
    method:"POST", credentials:"same-origin", cache:"no-store",
    headers:{"Content-Type":"application/json",Accept:"application/json"},
    body:JSON.stringify({action,...extra})
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "The location request could not be completed.");
  return data;
}
function createLiveLocationMarkerElement() {
  const element=document.createElement("div");
  element.className="portfolio-live-location-pin";
  element.setAttribute("role","img");
  element.setAttribute("aria-label","Fabrice's current location");
  element.innerHTML='<span class="portfolio-live-location-pin-pulse"></span><span class="portfolio-live-location-pin-core"></span>';
  return element;
}
function createLiveLocationPopup(location) {
  const wrapper=document.createElement("div"); wrapper.className="map-location-popup";
  const title=document.createElement("strong"); title.textContent="Fabrice · Live location";
  const coords=document.createElement("span"); coords.textContent=Number(location.latitude).toFixed(6)+", "+Number(location.longitude).toFixed(6);
  const accuracy=document.createElement("span");
  accuracy.textContent=Number.isFinite(Number(location.accuracy))?"Accuracy ±"+Math.round(Number(location.accuracy))+" m":"Location accuracy unavailable";
  wrapper.append(title,coords,accuracy);
  return new adminLiveLocationMapLibrary.Popup({offset:24,closeButton:true,closeOnClick:false}).setDOMContent(wrapper);
}
function updateAdminLiveLocationMap(location) {
  const container=$("#adminLiveLocationMap"); if(!container) return;
  const hasPosition=Boolean(location && Number.isFinite(Number(location.latitude)) && Number.isFinite(Number(location.longitude)));
  const saved=getSavedProfileLocation();
  const point=hasPosition?[Number(location.longitude),Number(location.latitude)]:[saved.lng,saved.lat];
  if(!adminLiveLocationMap) {
    if(adminLiveLocationMapBusy) return;
    adminLiveLocationMapBusy=true;
    loadLocationMapLibrary().then(mapLibrary=>{
      adminLiveLocationMapLibrary=mapLibrary;
      if(!container.isConnected) return;
      adminLiveLocationMap=new mapLibrary.Map({
        container,style:LOCATION_MAP_STYLE,center:point,zoom:hasPosition?15:5,
        attributionControl:false,cooperativeGestures:true,dragRotate:false,pitchWithRotate:false
      });
      adminLiveLocationMap.addControl(new mapLibrary.NavigationControl({showCompass:false}),"top-right");
      adminLiveLocationMap.addControl(createMapCreditControl(),"bottom-right");
      if(hasPosition) {
        adminLiveLocationMarker=new mapLibrary.Marker({element:createLiveLocationMarkerElement(),anchor:"center"})
          .setLngLat(point).setPopup(createLiveLocationPopup(location)).addTo(adminLiveLocationMap);
        adminLiveLocationLastPoint=point;
      }
      adminLiveLocationMap.on("load",()=>adminLiveLocationMap&&adminLiveLocationMap.resize());
      adminLiveLocationMap.on("dragstart",()=>{adminLiveLocationFollow=false;});
      window.setTimeout(()=>adminLiveLocationMap&&adminLiveLocationMap.resize(),250);
    }).catch(error=>{
      const status=$("#adminLiveLocationStatus");
      if(status) status.textContent="The live map could not be loaded. Check your connection.";
      console.warn("Admin live location map failed to load.",error);
    }).finally(()=>{adminLiveLocationMapBusy=false;});
    return;
  }
  if(!hasPosition) return;
  if(!adminLiveLocationMarker) {
    adminLiveLocationMarker=new adminLiveLocationMapLibrary.Marker({element:createLiveLocationMarkerElement(),anchor:"center"})
      .setLngLat(point).setPopup(createLiveLocationPopup(location)).addTo(adminLiveLocationMap);
    adminLiveLocationMap.easeTo({center:point,zoom:15,duration:700,essential:true});
    adminLiveLocationLastPoint=point;
    return;
  }
  const moved=!adminLiveLocationLastPoint || Math.abs(adminLiveLocationLastPoint[0]-point[0])>0.000025 ||
    Math.abs(adminLiveLocationLastPoint[1]-point[1])>0.000025;
  adminLiveLocationMarker.setPopup(createLiveLocationPopup(location));
  if(!moved) return;
  adminLiveLocationMarker.setLngLat(point);
  if(adminLiveLocationFollow) adminLiveLocationMap.easeTo({center:point,duration:700,essential:true});
  adminLiveLocationLastPoint=point;
}
function renderAdminLiveLocationTracker(data) {
  adminLiveLocationState=data||null;
  const tracking=data&&data.tracking||{}, latest=data&&data.latest||null;
  const badge=$("#adminLiveLocationBadge"), status=$("#adminLiveLocationStatus"), updated=$("#adminLiveLocationUpdated");
  const coordinates=$("#adminLiveLocationCoordinates"), accuracy=$("#adminLiveLocationAccuracy"), device=$("#adminLiveLocationDevice");
  const start=$("#adminLiveTrackingStart"), stop=$("#adminLiveTrackingStop"), pair=$("#adminLocationPairAndroid"), revoke=$("#adminLocationRevokeDevice");
  const timestamp=Date.parse(latest&&latest.receivedAt||"");
  const ageSeconds=Number.isFinite(timestamp)?Math.max(0,(Date.now()-timestamp)/1000):Infinity;
  const live=Boolean(tracking.enabled&&ageSeconds<=75);
  if(badge) {
    badge.textContent=live?"LIVE":tracking.enabled?"WAITING FOR UPDATE":latest?"LAST KNOWN":"OFF";
    badge.classList.toggle("is-live",live); badge.classList.toggle("is-stale",Boolean(tracking.enabled&&!live));
  }
  if(status) {
    if(live) status.textContent=tracking.source==="native"?"Android companion is sharing this device's location.":"Browser tracking is active while this page is in the foreground.";
    else if(tracking.enabled) status.textContent="Tracking is enabled, but the last position is getting old. Check the device connection and location permission.";
    else status.textContent=latest?"Tracking is stopped. The previous position is retained privately for the admin.":"Location sharing is off. Start it from this panel or pair the Android companion.";
  }
  if(updated) updated.textContent=latest?locationAgeLabel(latest.receivedAt):"Waiting for the first position";
  if(coordinates) coordinates.textContent=latest?Number(latest.latitude).toFixed(6)+" · "+Number(latest.longitude).toFixed(6):"Coordinates will appear after the first update.";
  if(accuracy) accuracy.textContent=latest&&Number.isFinite(Number(latest.accuracy))?"Reported accuracy ±"+Math.round(Number(latest.accuracy))+" m":"Accuracy not available";
  if(device) device.textContent=data&&data.device&&data.device.paired?"Paired: "+(data.device.label||"Android companion"):"No Android companion paired";
  if(start) start.disabled=Boolean(tracking.enabled);
  if(stop) stop.disabled=!tracking.enabled;
  if(pair) pair.disabled=Boolean(data&&data.device&&data.device.paired);
  if(revoke) revoke.disabled=!(data&&data.device&&data.device.paired);
  updateAdminLiveLocationMap(latest);
  const hint=$("#adminLiveLocationHint");
  if(hint) hint.textContent=tracking.source==="native"
    ?"The Android companion can continue updating while the browser tab is closed. Its ongoing notification includes a Stop action."
    :"Browser GPS can pause when the tab is backgrounded and stops when it closes. Pair the Android companion for tracking while the portfolio tab is closed.";
}
async function refreshAdminLiveLocation() {
  if(adminLiveLocationPollBusy||!$("#adminLiveLocationMap")) return;
  adminLiveLocationPollBusy=true;
  try { renderAdminLiveLocationTracker(await getAdminLocationTracker()); }
  catch(error) { const status=$("#adminLiveLocationStatus"); if(status) status.textContent=error.message||"Live tracking is temporarily unavailable."; }
  finally { adminLiveLocationPollBusy=false; }
}
function startAdminLiveLocationPolling() {
  window.clearInterval(adminLiveLocationPollTimer);
  refreshAdminLiveLocation();
  adminLiveLocationPollTimer=window.setInterval(refreshAdminLiveLocation,6000);
}
function stopAdminLiveLocationPolling() { window.clearInterval(adminLiveLocationPollTimer); adminLiveLocationPollTimer=0; }
function distanceBetweenMeters(first,second) {
  if(!first||!second) return Infinity;
  const rad=value=>value*Math.PI/180, dLat=rad(second.latitude-first.latitude), dLng=rad(second.longitude-first.longitude);
  const a=Math.sin(dLat/2)**2+Math.cos(rad(first.latitude))*Math.cos(rad(second.latitude))*Math.sin(dLng/2)**2;
  return 6371000*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
}
async function sendBrowserLocation(position) {
  const point={
    latitude:Number(position.coords.latitude),longitude:Number(position.coords.longitude),accuracy:Number(position.coords.accuracy),
    altitude:position.coords.altitude===null?null:Number(position.coords.altitude),
    speed:position.coords.speed===null?null:Number(position.coords.speed),
    heading:position.coords.heading===null?null:Number(position.coords.heading)
  };
  if(!Number.isFinite(point.latitude)||!Number.isFinite(point.longitude)) return;
  browserLocationPending=point;
  updateAdminLiveLocationMap({...point,receivedAt:new Date().toISOString()});
  const now=Date.now(), moved=distanceBetweenMeters(browserLocationLastSentPoint,point)>=20;
  if(!browserLocationServerReady||(now-browserLocationLastSentAt<25000&&!moved)) return;
  browserLocationLastSentAt=now; browserLocationLastSentPoint=point;
  try { await postAdminLocationAction("update-browser",point); }
  catch(error) { const status=$("#adminLiveLocationStatus"); if(status) status.textContent=error.message||"Browser location could not be sent."; }
}
function browserLocationError(error) {
  const status=$("#adminLiveLocationStatus");
  if(status) status.textContent=error&&error.code===1?"Location permission was denied. Allow location access for this portfolio and try again."
    :error&&error.code===2?"Your device could not determine its location. Turn on device Location services."
    :error&&error.code===3?"The location request timed out. Check your GPS signal and retry."
    :"The browser could not read this device's location.";
  if(browserLocationWatchId!==null) navigator.geolocation.clearWatch(browserLocationWatchId);
  browserLocationWatchId=null; browserLocationServerReady=false;
  try { localStorage.removeItem(BROWSER_LOCATION_OPT_IN_KEY); } catch(storageError) {}
  postAdminLocationAction("stop").catch(()=>{});
}
function startBrowserLocationTracking(resuming=false) {
  if(!navigator.geolocation) { const s=$("#adminLiveLocationStatus"); if(s)s.textContent="This browser does not support location sharing."; return; }
  const secure=window.isSecureContext||window.location.protocol==="https:"||window.location.hostname==="localhost"||window.location.hostname.endsWith(".localhost");
  if(!secure) { const s=$("#adminLiveLocationStatus"); if(s)s.textContent="Location sharing requires a secure HTTPS connection."; return; }
  if(browserLocationWatchId!==null) return;
  browserLocationServerReady=false; browserLocationPending=null;
  const status=$("#adminLiveLocationStatus"); if(status) status.textContent=resuming?"Resuming browser location sharing…":"Requesting device location permission…";
  browserLocationWatchId=navigator.geolocation.watchPosition(sendBrowserLocation,browserLocationError,{enableHighAccuracy:true,maximumAge:10000,timeout:25000});
  postAdminLocationAction("start-browser").then(()=>{
    browserLocationServerReady=true;
    try { localStorage.setItem(BROWSER_LOCATION_OPT_IN_KEY,"1"); } catch(storageError) {}
    if(browserLocationPending) return sendBrowserLocation({coords:browserLocationPending});
    refreshAdminLiveLocation();
  }).catch(error=>{
    if(browserLocationWatchId!==null) navigator.geolocation.clearWatch(browserLocationWatchId);
    browserLocationWatchId=null; browserLocationServerReady=false;
    const message=$("#adminLiveLocationStatus"); if(message) message.textContent=error.message||"Browser tracking could not be started.";
  });
}
async function stopAllLocationTracking() {
  if(browserLocationWatchId!==null&&navigator.geolocation) navigator.geolocation.clearWatch(browserLocationWatchId);
  browserLocationWatchId=null; browserLocationServerReady=false; browserLocationPending=null;
  try { localStorage.removeItem(BROWSER_LOCATION_OPT_IN_KEY); } catch(storageError) {}
  try {
    const data=await postAdminLocationAction("stop"); renderAdminLiveLocationTracker(data); showToast("Location sharing stopped.");
  } catch(error) { const status=$("#adminLiveLocationStatus"); if(status) status.textContent=error.message||"The stop request could not be saved."; }
}
async function createAndroidPairingCode() {
  const panel=$("#adminLocationPairPanel"), code=$("#adminLocationPairCode"), expiry=$("#adminLocationPairExpiry");
  if(panel) panel.hidden=false; if(code) code.textContent="Creating…";
  try {
    const data=await postAdminLocationAction("pair-device");
    if(code) {
      code.textContent=data.pairingCode;
      code.onclick=async()=>{ try { await navigator.clipboard.writeText(data.pairingCode); showToast("Pairing code copied."); } catch { showToast("Select and copy the pairing code."); } };
    }
    if(expiry) expiry.textContent="Expires at "+new Date(data.expiresAt).toLocaleTimeString()+" · single use";
    showToast("One-time pairing code created.");
  } catch(error) { if(code)code.textContent="Unavailable"; if(expiry)expiry.textContent=error.message||"Could not create a pairing code."; }
}
async function revokeAndroidCompanion() {
  const button=$("#adminLocationRevokeDevice"); if(button)button.disabled=true;
  try {
    const data=await postAdminLocationAction("revoke-device",{},"/api/portfolio/location/revoke");
    const panel=$("#adminLocationPairPanel"); if(panel)panel.hidden=true;
    renderAdminLiveLocationTracker(data); showToast("Android companion disconnected.");
  } catch(error) {
    const status=$("#adminLiveLocationStatus"); if(status)status.textContent=error.message||"The companion could not be disconnected.";
    if(button)button.disabled=false;
  }
}
async function initAdminLiveLocationTracker() {
  startAdminLiveLocationPolling();
  try {
    const permission=navigator.permissions&&navigator.permissions.query?await navigator.permissions.query({name:"geolocation"}).catch(()=>null):null;
    const optedIn=localStorage.getItem(BROWSER_LOCATION_OPT_IN_KEY)==="1";
    if(optedIn&&permission&&permission.state==="granted") {
      const state=await getAdminLocationTracker();
      if(state.tracking&&state.tracking.enabled&&state.tracking.source==="browser") startBrowserLocationTracking(true);
    }
  } catch(error) {}
}
$("#adminLiveTrackingStart")?.addEventListener("click",()=>startBrowserLocationTracking(false));
$("#adminLiveTrackingStop")?.addEventListener("click",stopAllLocationTracking);
$("#adminLocationPairAndroid")?.addEventListener("click",createAndroidPairingCode);
$("#adminLocationRevokeDevice")?.addEventListener("click",revokeAndroidCompanion);
window.addEventListener("pagehide",()=>{
  if(browserLocationWatchId===null) return;
  try { navigator.geolocation.clearWatch(browserLocationWatchId); } catch(error) {}
  browserLocationWatchId=null;
  try { navigator.sendBeacon("/api/portfolio/location",new Blob([JSON.stringify({action:"stop"})],{type:"application/json"})); } catch(error) {}
});
document.addEventListener("visibilitychange",()=>{
  const hint=$("#adminLiveLocationHint");
  if(hint&&adminLiveLocationState&&adminLiveLocationState.tracking&&adminLiveLocationState.tracking.source==="browser"&&document.visibilityState==="hidden") {
    hint.textContent="Browser location updates may pause in the background. The Android companion is required for reliable tracking when this tab is closed.";
  }
});

function activatePage(name, push = true) {
  if (!pageNames.includes(name) || name === activePage) return;
  if (activePage === "posts" && name !== "posts") stopPostsPolling();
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
  Array.from(phrase).forEach((character, index) => {
    const letter = document.createElement("span");
    letter.className = "text-reveal-char";
    letter.textContent = character === " " ? "\u00a0" : character;
    letter.setAttribute("aria-hidden", "true");
    letter.style.animationDelay = (lineIndex * 115 + index * 21) + "ms";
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
      }, 3900);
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
function textKey(element) { return "text." + element.dataset.cmsText; }
function imageKey(element) { return "image." + element.dataset.cmsImage; }
function applyCmsFields(fields) {
  cmsFields = Object.assign({}, fields || {});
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
  initAdminLiveLocationTracker();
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
    const element = selectorAll("[data-cms-image]").find(item => imageKey(item) === key);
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
    if (browserLocationWatchId !== null) await stopAllLocationTracking();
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
  return button;
}
function markPostCardImageReady(card, image) {
  if (!card || !image || card.dataset.imageReady === "true" ||
      !image.naturalWidth || !image.naturalHeight) return;
  card.dataset.imageReady = "true";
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
  card.dataset.inView = "false";

  const media = makePostNode("button", "post-media is-loading");
  media.type = "button";
  media.dataset.postOpen = "true";
  media.setAttribute("aria-label", "Open photo");
  const image = document.createElement("img");
  image.alt = "Photo shared by Fabrice IGIRANEZA";
  image.loading = index < 3 ? "eager" : "lazy";
  image.decoding = "async";
  image.fetchPriority = index === 0 ? "high" : index < 3 ? "auto" : "low";
  image.addEventListener("load", async () => {
    try {
      if (typeof image.decode === "function") await image.decode();
    } catch (error) {
      // Keep a naturally sized image if decode() is unavailable.
    }
    markPostCardImageReady(card, image);
  }, { once: true });
  image.addEventListener("error", () => {
    media.classList.remove("is-loading", "is-loaded");
    media.classList.add("is-error");
  }, { once: true });
  image.src = post.image;
  if (image.complete) {
    if (image.naturalWidth > 0) markPostCardImageReady(card, image);
    else media.classList.remove("is-loading");
  }
  media.appendChild(image);
  card.appendChild(media);
  return card;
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
  const close = makePostNode("button", "post-detail-close");
  close.type = "button";
  close.dataset.postDetailClose = "true";
  close.setAttribute("aria-label", "Close photo details");
  close.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
  top.appendChild(close);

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
  views.append(eye, viewCount);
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

  side.append(top, actions, comments, form);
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
  modal.hidden = false;
  document.body.classList.add("post-detail-open");

  let settled = false;
  const markLoaded = async () => {
    if (settled) return;
    settled = true;
    try {
      if (typeof image.decode === "function") await image.decode();
    } catch (error) {
      // Retain the image if the browser already reports its dimensions.
    }
    if (activePostDetailId !== currentPost.id || modal.hidden) return;
    media.classList.remove("is-loading", "is-error");
    media.classList.add("is-loaded");
    media.setAttribute("aria-busy", "false");
    const latestPost = portfolioPosts.find(item => item.id === currentPost.id) || currentPost;
    updatePostCard(null, latestPost, true);
  };
  const markFailed = () => {
    if (settled) return;
    settled = true;
    media.classList.remove("is-loading", "is-loaded");
    media.classList.add("is-error");
    media.setAttribute("aria-busy", "false");
  };
  image.addEventListener("load", markLoaded, { once: true });
  image.addEventListener("error", markFailed, { once: true });
  image.src = currentPost.image;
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
  if (!comments.length) {
    container.appendChild(makePostNode("p", "post-no-comments", "Be the first to comment."));
    return;
  }
  const recent = comments.slice(-2);
  recent.forEach(comment => {
    const item = makePostNode("p", "post-comment");
    item.appendChild(makePostNode("strong", "", comment.name || "Visitor"));
    item.appendChild(document.createTextNode(" " + (comment.text || "")));
    container.appendChild(item);
  });
  if (comments.length > 2) {
    const more = makePostNode("span", "post-more-comments", (comments.length - 2) + " earlier comments ·");
    container.prepend(more);
  }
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
  const detailMedia = postDetailModal && postDetailModal.querySelector(".post-detail-media");
  if (!postDetailModal || postDetailModal.hidden || activePostDetailId !== post.id ||
      !detailMedia || !detailMedia.classList.contains("is-loaded")) return;
  const values = { likes: post.likes, comments: (post.comments || []).length, views: post.views };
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
  if (commentList && postDetailModal._postSnapshot?.comments !== (post.comments || []).length) {
    renderPostComments(commentList, post.comments || []);
    postDetailModal._postSnapshot = { comments: (post.comments || []).length };
  }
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
  const seenKey = "altuvera-post-viewed-" + card.dataset.postId;
  let alreadySeen = false;
  try { alreadySeen = sessionStorage.getItem(seenKey) === "1"; } catch (error) {}
  if (!alreadySeen) {
    try { sessionStorage.setItem(seenKey, "1"); } catch (error) {}
    recordPostView(card.dataset.postId);
  }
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
  $(".post-card", postsFeed).forEach(card => postsObserver.observe(card));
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
  const cards = $(".post-card", postsFeed);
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
  if (portfolioPosts.length > 0 && ids === postsRenderIds && $(".post-card", postsFeed).length === portfolioPosts.length) {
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
  const cards = $(".post-card", postsFeed);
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
    const cards = $(".post-card", postsFeed);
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
  image.onload = async () => {
    if (token !== adminPostPreviewToken) return;
    try {
      if (typeof image.decode === "function") await image.decode();
    } catch (error) {}
    if (token !== adminPostPreviewToken) return;
    wrapper.classList.remove("is-loading", "is-invalid");
    wrapper.classList.add("is-ready");
  };
  image.onerror = () => {
    if (token !== adminPostPreviewToken) return;
    wrapper.classList.remove("is-loading", "is-ready");
    wrapper.classList.add("is-invalid");
    const message = $("#adminPostFormMessage");
    if (message && !$("#adminPostPublish")?.disabled) {
      message.textContent = "The preview could not load. Check the image URL or choose another photo.";
      message.classList.remove("is-success");
      message.classList.add("is-error");
    }
  };
  image.src = source;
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
    } else if (typeof image.decode === "function") {
      await image.decode();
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
  setAdminPostPreview(post.image || "");
  setAdminPostPublishButton(false, "SAVE PHOTO");
  $("#adminPostFormMessage").textContent = "Preview the replacement image, then save.";
  $("#adminPostFormMessage").classList.remove("is-error", "is-success");
  $("#adminPostForm").scrollIntoView({ behavior: "smooth", block: "nearest" });
}
async function uploadPostPhoto(file) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("The selected image could not be read."));
    reader.readAsDataURL(file);
  });
  const response = await fetch("/api/portfolio/media/upload", {
    method: "POST", credentials: "same-origin", cache: "no-store",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ name: file.name, contentType: file.type, data: dataUrl.split(",")[1] })
  });
  const data = await readPostApiResponse(response, "Photo upload failed.");
  if (!data.url) throw new Error("The upload service did not return a saved image URL.");
  return data.url;
}

$("#adminPostImage")?.addEventListener("input", event => {
  const value = event.target.value.trim();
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

$("#adminPostImageFile")?.addEventListener("change", event => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
    pendingAdminPostImage = null;
    setAdminPostPreview("");
    $("#adminPostFormMessage").textContent = "Choose a JPG, PNG or WebP image under 5 MB.";
    $("#adminPostFormMessage").classList.remove("is-success");
    $("#adminPostFormMessage").classList.add("is-error");
    event.target.value = "";
    return;
  }
  pendingAdminPostImage = file;
  $("#adminPostImage").value = "";
  window.clearTimeout(adminPostPreviewTimer);
  setAdminPostPreview(URL.createObjectURL(file), true);
  $("#adminPostFormMessage").textContent = "Preview ready. The image will upload when you publish.";
  $("#adminPostFormMessage").classList.remove("is-error", "is-success");
});
$("#adminPostReset")?.addEventListener("click", () => resetAdminPostForm());

$("#adminPostForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  const button = $("#adminPostPublish");
  const message = $("#adminPostFormMessage");
  if (!button || button.disabled) return;

  const postId = $("#adminPostId").value.trim();
  const defaultLabel = postId ? "SAVE PHOTO" : "PUBLISH PHOTO";
  if (message) {
    message.textContent = "";
    message.classList.remove("is-error", "is-success");
  }

  try {
    let image = $("#adminPostImage").value.trim();
    if (pendingAdminPostImage) {
      setAdminPostPublishButton(true, "UPLOADING…");
      if (message) message.textContent = "Uploading your photo to secure storage…";
      image = await uploadPostPhoto(pendingAdminPostImage);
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
      body: JSON.stringify({ id: postId, image })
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

    resetAdminPostForm(postId
      ? "Photo updated successfully. Your changes are saved."
      : "Photo published successfully. It is saved and visible in the posts feed.");
    showToast(postId ? "Photo updated successfully." : "Photo published successfully.");
  } catch (error) {
    if (message) {
      message.textContent = "Failed: " + (error && error.message ? error.message : "The photo could not be saved.");
      message.classList.remove("is-success");
      message.classList.add("is-error");
    }
    setAdminPostPublishButton(false, defaultLabel);
  }
});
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