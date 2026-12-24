(() => {
  "use strict";

  const authView = document.getElementById("auth-view");
  const studioShell = document.getElementById("studio-shell");
  const loginForm = document.getElementById("login-form");
  const setupForm = document.getElementById("setup-form");
  const authTitle = document.getElementById("auth-title");
  const authLetters = document.getElementById("auth-letters");
  const welcomeIntro = document.getElementById("welcome-intro");
  const authLoginSurface = document.getElementById("auth-login-surface");
  const authStatus = document.getElementById("auth-status");
  const assetGrid = document.getElementById("asset-grid");
  const workshotGrid = document.getElementById("workshot-grid");
  const studioStatus = document.getElementById("studio-status");
  const adminEmail = document.getElementById("admin-email");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const definitions = [
    { key: "hero-portrait", title: "Hero portrait", note: "Main profile photo on the homepage.", fit: "cover", alt: "Fabrice IGIRANEZA" },
    { key: "about-portrait", title: "About portrait", note: "Profile photo on the story/about screen.", fit: "cover", alt: "Portrait of Fabrice IGIRANEZA" },
    { key: "loader-logo", title: "Loader image", note: "The visual mark shown while the portfolio opens.", fit: "contain", alt: "Fabrice IGIRANEZA portfolio mark" },
    { key: "site-icon", title: "Site icon", note: "Browser tab and mobile home-screen icon.", fit: "contain", alt: "Fabrice IGIRANEZA" }
  ];
  const workshotDefinitions = [
    { key: "altuvera-home", title: "Altuvera Safaris", alt: "Altuvera Safaris homepage" },
    { key: "altuvera-destinations", title: "Destinations", alt: "Altuvera Safaris destinations page" },
    { key: "altuvera-explore", title: "Explore", alt: "Altuvera Safaris explore page" },
    { key: "altuvera-about", title: "About Altuvera", alt: "Altuvera Safaris about page" }
  ];
  const contentGroups = [
    {
      title: "Identity & homepage",
      description: "The name, first impression, headline and calls to action on your home screen.",
      fields: [
        { key: "personName", label: "Full name", type: "text" },
        { key: "brandSubtitle", label: "Header subtitle", type: "text" },
        { key: "availability", label: "Availability line", type: "text" },
        { key: "heroRoleLine", label: "Tourism role and company", type: "text" },
        { key: "heroDescription", label: "Tourism introduction", type: "textarea", rows: 4 },
        { key: "primaryCtaLabel", label: "Primary button label", type: "text" },
        { key: "secondaryCtaLabel", label: "Story button label", type: "text" },
        { key: "portraitRole", label: "Portrait role label", type: "text" },
        { key: "portraitBrand", label: "Portrait brand label", type: "text" },
      ]
    },
    {
      title: "Biography & about page",
      description: "Control the story, paragraphs, and the three profile details.",
      fields: [
        { key: "aboutTitleLead", label: "About headline", type: "text" },
        { key: "aboutTitleAccent", label: "Highlighted headline word", type: "text" },
        { key: "aboutLead", label: "Biography introduction", type: "textarea", rows: 3 },
        { key: "aboutParagraph1", label: "Biography paragraph one", type: "textarea", rows: 5 },
        { key: "aboutParagraph2", label: "Biography paragraph two", type: "textarea", rows: 4 },
        { key: "factRoleLabel", label: "Profile detail 1 label", type: "text" },
        { key: "factRoleValue", label: "Position", type: "text" },
        { key: "factLocationLabel", label: "Profile detail 2 label", type: "text" },
        { key: "factLocationValue", label: "Base", type: "text" },
        { key: "factInterestsLabel", label: "Profile detail 3 label", type: "text" },
        { key: "factInterestsValue", label: "Speciality", type: "text" }
      ]
    },
    {
      title: "Contact & social links",
      description: "These values update the email, WhatsApp and social buttons across the portfolio.",
      fields: [
        { key: "email", label: "Contact email", type: "email" },
        { key: "whatsappNumber", label: "WhatsApp number with country code", type: "tel", hint: "Digits only; include the country code, for example 2507…" },
        { key: "instagramUrl", label: "Instagram profile URL", type: "url" },
        { key: "facebookUrl", label: "Facebook profile URL", type: "url" },
        { key: "aboutPrimaryCtaLabel", label: "About-page primary button", type: "text" },
        { key: "aboutPrimaryCtaUrl", label: "About-page primary button URL", type: "url" },
        { key: "aboutContactLabel", label: "Email contact button label", type: "text" },
        { key: "aboutWhatsappLabel", label: "WhatsApp contact button label", type: "text" }
      ]
    }
  ];
  const defaultContent = {
    personName: "Fabrice IGIRANEZA",
    brandSubtitle: "TOURISM & SAFARI MANAGEMENT",
    availability: "Curating East African journeys",
    heroEyebrow: "TOURISM · SAFARI OPERATIONS · EAST AFRICA",
    heroRoleLine: "Fabrice IGIRANEZA · Tourism Specialist · Founder & Managing Director, Altuvera Safaris",
    heroDescription: "I lead Altuvera Safaris, a Rwanda-based tour company creating gorilla trekking, wildlife safaris and cultural journeys across East Africa. My work centres on thoughtful planning, trusted local expertise and travel that respects the places and people at its heart.",
    primaryCtaLabel: "Explore Altuvera Safaris",
    secondaryCtaLabel: "Meet Fabrice",
    portraitRole: "FOUNDER & MANAGING DIRECTOR",
    portraitBrand: "ALTUVERA SAFARIS",
    aboutEyebrow: "ABOUT FABRICE",
    aboutTitleLead: "Tourism is",
    aboutTitleAccent: "about people and place.",
    aboutLead: "I’m Fabrice IGIRANEZA, a tourism specialist and the founder and managing director of Altuvera Safaris.",
    aboutParagraph1: "I lead the company’s direction and management, shaping safari and travel experiences across Rwanda and East Africa. Our journeys include gorilla trekking, wildlife safaris, mountain adventures and cultural experiences.",
    aboutParagraph2: "The standard I aim for is simple: careful planning, genuine local knowledge and respect for the landscapes and communities that make each journey possible.",
    factRoleLabel: "POSITION",
    factRoleValue: "Founder & Managing Director",
    factLocationLabel: "BASE",
    factLocationValue: "Kigali, Rwanda",
    factInterestsLabel: "SPECIALITY",
    factInterestsValue: "Safaris & cultural journeys",
    aboutPrimaryCtaLabel: "Visit Altuvera Safaris",
    aboutPrimaryCtaUrl: "https://www.altuverasafaris.com/",
    aboutContactLabel: "Get in touch",
    aboutWhatsappLabel: "WhatsApp",
    email: "fabriceigiraneza36@gmail.com",
    whatsappNumber: "250792352409",
    instagramUrl: "https://www.instagram.com/",
    facebookUrl: "https://www.facebook.com/"
  };
  const fallbacks = {
    "hero-portrait": "https://res.cloudinary.com/mcrxhhen/image/upload/c_fill,g_face,w_1000,h_1200,b_rgb:080a09,f_auto,q_auto/v1797329529/ce0f3517ca896eac7772cadf4c67aa0d41/team/53e01752-e3fa-4f14-8faa-8dd5fa0f23ec-1797329528671-u2hvku.jpg",
    "about-portrait": "https://res.cloudinary.com/mcrxhhen/image/upload/c_fill,g_face,w_1000,h_1200,b_rgb:080a09,f_auto,q_auto/v1797329529/ce0f3517ca896eac7772cadf4c67aa0d41/team/53e01752-e3fa-4f14-8faa-8dd5fa0f23ec-1797329528671-u2hvku.jpg",
    "site-icon": "https://res.cloudinary.com/mcrxhhen/image/upload/c_fill,g_face,w_192,h_192,b_rgb:07110f,f_png,q_auto/v1797329529/ce0f3517ca896eac7772cadf4c67aa0d41/team/53e01752-e3fa-4f14-8faa-8dd5fa0f23ec-1797329528671-u2hvku.jpg"
  };
  const svg = {
    image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    upload: '<path d="M12 16V4m-5 5 5-5 5 5"/><path d="M20 16.5v2A1.5 1.5 0 0 1 18.5 20h-13A1.5 1.5 0 0 1 4 18.5v-2"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'
  };
  function icon(name) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (svg[name] || "") + "</svg>";
  }
  async function request(url, options) {
    const response = await fetch(url, Object.assign({ credentials: "same-origin" }, options || {}));
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || "The request could not be completed.");
      error.status = response.status;
      throw error;
    }
    return data;
  }
  function authMessage(message, success) {
    authStatus.textContent = message || "";
    authStatus.classList.toggle("success", Boolean(success));
  }
  function studioMessage(message) {
    studioStatus.textContent = message;
    studioStatus.classList.add("show");
    clearTimeout(studioMessage.timer);
    studioMessage.timer = setTimeout(() => studioStatus.classList.remove("show"), 3000);
  }
  function normalizeAccessWord(value) {
    return String(value || "")
      .normalize("NFKC")
      .toLocaleLowerCase("en-US")
      .replace(/[\s\p{Cf}]+/gu, "");
  }

  let authAnimationTimers = [];

  function clearAuthAnimation() {
    authAnimationTimers.forEach((timer) => window.clearTimeout(timer));
    authAnimationTimers = [];
  }

  function animateAuthTitle(setup) {
    clearAuthAnimation();
    const phrase = setup ? "Set up your studio." : "Welcome back!";
    authTitle.setAttribute("aria-label", phrase);
    authLetters.replaceChildren();
    authLoginSurface.classList.remove("is-revealed");
    welcomeIntro.hidden = false;
    welcomeIntro.classList.remove("is-typing", "is-zooming");
    authTitle.style.setProperty("--auth-letter-count", String(Array.from(phrase).length));

    Array.from(phrase).forEach((character, index) => {
      const letter = document.createElement("span");
      letter.className = "auth-letter";
      letter.textContent = character === " " ? "\u00a0" : character;
      letter.style.setProperty("--letter-index", String(index));
      letter.style.animationDelay = (index * 72) + "ms";
      authLetters.appendChild(letter);
    });

    if (reducedMotion) {
      welcomeIntro.classList.add("is-reduced-visible");
      authLoginSurface.classList.add("is-revealed");
      const fadeTimer = window.setTimeout(() => {
        welcomeIntro.classList.add("is-fading");
      }, 920);
      const hideTimer = window.setTimeout(() => {
        welcomeIntro.hidden = true;
        welcomeIntro.classList.remove("is-reduced-visible", "is-fading");
      }, 1180);
      authAnimationTimers.push(fadeTimer, hideTimer);
      return 1240;
    }

    void welcomeIntro.offsetWidth;
    welcomeIntro.classList.add("is-typing");
    const typingDuration = Array.from(phrase).length * 72 + 1240;
    const finishTimer = window.setTimeout(() => {
      welcomeIntro.classList.remove("is-typing");
      welcomeIntro.classList.add("is-zooming");
      authLoginSurface.classList.add("is-revealed");
      const exitTimer = window.setTimeout(() => {
        welcomeIntro.hidden = true;
        welcomeIntro.classList.remove("is-zooming");
      }, 1120);
      authAnimationTimers.push(exitTimer);
    }, typingDuration);
    authAnimationTimers.push(finishTimer);
    return typingDuration + 1240;
  }

  function showAuth(setup) {
    authView.hidden = false;
    studioShell.hidden = true;
    loginForm.hidden = setup;
    setupForm.hidden = !setup;
    const revealAfter = animateAuthTitle(setup);
    authMessage("");
    const firstField = (setup ? setupForm : loginForm).querySelector("input");
    if (firstField) {
      const focusTimer = window.setTimeout(() => firstField.focus({ preventScroll: true }), revealAfter + 160);
      authAnimationTimers.push(focusTimer);
    }
  }
  function showStudio(user) {
    authView.hidden = true;
    studioShell.hidden = false;
    adminEmail.textContent = user && user.label ? user.label : "Portfolio owner";
    document.getElementById("studio-year").textContent = String(new Date().getFullYear());
    loadAssets();
    loadWorkshots();
    loadContent();
  }
  async function start() {
    try {
      const state = await request("/api/auth");
      if (state.authenticated) showStudio(state.user);
      else showAuth(state.setupRequired);
    } catch (error) {
      showAuth(false);
      authMessage(error.message || "The portfolio service is unavailable.");
    }
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = loginForm.querySelector("button[type=submit]");
    const accessInput = loginForm.querySelector('input[name="accessWord"]');
    const accessWord = accessInput ? accessInput.value : "";

    if (!normalizeAccessWord(accessWord)) {
      authMessage("Enter your access word.");
      if (accessInput) accessInput.focus();
      return;
    }

    button.disabled = true;
    button.querySelector("span").textContent = "Checking…";
    authMessage("");
    try {
      const result = await request("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", accessWord })
      });
      loginForm.reset();
      showStudio(result.user);
    } catch (error) {
      authMessage(error.message);
    } finally {
      button.disabled = false;
      button.querySelector("span").textContent = "Open studio";
    }
  });

  setupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = setupForm.querySelector("button[type=submit]");
    const setupTokenInput = setupForm.querySelector('input[name="setupToken"]');
    const accessInput = setupForm.querySelector('input[name="accessWord"]');
    const alternateInput = setupForm.querySelector('input[name="alternateAccessWord"]');

    const setupToken = setupTokenInput ? setupTokenInput.value.trim() : "";
    const accessWord = accessInput ? accessInput.value : "";
    const alternateAccessWord = alternateInput ? alternateInput.value : "";

    if (!setupToken) {
      authMessage("Enter your one-time setup token.");
      if (setupTokenInput) setupTokenInput.focus();
      return;
    }
    if (!normalizeAccessWord(accessWord)) {
      authMessage("Enter access word.");
      if (accessInput) accessInput.focus();
      return;
    }
    if (normalizeAccessWord(alternateAccessWord) &&
        normalizeAccessWord(alternateAccessWord) === normalizeAccessWord(accessWord)) {
      authMessage("Choose a different second access word.");
      if (alternateInput) alternateInput.focus();
      return;
    }

    button.disabled = true;
    button.querySelector("span").textContent = "Creating access…";
    authMessage("");
    try {
      const result = await request("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "setup",
          setupToken,
          accessWord,
          alternateAccessWord
        })
      });
      setupForm.reset();
      showStudio(result.user);
    } catch (error) {
      authMessage(error.message);
    } finally {
      button.disabled = false;
      button.querySelector("span").textContent = "Create owner access";
    }
  });

  document.getElementById("logout-button").addEventListener("click", async () => {
    try { await request("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "logout" }) }); }
    finally { loginForm.reset(); showAuth(false); }
  });

  function formatBytes(bytes) {
    if (!bytes) return "Not customized";
    return bytes >= 1024 * 1024 ? (bytes / (1024 * 1024)).toFixed(1) + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB";
  }
  function formatDate(value) {
    if (!value) return "Using built-in image";
    const date = new Date(value);
    return "Saved " + new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" }).format(date);
  }

  function buildCard(definition, stored) {
    const card = document.createElement("article");
    card.className = "asset-card";
    const preview = document.createElement("div");
    preview.className = "asset-preview";
    preview.dataset.fit = definition.fit;
    const img = document.createElement("img");
    img.alt = stored && stored.altText ? stored.altText : definition.alt;
    img.decoding = "async";
    img.src = stored ? stored.url : (fallbacks[definition.key] || "");
    if (!img.src) img.hidden = true;
    const placeholder = document.createElement("span");
    placeholder.className = "preview-placeholder";
    placeholder.textContent = definition.key === "loader-logo" ? "FI" : "✳";
    if (!stored && !fallbacks[definition.key]) preview.appendChild(placeholder);
    preview.appendChild(img);
    const state = document.createElement("span");
    state.className = "asset-state" + (stored ? " custom" : "");
    state.textContent = stored ? "CUSTOM IMAGE" : "BUILT-IN IMAGE";
    preview.appendChild(state);

    const details = document.createElement("div");
    details.className = "asset-details";
    details.innerHTML = '<div class="asset-title-row"><h3></h3><span class="asset-format"></span></div><p class="asset-note"></p>';
    details.querySelector("h3").textContent = definition.title;
    details.querySelector(".asset-format").textContent = stored ? stored.contentType.replace("image/", "").toUpperCase() : "DEFAULT";
    details.querySelector(".asset-note").textContent = definition.note;

    const altLabel = document.createElement("label");
    altLabel.className = "alt-label";
    altLabel.appendChild(document.createTextNode("IMAGE DESCRIPTION"));
    const altInput = document.createElement("input");
    altInput.type = "text";
    altInput.maxLength = 220;
    altInput.value = stored ? stored.altText : definition.alt;
    altInput.placeholder = "Describe this image";
    altLabel.appendChild(altInput);

    const input = document.createElement("input");
    input.className = "asset-file";
    input.type = "file";
    input.accept = "image/jpeg,image/png,image/webp,image/avif";
    input.setAttribute("aria-label", "Choose " + definition.title);
    const actions = document.createElement("div");
    actions.className = "asset-actions";
    const choose = document.createElement("button");
    choose.type = "button";
    choose.innerHTML = icon("image") + "<span>Choose image</span>";
    choose.addEventListener("click", () => input.click());
    const save = document.createElement("button");
    save.type = "button";
    save.className = "save-button";
    save.innerHTML = icon("check") + "<span>Save image</span>";
    save.disabled = true;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.innerHTML = icon("trash") + "<span>Reset</span>";
    remove.hidden = !stored;

    let selectedFile = null;
    let previewUrl = null;
    input.addEventListener("change", () => {
      selectedFile = input.files && input.files[0] ? input.files[0] : null;
      if (!selectedFile) return;
      if (!selectedFile.type.startsWith("image/")) {
        studioMessage("Choose a valid image file.");
        selectedFile = null;
        save.disabled = true;
        return;
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(selectedFile);
      img.src = previewUrl;
      img.hidden = false;
      placeholder.hidden = true;
      state.textContent = "READY TO SAVE";
      state.classList.add("custom");
      save.disabled = false;
      details.querySelector(".asset-format").textContent = "NEW IMAGE";
    });

    save.addEventListener("click", async () => {
      if (!selectedFile) return;
      save.disabled = true;
      save.querySelector("span").textContent = "Saving…";
      try {
        const optimized = await optimizeImage(selectedFile);
        const base64 = await toBase64(optimized.blob);
        await request("/api/assets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            assetKey: definition.key,
            fileName: selectedFile.name,
            contentType: optimized.blob.type || "image/png",
            base64,
            altText: altInput.value || definition.alt
          })
        });
        studioMessage(definition.title + " saved to the portfolio database.");
        await loadAssets();
      } catch (error) {
        studioMessage(error.message || "The image could not be saved.");
        save.disabled = false;
      } finally {
        save.querySelector("span").textContent = "Save image";
      }
    });

    remove.addEventListener("click", async () => {
      if (!stored) return;
      remove.disabled = true;
      try {
        await request("/api/assets", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ assetKey: definition.key })
        });
        studioMessage("Built-in " + definition.title.toLowerCase() + " restored.");
        await loadAssets();
      } catch (error) {
        studioMessage(error.message || "The image could not be reset.");
        remove.disabled = false;
      }
    });

    actions.append(choose, remove, save);
    details.append(altLabel, input, actions);
    card.append(preview, details);
    return card;
  }

  async function optimizeImage(file) {
    const imageUrl = URL.createObjectURL(file);
    try {
      const image = await new Promise((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error("The selected image could not be opened."));
        element.src = imageUrl;
      });
      const scale = Math.min(1, 2000 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d", { alpha: true });
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      let quality = .86;
      let blob = await canvasToBlob(canvas, "image/webp", quality);
      while (blob.size > 2700000 && quality > .50) {
        quality -= .08;
        blob = await canvasToBlob(canvas, "image/webp", quality);
      }
      if (blob.size > 3000000) throw new Error("This image is too large after optimization. Choose a smaller image.");
      if (!["image/webp", "image/jpeg", "image/png", "image/avif"].includes(blob.type)) {
        throw new Error("Your browser could not optimize this image. Try another browser or a smaller file.");
      }
      return { blob };
    } finally {
      URL.revokeObjectURL(imageUrl);
    }
  }
  function canvasToBlob(canvas, type, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Image optimization failed.")), type, quality);
    });
  }
  function toBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
      reader.onerror = () => reject(new Error("The selected image could not be read."));
      reader.readAsDataURL(blob);
    });
  }

  async function loadAssets() {
    assetGrid.innerHTML = '<div class="loading-card"><span class="loading-spinner"></span>Loading image library</div>';
    try {
      const result = await request("/api/assets");
      const stored = new Map((result.assets || []).map((asset) => [asset.assetKey, asset]));
      assetGrid.replaceChildren();
      definitions.forEach((definition) => assetGrid.appendChild(buildCard(definition, stored.get(definition.key) || null)));
      document.getElementById("asset-count").textContent = String(definitions.length).padStart(2, "0");
    } catch (error) {
      assetGrid.innerHTML = '<div class="loading-card">The image library could not be loaded. Refresh the page and try again.</div>';
      studioMessage(error.message);
    }
  }

  function workshotVariant(entry, device) {
    if (!entry) return null;
    if (entry[device] && entry[device].url) return entry[device];
    const url = device === "mobile" ? entry.mobileUrl : entry.url;
    return url ? { url, source: entry.manual ? "admin-upload" : "capture" } : null;
  }

  function buildWorkshotCard(definition, entry) {
    const card = document.createElement("article");
    card.className = "workshot-card";
    const heading = document.createElement("div");
    heading.className = "workshot-card-heading";
    const title = document.createElement("h3");
    title.textContent = definition.title;
    const status = document.createElement("span");
    status.className = "workshot-status" + (entry && entry.manual ? " is-custom" : "");
    status.textContent = entry && entry.manual ? "CUSTOM CAPTURES" : "LIVE CAPTURES";
    heading.append(title, status);

    const previews = document.createElement("div");
    previews.className = "workshot-preview-grid";
    const deviceControls = [];

    ["desktop", "mobile"].forEach((device) => {
      const variant = workshotVariant(entry, device);
      const preview = document.createElement("div");
      preview.className = "workshot-preview " + (device === "desktop" ? "preview-desktop" : "preview-mobile");
      const label = document.createElement("span");
      label.className = "workshot-device-label";
      label.textContent = device === "desktop" ? "Laptop view" : "Phone view";
      const frame = document.createElement("div");
      frame.className = "workshot-preview-frame " + device;
      const image = document.createElement("img");
      image.alt = definition.alt + " — " + device + " preview";
      image.loading = "lazy";
      image.decoding = "async";
      image.hidden = !variant || !variant.url;
      if (variant && variant.url) image.src = variant.url;
      const empty = document.createElement("span");
      empty.className = "workshot-empty";
      empty.textContent = "No capture yet";
      empty.hidden = Boolean(variant && variant.url);
      frame.append(image, empty);
      preview.append(label, frame);

      const input = document.createElement("input");
      input.className = "workshot-file";
      input.type = "file";
      input.accept = "image/jpeg,image/png,image/webp,image/avif";
      input.setAttribute("aria-label", "Choose " + device + " screenshot for " + definition.title);
      const actions = document.createElement("div");
      actions.className = "workshot-device-actions";
      const choose = document.createElement("button");
      choose.type = "button";
      choose.className = "workshot-choose";
      choose.innerHTML = icon("image") + "<span>Replace image</span>";
      choose.addEventListener("click", () => input.click());
      const save = document.createElement("button");
      save.type = "button";
      save.className = "workshot-save";
      save.innerHTML = icon("check") + "<span>Save</span>";
      save.disabled = true;
      let selectedFile = null;
      let previewUrl = null;

      input.addEventListener("change", () => {
        selectedFile = input.files && input.files[0] ? input.files[0] : null;
        if (!selectedFile) return;
        if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(selectedFile.type)) {
          studioMessage("Choose a JPG, PNG, WebP or AVIF screenshot.");
          selectedFile = null;
          save.disabled = true;
          return;
        }
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = URL.createObjectURL(selectedFile);
        image.src = previewUrl;
        image.hidden = false;
        empty.hidden = true;
        save.disabled = false;
        status.textContent = "READY TO SAVE";
        status.classList.add("is-custom");
      });

      save.addEventListener("click", async () => {
        if (!selectedFile) return;
        save.disabled = true;
        save.querySelector("span").textContent = "Saving…";
        try {
          const optimized = await optimizeImage(selectedFile);
          const base64 = await toBase64(optimized.blob);
          await request("/api/workshots/manage", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              key: definition.key,
              device,
              fileName: selectedFile.name,
              contentType: optimized.blob.type || "image/webp",
              base64,
              altText: definition.alt + " screenshot — " + device
            })
          });
          if (previewUrl) URL.revokeObjectURL(previewUrl);
          studioMessage(definition.title + " " + device + " screenshot updated.");
          await loadWorkshots();
        } catch (error) {
          studioMessage(error.message || "The screenshot could not be saved.");
          save.disabled = false;
        } finally {
          save.querySelector("span").textContent = "Save";
        }
      });

      actions.append(choose, save);
      preview.append(input, actions);
      previews.appendChild(preview);
      deviceControls.push({ input, image, empty, previewUrl });
    });

    const footer = document.createElement("div");
    footer.className = "workshot-card-footer";
    const note = document.createElement("span");
    note.textContent = "Choose a preview to replace it. No image address is needed.";
    const restore = document.createElement("button");
    restore.type = "button";
    restore.className = "workshot-restore";
    restore.textContent = "Restore automatic captures";
    restore.hidden = !(entry && entry.manual);
    restore.addEventListener("click", async () => {
      restore.disabled = true;
      try {
        await request("/api/workshots/manage", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: definition.key })
        });
        studioMessage(definition.title + " restored to automatic captures.");
        await loadWorkshots();
      } catch (error) {
        studioMessage(error.message || "The original captures could not be restored.");
        restore.disabled = false;
      }
    });
    footer.append(note, restore);
    card.append(heading, previews, footer);
    return card;
  }

  async function loadWorkshots() {
    if (!workshotGrid) return;
    workshotGrid.innerHTML = '<div class="loading-card"><span class="loading-spinner"></span>Loading screenshot previews</div>';
    try {
      const result = await request("/api/workshots/manage");
      const screenshots = result.screenshots || {};
      workshotGrid.replaceChildren();
      workshotDefinitions.forEach((definition) => {
        workshotGrid.appendChild(buildWorkshotCard(definition, screenshots[definition.key] || null));
      });
    } catch (error) {
      workshotGrid.innerHTML = '<div class="loading-card">Screenshot previews could not be loaded. Sign in again and retry.</div>';
      studioMessage(error.message || "The screenshot library is unavailable.");
    }
  }


  function setActiveTab(tab) {
    const images = tab === "images";
    const content = tab === "content";
    const screenshots = tab === "workshots";
    const panels = {
      images: document.getElementById("images-panel"),
      content: document.getElementById("content-panel"),
      workshots: document.getElementById("workshots-panel")
    };
    const buttons = {
      images: document.getElementById("tab-images"),
      content: document.getElementById("tab-content"),
      workshots: document.getElementById("tab-workshots")
    };
    Object.keys(panels).forEach((key) => {
      panels[key].hidden = key !== tab;
      buttons[key].classList.toggle("active", key === tab);
      buttons[key].setAttribute("aria-selected", String(key === tab));
    });
    if (screenshots) loadWorkshots();
  }
  document.getElementById("tab-images").addEventListener("click", () => setActiveTab("images"));
  document.getElementById("tab-content").addEventListener("click", () => setActiveTab("content"));
  document.getElementById("tab-workshots").addEventListener("click", () => setActiveTab("workshots"));


  function renderContentFields(content) {
    const target = document.getElementById("content-fields");
    target.replaceChildren();
    contentGroups.forEach((group, groupIndex) => {
      const section = document.createElement("section");
      section.className = "content-group";
      section.style.setProperty("--group-index", String(groupIndex));
      const heading = document.createElement("div");
      heading.className = "content-group-heading";
      const title = document.createElement("h3");
      title.textContent = group.title;
      const description = document.createElement("p");
      description.textContent = group.description;
      heading.append(title, description);
      const grid = document.createElement("div");
      grid.className = "content-field-grid";

      group.fields.forEach((field) => {
        const wrapper = document.createElement("label");
        wrapper.className = "content-field" + (field.type === "textarea" ? " content-field-wide" : "");
        const label = document.createElement("span");
        label.className = "content-field-label";
        label.textContent = field.label;
        const input = document.createElement(field.type === "textarea" ? "textarea" : "input");
        input.name = field.key;
        input.id = "field-" + field.key;
        input.maxLength = field.key === "aboutParagraph1" ? 700 : field.type === "textarea" ? 520 : 240;
        if (field.type !== "textarea") input.type = field.type || "text";
        else input.rows = field.rows || 3;
        input.value = content[field.key] == null ? "" : String(content[field.key]);
        input.autocomplete = "off";
        if (field.type === "url") input.placeholder = "https://";
        if (field.type === "email") input.placeholder = "name@example.com";
        if (field.hint) {
          const hint = document.createElement("small");
          hint.className = "content-field-hint";
          hint.textContent = field.hint;
          wrapper.append(label, input, hint);
        } else {
          wrapper.append(label, input);
        }
        grid.appendChild(wrapper);
      });

      section.append(heading, grid);
      target.appendChild(section);
    });
  }

  async function loadContent() {
    const fields = document.getElementById("content-fields");
    fields.innerHTML = '<div class="loading-card"><span class="loading-spinner"></span>Loading portfolio content</div>';
    try {
      const result = await request("/api/content");
      renderContentFields(Object.assign({}, defaultContent, result.content || {}));
    } catch (error) {
      fields.innerHTML = '<div class="loading-card">Website text could not be loaded. Refresh the page and try again.</div>';
      studioMessage(error.message || "Portfolio content is unavailable.");
    }
  }

  function collectContent() {
    const values = {};
    contentGroups.forEach((group) => group.fields.forEach((field) => {
      const input = document.getElementById("field-" + field.key);
      values[field.key] = input ? input.value.trim() : defaultContent[field.key];
    }));
    return values;
  }

  async function saveContent(values, fromReset) {
    const button = document.getElementById("save-content-button");
    const label = button.querySelector("span");
    button.disabled = true;
    label.textContent = "Saving…";
    try {
      const result = await request("/api/content", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: values || collectContent() })
      });
      renderContentFields(Object.assign({}, defaultContent, result.content || values || {}));
      studioMessage(fromReset ? "Default portfolio content restored." : "Website text and contact details saved.");
    } catch (error) {
      studioMessage(error.message || "Website content could not be saved.");
    } finally {
      button.disabled = false;
      label.textContent = "Save website content";
    }
  }

  document.getElementById("content-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    await saveContent(collectContent(), false);
  });

  document.getElementById("reset-content-button").addEventListener("click", async () => {
    const accepted = window.confirm("Restore all website text, contact details and social links to their original defaults?");
    if (!accepted) return;
    renderContentFields(defaultContent);
    await saveContent(defaultContent, true);
  });

  start();
})();