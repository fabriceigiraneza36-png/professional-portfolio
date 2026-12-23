"use strict";

const DEFAULT_CONTENT = Object.freeze({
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
});

const FIELD_LIMITS = Object.freeze({
  personName: 90, brandSubtitle: 48, availability: 110, heroEyebrow: 100,
  firstName: 45, heroRoleLine: 140, heroDescription: 520,
  primaryCtaLabel: 40, secondaryCtaLabel: 48, heroFooter: 100, heroFooterRegion: 70,
  locationLabel: 30, location: 90, portraitRole: 48, portraitBrand: 40,
  aboutEyebrow: 50, aboutTitleLead: 65, aboutTitleAccent: 45, aboutLead: 260,
  aboutParagraph1: 700, aboutParagraph2: 500, factRoleLabel: 24, factRoleValue: 70,
  factLocationLabel: 24, factLocationValue: 70, factInterestsLabel: 24, factInterestsValue: 90,
  aboutPrimaryCtaLabel: 45, aboutPrimaryCtaUrl: 240, aboutContactLabel: 45,
  aboutWhatsappLabel: 30, email: 160, whatsappNumber: 24,
  instagramUrl: 240, facebookUrl: 240, siteTitle: 120, siteDescription: 260
});

function cleanContent(input) {
  const source = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const cleaned = {};
  for (const key of Object.keys(DEFAULT_CONTENT)) {
    const raw = source[key] === undefined || source[key] === null ? DEFAULT_CONTENT[key] : source[key];
    cleaned[key] = String(raw).trim().slice(0, FIELD_LIMITS[key]);
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned.email)) {
    throw new Error("Enter a valid contact email address.");
  }

  cleaned.whatsappNumber = cleaned.whatsappNumber.replace(/\D/g, "");
  if (cleaned.whatsappNumber.length < 8 || cleaned.whatsappNumber.length > 15) {
    throw new Error("WhatsApp number must include its country code and contain 8–15 digits.");
  }

  for (const key of ["instagramUrl", "facebookUrl", "aboutPrimaryCtaUrl"]) {
    const value = cleaned[key];
    if (!value) continue;
    let url;
    try { url = new URL(value); } catch { throw new Error("Enter a valid HTTPS link for " + key + "."); }
    if (url.protocol !== "https:" || url.username || url.password) {
      throw new Error("Links must use HTTPS and cannot contain embedded credentials.");
    }
    cleaned[key] = url.toString();
  }

  if (!cleaned.personName || !cleaned.firstName || !cleaned.siteTitle) {
    throw new Error("Name, first name and site title cannot be empty.");
  }
  return cleaned;
}

module.exports = { DEFAULT_CONTENT, FIELD_LIMITS, cleanContent };