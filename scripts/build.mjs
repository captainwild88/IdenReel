import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const site = path.join(root, "_site");
const include = [
  "index.html",
  "404.html",
  "manifest.webmanifest",
  "robots.txt",
  "sw.js",
  ".nojekyll",
  "css",
  "js",
  "data/ideas.json",
  "assets",
];

const raw = JSON.parse(await readFile(path.join(root, "data/ideas.json"), "utf8"));
const ideas = raw.ideas;
const topics = new Set(["habits", "mindset", "emotions", "relationships", "focus", "money", "persuasion", "self-control"]);
const types = new Set(["book", "talk", "podcast", "paper"]);
if (ideas.length < 80) throw new Error(`Need at least 80 ideas, found ${ideas.length}`);
const counts = {};
const slugs = new Set();
for (const idea of ideas) {
  for (const key of ["id", "slug", "topic", "title", "hook", "explanation", "caveats", "idengap", "reflect"]) {
    if (!idea[key] || typeof idea[key] !== "string") throw new Error(`${idea.id || "?"} missing ${key}`);
  }
  if (idea.id !== idea.slug) throw new Error(`${idea.id} slug mismatch`);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(idea.slug)) throw new Error(`bad slug ${idea.slug}`);
  if (slugs.has(idea.slug)) throw new Error(`duplicate ${idea.slug}`);
  slugs.add(idea.slug);
  if (!topics.has(idea.topic)) throw new Error(`bad topic ${idea.topic}`);
  counts[idea.topic] = (counts[idea.topic] || 0) + 1;
  if (!Array.isArray(idea.apply) || idea.apply.length < 3) throw new Error(`${idea.id} apply`);
  const hookWords = idea.hook.trim().split(/\s+/).length;
  if (hookWords < 40 || hookWords > 110) throw new Error(`${idea.id} hook words ${hookWords}`);
  if (idea.explanation.trim().split(/\s+/).length < 70) throw new Error(`${idea.id} explanation short`);
  if (!idea.source || !types.has(idea.source.type)) throw new Error(`${idea.id} source type`);
  for (const key of ["title", "author", "url"]) {
    if (!idea.source[key]) throw new Error(`${idea.id} source ${key}`);
  }
  if (!String(idea.source.url).startsWith("https://")) throw new Error(`${idea.id} url`);
  const blob = JSON.stringify(idea);
  if (/\d+(\.\d+)?\s*%/.test(blob)) throw new Error(`${idea.id} contains a percentage`);
  if (/lorem ipsum/i.test(blob)) throw new Error(`${idea.id} placeholder`);
}
for (const topic of topics) {
  if ((counts[topic] || 0) < 8) throw new Error(`${topic} has only ${counts[topic] || 0}`);
}

const html = await readFile(path.join(root, "index.html"), "utf8");
for (const phrase of ["A$7.99", "A$59", "Renews at A$7.99", "Renews at A$59", "GST", "14-day", "3 days", "one tap"]) {
  if (!html.includes(phrase)) throw new Error(`Pricing page missing: ${phrase}`);
}
for (const banned of ["Deepstash", "Blinkist", "Headway", "Imprint"]) {
  if (html.includes(banned)) throw new Error(`Do not name ${banned} in the product copy`);
}
const config = await readFile(path.join(root, "js/config.js"), "utf8");
if (!config.includes('PRICE_MONTHLY = "A$7.99"') || !config.includes('PRICE_YEARLY = "A$59"')) {
  throw new Error("config prices drifted from the page");
}

await rm(site, { recursive: true, force: true });
await mkdir(site, { recursive: true });
for (const item of include) {
  await cp(path.join(root, item), path.join(site, item), { recursive: true });
}

const sw = await readFile(path.join(root, "sw.js"), "utf8");
const listed = [...sw.matchAll(/"(\.\/[^"]+)"/g)].map((match) => match[1].replace(/^\.\//, ""));
async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const rel = path.relative(site, path.join(dir, entry.name));
    if (entry.isDirectory()) files.push(...await walk(path.join(dir, entry.name)));
    else if (rel !== ".nojekyll") files.push(rel);
  }
  return files;
}
const shipped = (await walk(site)).sort();
const missing = shipped.filter((file) => !listed.includes(file));
const extra = listed.filter((file) => !shipped.includes(file));
if (missing.length || extra.length) {
  throw new Error(`Service worker file list is out of date.\nMissing: ${missing.join(", ")}\nExtra: ${extra.join(", ")}`);
}
const contentHash = createHash("sha256");
for (const file of shipped) contentHash.update(await readFile(path.join(site, file)));
const hash = contentHash.digest("hex").slice(0, 12);
const builtSw = sw.replace('const CACHE = "idenreel-v2";', `const CACHE = "idenreel-v2-${hash}";`);
await writeFile(path.join(site, "sw.js"), builtSw);
console.log(`Built _site with ${ideas.length} ideas, cache idenreel-v2-${hash}`);
