import { asset, topicById } from "./config.js";

let ideas = [];
let byId = new Map();
let bySlug = new Map();

function fetchWithTimeout(url, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(url, { cache: "default", signal: controller.signal }).finally(() => clearTimeout(timer));
}

async function readIdeasResponse(response) {
  const type = (response.headers.get("content-type") || "").toLowerCase();
  if (!response.ok || !type.includes("json")) {
    throw new Error(`Ideas response was not JSON (${response.status})`);
  }
  const data = await response.json();
  const list = Array.isArray(data) ? data : data.ideas;
  if (!Array.isArray(list)) throw new Error("Ideas file is not a list");
  return list;
}

export async function loadIdeas() {
  const url = asset("data/ideas.json");
  let list;
  try {
    list = await readIdeasResponse(await fetchWithTimeout(url, 8000));
  } catch {
    const fresh = new URL(url);
    fresh.searchParams.set("idenreel-fresh", String(Date.now()));
    list = await readIdeasResponse(await fetchWithTimeout(fresh.toString(), 8000));
  }
  ideas = list;
  byId = new Map(ideas.map((idea) => [idea.id, idea]));
  bySlug = new Map(ideas.map((idea) => [idea.slug, idea]));
  return ideas;
}

export function allIdeas() {
  return ideas;
}

export function ideaById(id) {
  return byId.get(id) || null;
}

export function ideaBySlug(slug) {
  return bySlug.get(slug) || null;
}

export function searchIdeas(query) {
  const needle = query.trim().toLowerCase();
  if (needle.length < 2) return [];
  return ideas
    .filter((idea) => {
      const topic = topicById(idea.topic).label;
      const blob = [
        idea.title,
        idea.hook,
        idea.explanation,
        idea.caveats,
        idea.idengap,
        idea.source?.author,
        idea.source?.title,
        topic,
      ]
        .join("\n")
        .toLowerCase();
      return blob.includes(needle);
    })
    .slice(0, 40);
}
