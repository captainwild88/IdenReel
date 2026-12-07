/** IdenReel config. Prices here must match the words on the about and pricing pages. */

export const BRAND = {
  name: "IdenReel",
  parent: "Idengap",
  tagline: "Swap your reels for IdenReel.",
};

export const FREE_DAILY = 10;

export const PRICE_MONTHLY = "A$7.99";
export const PRICE_YEARLY = "A$59";

/**
 * Hosted checkout URLs. Leave blank until payments are ready.
 * Paste a Lemon Squeezy or Stripe Payment Link. Never paste a secret key.
 * When a URL is set, that button opens checkout instead of the early-access sheet.
 */
export const CHECKOUT = {
  monthly: "",
  yearly: "",
  portal: "",
};

/** Optional. When set, the about page can open a mail draft to this address. */
export const CONTACT_EMAIL = "";

export const TOPICS = [
  { id: "habits", label: "Habits", short: "Habits" },
  { id: "mindset", label: "Mindset", short: "Mindset" },
  { id: "emotions", label: "Emotions", short: "Emotions" },
  { id: "relationships", label: "Relationships", short: "Relationships" },
  { id: "focus", label: "Focus", short: "Focus" },
  { id: "money", label: "Money psychology", short: "Money" },
  { id: "persuasion", label: "Persuasion and influence", short: "Persuasion" },
  { id: "self-control", label: "Self-control", short: "Self-control" },
];

export function topicById(id) {
  return TOPICS.find((topic) => topic.id === id) || { id, label: id, short: id };
}

/** Directory URL for this page, with a trailing slash, on GitHub Pages or locally. */
export function siteBase() {
  const url = new URL(document.baseURI);
  if (!url.pathname.endsWith("/")) {
    const last = url.pathname.split("/").pop() || "";
    if (last.includes(".")) url.pathname = url.pathname.slice(0, url.pathname.lastIndexOf("/") + 1);
    else url.pathname += "/";
  }
  return url.toString();
}

export function asset(path) {
  return new URL(path, siteBase()).toString();
}

export function pageUrl(hash) {
  const url = new URL(siteBase());
  url.hash = hash.startsWith("#") ? hash.slice(1) : hash;
  return url.toString();
}
