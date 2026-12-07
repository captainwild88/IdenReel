import { FREE_DAILY } from "./config.js";

const KEY = "idenreel.v1";

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function defaultState() {
  return {
    version: 1,
    theme: "system",
    text: "md",
    motion: "system",
    streaks: false,
    quizzes: false,
    filter: "foryou",
    topicScores: {},
    likes: {},
    seen: {},
    deep: {},
    listened: {},
    dwelled: {},
    daily: { date: todayKey(), ids: [] },
    collections: [{ id: "saved", name: "Saved", ideaIds: [] }],
    openDays: [],
    earlyAccess: [],
    coachSeen: false,
    reflections: {},
  };
}

function normalise(parsed) {
  const base = defaultState();
  const state = { ...base, ...(parsed || {}) };
  state.topicScores = state.topicScores || {};
  state.likes = state.likes || {};
  state.seen = state.seen || {};
  state.deep = state.deep || {};
  state.listened = state.listened || {};
  state.dwelled = state.dwelled || {};
  state.reflections = state.reflections || {};
  state.openDays = Array.isArray(state.openDays) ? state.openDays : [];
  state.earlyAccess = Array.isArray(state.earlyAccess) ? state.earlyAccess : [];
  state.collections = Array.isArray(state.collections) && state.collections.length
    ? state.collections
    : base.collections;
  if (!state.collections.some((c) => c.id === "saved")) {
    state.collections.unshift({ id: "saved", name: "Saved", ideaIds: [] });
  }
  state.collections.forEach((c) => {
    c.ideaIds = Array.isArray(c.ideaIds) ? c.ideaIds : [];
  });
  const today = todayKey();
  if (!state.daily || state.daily.date !== today || !Array.isArray(state.daily.ids)) {
    state.daily = { date: today, ids: [] };
  }
  if (!["system", "light", "dark"].includes(state.theme)) state.theme = "system";
  if (!["sm", "md", "lg", "xl"].includes(state.text)) state.text = "md";
  if (!["system", "reduce"].includes(state.motion)) state.motion = "system";
  return state;
}

let state = null;
const listeners = new Set();

export function getState() {
  if (!state) state = loadFromDisk();
  return state;
}

function loadFromDisk() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    return normalise(JSON.parse(raw));
  } catch {
    return defaultState();
  }
}

export function persist() {
  localStorage.setItem(KEY, JSON.stringify(getState()));
  listeners.forEach((fn) => fn(getState()));
}

export function update(mutator) {
  mutator(getState());
  persist();
  return getState();
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function remainingNew(s = getState()) {
  const today = todayKey();
  if (!s.daily || s.daily.date !== today) return FREE_DAILY;
  return Math.max(0, FREE_DAILY - s.daily.ids.length);
}

/** First time an idea is shown, it counts toward today's ten. Revisiting does not. */
export function markSeen(id) {
  let counted = false;
  update((s) => {
    const today = todayKey();
    if (!s.daily || s.daily.date !== today) s.daily = { date: today, ids: [] };
    const first = !s.seen[id];
    s.seen[id] = Date.now();
    if (first) {
      s.daily.ids.push(id);
      counted = true;
    }
    if (!s.openDays.includes(today)) s.openDays.push(today);
  });
  return counted;
}

export function markOpenedDay() {
  update((s) => {
    const today = todayKey();
    if (!s.openDays.includes(today)) s.openDays.push(today);
  });
}

export function streakCount(s = getState()) {
  const days = new Set(s.openDays || []);
  const cursor = new Date();
  if (!days.has(todayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let n = 0;
  while (days.has(todayKey(cursor))) {
    n += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}

export function toggleLike(idea) {
  let liked = false;
  update((s) => {
    if (s.likes[idea.id]) {
      delete s.likes[idea.id];
      s.topicScores[idea.topic] = (s.topicScores[idea.topic] || 0) - 3;
      liked = false;
    } else {
      s.likes[idea.id] = true;
      s.topicScores[idea.topic] = (s.topicScores[idea.topic] || 0) + 3;
      liked = true;
    }
  });
  return liked;
}

export function isSaved(id, s = getState()) {
  return s.collections.some((c) => c.ideaIds.includes(id));
}

export function quickSave(idea) {
  let added = false;
  update((s) => {
    const saved = s.collections.find((c) => c.id === "saved");
    if (!saved.ideaIds.includes(idea.id)) {
      saved.ideaIds.push(idea.id);
      added = true;
      if (!s.deep[`save:${idea.id}`]) {
        s.deep[`save:${idea.id}`] = true;
        s.topicScores[idea.topic] = (s.topicScores[idea.topic] || 0) + 2;
      }
    }
  });
  return added;
}

export function setMembership(collectionId, ideaId, present) {
  update((s) => {
    const collection = s.collections.find((c) => c.id === collectionId);
    if (!collection) return;
    const index = collection.ideaIds.indexOf(ideaId);
    if (present && index < 0) collection.ideaIds.push(ideaId);
    if (!present && index >= 0) collection.ideaIds.splice(index, 1);
  });
}

export function createCollection(name) {
  let created = null;
  update((s) => {
    const cleaned = name.trim().slice(0, 40);
    if (!cleaned) return;
    let id = cleaned.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "collection";
    if (id === "liked" || id === "saved") id = `${id}-list`;
    const base = id;
    let n = 2;
    while (s.collections.some((c) => c.id === id)) {
      id = `${base}-${n}`;
      n += 1;
    }
    created = { id, name: cleaned, ideaIds: [] };
    s.collections.push(created);
  });
  return created;
}

export function deleteCollection(id) {
  if (id === "saved") return;
  update((s) => {
    s.collections = s.collections.filter((c) => c.id !== id);
  });
}

export function addEarlyAccess(email, plan) {
  update((s) => {
    const key = email.toLowerCase();
    const existing = s.earlyAccess.find((entry) => entry.email.toLowerCase() === key);
    if (existing) {
      existing.plan = plan;
      existing.at = Date.now();
    } else {
      s.earlyAccess.push({ email, plan, at: Date.now() });
    }
  });
}

export function clearEarlyAccess() {
  update((s) => {
    s.earlyAccess = [];
  });
}

export function bumpOnce(idea, bucket, delta) {
  update((s) => {
    const key = `${bucket}:${idea.id}`;
    if (s.deep[key]) return;
    s.deep[key] = true;
    s.topicScores[idea.topic] = (s.topicScores[idea.topic] || 0) + delta;
    if (bucket === "listen") s.listened[idea.id] = true;
    if (bucket === "dwell") s.dwelled[idea.id] = true;
  });
}

export function noteSkip(idea) {
  update((s) => {
    s.topicScores[idea.topic] = (s.topicScores[idea.topic] || 0) - 1;
  });
}

export function setReflection(id, text) {
  update((s) => {
    if (text.trim()) s.reflections[id] = text.slice(0, 2000);
    else delete s.reflections[id];
  });
}

export function clearAll() {
  localStorage.removeItem(KEY);
  state = defaultState();
  persist();
}
