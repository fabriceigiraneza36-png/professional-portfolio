(() => {
  "use strict";

  const authView = document.getElementById("auth-view");
  const studioShell = document.getElementById("studio-shell");
  const loginForm = document.getElementById("login-form");
  const setupForm = document.getElementById("setup-form");
  const authTitle = document.getElementById("auth-title");
  const authCopy = document.getElementById("auth-copy");
  const authStatus = document.getElementById("auth-status");
  const assetGrid = document.getElementById("asset-grid");
  const studioStatus = document.getElementById("studio-status");
  const adminEmail = document.getElementById("admin-email");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const definitions = [
    { key: "hero-portrait", title: "Hero portrait", note: "Main profile photo on the homepage.", fit: "cover", alt: "Fabrice IGIRANEZA" },
    { key: "about-portrait", title: "About portrait", note: "Profile photo on the story/about screen.", fit: "cover", alt: "Portrait of Fabrice IGIRANEZA" },
    { key: "loader-logo", title: "Loader image", note: "The visual mark shown while the portfolio opens.", fit: "contain", alt: "Fabrice IGIRANEZA portfolio mark" },
    { key: "site-icon", title: "Site icon", note: "Browser tab and mobile home-screen icon.", fit: "contain", alt: "Fabrice IGIRANEZA" }
  ];
  const contentGroups = [
    {
      title: "Identity & homepage",
      description: "The name, first impression, headline, location and calls to action on your home screen.",
      fields: [
        { key: "personName", label: "Full name", type: "text" },
        { key: "firstName", label: "First name in the hero headline", type: "text" },
        { key: "brandSubtitle", label: "Header subtitle", type: "text" },
        { key: "availability", label: "Availability line", type: "text" },
        { key: "heroEyebrow", label: "Hero section eyebrow", type: "text" },
        { key: "heroRoleLine", label: "Professional role line", type: "text" },
        { key: "heroDescription", label: "Homepage introduction", type: "textarea", rows: 4 },
        { key: "primaryCtaLabel", label: "Primary button label", type: "text" },
        { key: "secondaryCtaLabel", label: "Story button label", type: "text" },
        { key: "locationLabel", label: "Location caption", type: "text" },
        { key: "location", label: "Location", type: "text" },
        { key: "portraitRole", label: "Portrait role label", type: "text" },
        { key: "portraitBrand", label: "Portrait brand label", type: "text" },
        { key: "heroFooter", label: "Homepage footer phrase", type: "text" },
        { key: "heroFooterRegion", label: "Homepage footer location", type: "text" }
      ]
    },
    {
      title: "Biography & about page",
      description: "Control the story, paragraphs, and the three profile details.",
      fields: [
        { key: "aboutEyebrow", label: "About section eyebrow", type: "text" },
        { key: "aboutTitleLead", label: "About headline", type: "text" },
        { key: "aboutTitleAccent", label: "Highlighted headline word", type: "text" },
        { key: "aboutLead", label: "Biography introduction", type: "textarea", rows: 3 },
        { key: "aboutParagraph1", label: "Biography paragraph one", type: "textarea", rows: 5 },
        { key: "aboutParagraph2", label: "Biography paragraph two", type: "textarea", rows: 4 },
        { key: "factRoleLabel", label: "Profile detail 1 label", type: "text" },
        { key: "factRoleValue", label: "Profile detail 1 value", type: "text" },
        { key: "factLocationLabel", label: "Profile detail 2 label", type: "text" },
        { key: "factLocationValue", label: "Profile detail 2 value", type: "text" },
        { key: "factInterestsLabel", label: "Profile detail 3 label", type: "text" },
        { key: "factInterestsValue", label: "Profile detail 3 value", type: "text" }
      ]
    },
    {
      title: "Contact & social links",
      description: "These values update the email, WhatsApp and social buttons across the public portfolio.",
      fields: [
        { key: "email", label: "Public contact email", type: "email" },
        { key: "whatsappNumber", label: "WhatsApp number with country code", type: "tel", hint: "Digits only; include the country code, for example 2507…" },
        { key: "instagramUrl", label: "Instagram profile URL", type: "url" },
        { key: "facebookUrl", label: "Facebook profile URL", type: "url" },
        { key: "aboutPrimaryCtaLabel", label: "About-page primary button", type: "text" },
        { key: "aboutPrimaryCtaUrl", label: "About-page primary button URL", type: "url" },
        { key: "aboutContactLabel", label: "Email contact button label", type: "text" },
        { key: "aboutWhatsappLabel", label: "WhatsApp contact button label", type: "text" }
      ]
    },
    {
      title: "Search & sharing",
      description: "The page title and description used by browsers and search previews.",
      fields: [
        { key: "siteTitle", label: "Website title", type: "text" },
        { key: "siteDescription", label: "Website description", type: "textarea", rows: 3 }
      ]
    }
  ];
  const defaultContent = {
    personName: "Fabrice IGIRANEZA",
    brandSubtitle: "PERSONAL PORTFOLIO",
    availability: "Open to meaningful connections",
    heroEyebrow: "ENTREPRENEURSHIP & DIGITAL INNOVATION",
    firstName: "Fabrice",
    heroRoleLine: "Entrepreneur · Founder of altuvera · Digital innovator",
    heroDescription: "I’m driven by curiosity, thoughtful ideas and the belief that technology can create meaningful experiences. I’m based in Kigali, Rwanda, and building with a perspective shaped by East Africa.",
    primaryCtaLabel: "Let’s connect",
    secondaryCtaLabel: "Discover my story",
    heroFooter: "Building with intention.",
    heroFooterRegion: "KIGALI · EAST AFRICA",
    locationLabel: "BASED IN",
    location: "Kigali, Rwanda",
    portraitRole: "FOUNDER & CEO",
    portraitBrand: "altuvera",
    aboutEyebrow: "A LITTLE ABOUT ME",
    aboutTitleLead: "Ideas deserve",
    aboutTitleAccent: "purpose.",
    aboutLead: "I’m Fabrice IGIRANEZA, an entrepreneur and digital innovator based in Kigali, Rwanda.",
    aboutParagraph1: "As the founder of altuvera, I’m focused on building a company and experiences shaped by curiosity, care and a commitment to doing things well. My interest in technology and design continues to influence how I approach problems, products and the people they serve.",
    aboutParagraph2: "I believe meaningful progress comes from clear thinking, consistent work and staying open to better possibilities.",
    factRoleLabel: "ROLE",
    factRoleValue: "Founder & CEO",
    factLocationLabel: "LOCATION",
    factLocationValue: "Kigali, Rwanda",
    factInterestsLabel: "INTERESTS",
    factInterestsValue: "Technology & innovation",
    aboutPrimaryCtaLabel: "Explore altuvera",
    aboutPrimaryCtaUrl: "https://www.altuverasafaris.com/",
    aboutContactLabel: "Get in touch",
    aboutWhatsappLabel: "WhatsApp",
    email: "fabriceigiraneza36@gmail.com",
    whatsappNumber: "250792352409",
    instagramUrl: "https://www.instagram.com/",
    facebookUrl: "https://www.facebook.com/",
    siteTitle: "Fabrice IGIRANEZA — Entrepreneur & Digital Innovator",
    siteDescription: "The professional portfolio of Fabrice IGIRANEZA, entrepreneur, digital innovator and founder of altuvera. Based in Kigali, Rwanda."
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
  function showAuth(setup) {
    authView.hidden = false;
    studioShell.hidden = true;
    loginForm.hidden = setup;
    setupForm.hidden = !setup;
    authTitle.textContent = setup ? "Set up your studio." : "Welcome back.";
    authCopy.textContent = setup
      ? "Create the private owner account that controls the images on your portfolio."
      : "Sign in to manage the images that appear across your portfolio.";
    authMessage("");
  }
  function showStudio(user) {
    authView.hidden = true;
    studioShell.hidden = false;
    adminEmail.textContent = user && user.email ? user.email : "Administrator";
    document.getElementById("studio-year").textContent = String(new Date().getFullYear());
    loadAssets();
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
    const form = new FormData(loginForm);
    button.disabled = true;
    button.querySelector("span").textContent = "Signing in…";
    authMessage("");
    try {
      const result = await request("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", email: form.get("email"), password: form.get("password") })
      });
      showStudio(result.user);
    } catch (error) {
      authMessage(error.message);
    } finally {
      button.disabled = false;
      button.querySelector("span").textContent = "Sign in to studio";
    }
  });

  setupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = setupForm.querySelector("button[type=submit]");
    const form = new FormData(setupForm);
    const password = String(form.get("password") || "");
    if (password !== String(form.get("confirmPassword") || "")) {
      authMessage("The passwords do not match.");
      return;
    }
    button.disabled = true;
    button.querySelector("span").textContent = "Creating account…";
    authMessage("");
    try {
      const result = await request("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "setup",
          setupToken: form.get("setupToken"),
          email: form.get("email"),
          password
        })
      });
      showStudio(result.user);
    } catch (error) {
      authMessage(error.message);
    } finally {
      button.disabled = false;
      button.querySelector("span").textContent = "Create administrator account";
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


  function setActiveTab(tab) {
    const images = tab === "images";
    const imagesPanel = document.getElementById("images-panel");
    const contentPanel = document.getElementById("content-panel");
    const imagesButton = document.getElementById("tab-images");
    const contentButton = document.getElementById("tab-content");
    imagesPanel.hidden = !images;
    contentPanel.hidden = images;
    imagesButton.classList.toggle("active", images);
    contentButton.classList.toggle("active", !images);
    imagesButton.setAttribute("aria-selected", String(images));
    contentButton.setAttribute("aria-selected", String(!images));
  }
  document.getElementById("tab-images").addEventListener("click", () => setActiveTab("images"));
  document.getElementById("tab-content").addEventListener("click", () => setActiveTab("content"));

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
        input.maxLength = field.key === "siteDescription" ? 260 :
          field.key === "aboutParagraph1" ? 700 : field.type === "textarea" ? 520 : 240;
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