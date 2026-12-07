import { asset, topicById } from "./config.js";

let ideas = [];
let byId = new Map();
let bySlug = new Map();

export async function loadIdeas() {
  const response = await fetch(asset("data/ideas.json"), { cache: "no-cache" });
  if (!response.ok) throw new Error(`Ideas failed to load (${response.status})`);
  const data = await response.json();
  ideas = Array.isArray(data) ? data : data.ideas;
  if (!Array.isArray(ideas)) throw new Error("Ideas file is not a list");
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
