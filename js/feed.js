import { FREE_DAILY, topicById } from "./config.js";
import { buildQueue, scoreIdea, startIndex } from "./queue.js";
import { allIdeas, ideaById } from "./content.js";
import {
  bumpOnce,
  getState,
  markOpenedDay,
  markSeen,
  noteSkip,
  remainingNew,
  todayKey,
  update,
} from "./store.js";
import { emit } from "./actions.js";
import { el, icon } from "./dom.js";
import { stopSpeech } from "./speech.js";

const TRACK_HOME = "translate3d(0,-33.3333%,0)";

let mode = { type: "discover", filter: "foryou" };
let queue = [];
let index = 0;
let animating = false;
let animToken = 0;
let engaged = false;
let dwellIdea = null;
let dwellStart = 0;
let drag = null;

const reel = () => document.getElementById("reel");
const track = () => document.getElementById("track");

export function motionReduced() {
  if (document.documentElement.dataset.motion === "reduce") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function feedMode() {
  return mode;
}

export function currentItem() {
  return queue[index] || null;
}

export function currentIdea() {
  const item = currentItem();
  if (!item || item.kind !== "idea") return null;
  return ideaById(item.id);
}

function seenMap() {
  return getState().seen;
}

function compose() {
  const state = getState();
  if (mode.type === "collection") {
    if (mode.id === "liked") {
      return Object.keys(state.likes)
        .map((id) => ideaById(id))
        .filter(Boolean)
        .map((idea) => ({ kind: "idea", id: idea.id }));
    }
    const collection = state.collections.find((c) => c.id === mode.id);
    if (!collection) return [{ kind: "end", filter: "collection" }];
    const items = collection.ideaIds
      .map((id) => ideaById(id))
      .filter(Boolean)
      .map((idea) => ({ kind: "idea", id: idea.id }));
    return items.length ? items : [{ kind: "end", filter: "collection", name: collection.name }];
  }
  return buildQueue({
    ideas: allIdeas(),
    seen: state.seen,
    todayIds: state.daily.ids,
    filter: mode.filter,
    scores: state.topicScores,
    seed: todayKey(),
    freeDaily: FREE_DAILY,
  });
}

export function startDiscover(filter = getState().filter || "foryou") {
  mode = { type: "discover", filter };
  update((s) => {
    s.filter = filter;
  });
  queue = compose();
  index = startIndex(queue, seenMap());
  paint();
  settle();
  syncChrome();
}

export function setFilter(filter) {
  stopSpeech();
  startDiscover(filter);
  const hash = location.hash || "";
  if (hash.startsWith("#/idea") || hash.startsWith("#/collection")) {
    replaceHash("#/");
  }
}

export function openCollection(id) {
  stopSpeech();
  mode = { type: "collection", id };
  queue = compose();
  index = 0;
  paint();
  settle();
  syncChrome();
}

export function openIdea(id, { allowOver = false } = {}) {
  const idea = ideaById(id);
  if (!idea) return false;
  const state = getState();
  const unseen = !state.seen[id];
  if (unseen && remainingNew(state) <= 0 && !allowOver) {
    emit("show-limit", { id, title: idea.title });
    return false;
  }
  stopSpeech();
  if (mode.type !== "discover") mode = { type: "discover", filter: state.filter || "foryou" };
  const existing = queue.findIndex((item) => item.kind === "idea" && item.id === id);
  if (existing >= 0 && mode.type === "discover" && document.getElementById("view-feed") && !document.getElementById("view-feed").hidden) {
    index = existing;
    paint();
    settle();
    syncChrome();
    return true;
  }
  const counted = Boolean(state.seen[id]) || state.daily.ids.includes(id);
  const todayIds = counted ? state.daily.ids : [...state.daily.ids, id];
  const rest = buildQueue({
    ideas: allIdeas(),
    seen: { ...state.seen, [id]: state.seen[id] || Date.now() },
    todayIds,
    filter: mode.filter,
    scores: state.topicScores,
    seed: todayKey(),
    freeDaily: FREE_DAILY,
  }).filter((item) => !(item.kind === "idea" && item.id === id));
  queue = [{ kind: "idea", id }, ...rest];
  index = 0;
  paint();
  settle();
  syncChrome();
  return true;
}

export function rebalanceUpcoming() {
  if (mode.type !== "discover" || mode.filter !== "foryou") return;
  const state = getState();
  const head = queue.slice(0, index + 1);
  const tailIdeas = queue
    .slice(index + 1)
    .filter((item) => item.kind === "idea")
    .map((item) => ideaById(item.id))
    .filter((idea) => idea && !state.seen[idea.id]);
  tailIdeas.sort((a, b) => scoreIdea(b, state.topicScores) - scoreIdea(a, state.topicScores));
  const terminal = queue.slice(index + 1).filter((item) => item.kind !== "idea");
  queue = [...head, ...tailIdeas.map((idea) => ({ kind: "idea", id: idea.id })), ...terminal];
  paint({ settle: false });
}

function replaceHash(hash) {
  const next = hash.startsWith("#") ? hash : `#${hash}`;
  if (location.hash === next) return;
  history.replaceState(null, "", `${location.pathname}${location.search}${next}`);
}

function syncHashToCard() {
  if (mode.type !== "discover") return;
  const route = (location.hash || "#/").replace(/^#/, "");
  const top = route.split("/").filter(Boolean)[0] || "";
  if (top && top !== "idea") return;
  const item = currentItem();
  if (!item || item.kind !== "idea") {
    replaceHash("#/");
    return;
  }
  const idea = ideaById(item.id);
  if (!idea) return;
  replaceHash(`#/idea/${idea.slug}`);
}

function syncChrome() {
  const banner = document.getElementById("feed-banner");
  const chips = document.getElementById("chips");
  if (mode.type === "collection") {
    chips.hidden = true;
    banner.hidden = false;
    const name = mode.id === "liked"
      ? "Liked"
      : (getState().collections.find((c) => c.id === mode.id)?.name || "Collection");
    banner.replaceChildren();
    const back = el("a", { href: "#/saved", class: "text-link" }, ["All saves"]);
    banner.append(back, document.createTextNode(` · ${name}`));
  } else {
    chips.hidden = false;
    banner.hidden = true;
  }
  document.querySelectorAll("[data-filter]").forEach((button) => {
    const on = mode.type === "discover" && button.dataset.filter === mode.filter;
    button.setAttribute("aria-pressed", on ? "true" : "false");
  });
  emit("chrome");
}

function meterText() {
  const state = getState();
  const n = Math.min(state.daily.ids.length, FREE_DAILY);
  return `${n} of ${FREE_DAILY} new ideas today`;
}

function paint({ settle: doSettle = false } = {}) {
  const slots = ["slot-prev", "slot-current", "slot-next"];
  const items = [queue[index - 1] || null, queue[index] || null, queue[index] ? queue[index] : null];
  items[0] = queue[index - 1] || null;
  items[1] = queue[index] || null;
  items[2] = queue[index + 1] || null;
  slots.forEach((id, i) => fillSlot(document.getElementById(id), items[i], id === "slot-current"));
  const node = track();
  node.style.transition = "none";
  node.style.transform = TRACK_HOME;
  if (doSettle) settle();
}

function fillSlot(slot, item, current) {
  slot.replaceChildren();
  slot.className = "card";
  delete slot.dataset.topic;
  slot.inert = !current;
  if (!current) slot.setAttribute("aria-hidden", "true");
  else slot.removeAttribute("aria-hidden");
  if (!item) {
    slot.classList.add("card-empty");
    return;
  }
  if (item.kind === "limit") {
    fillLimit(slot, current);
    return;
  }
  if (item.kind === "end") {
    fillEnd(slot, item, current);
    return;
  }
  const idea = ideaById(item.id);
  if (!idea) return;
  slot.dataset.topic = idea.topic;
  const topic = topicById(idea.topic);
  const state = getState();
  const kicker = el("p", { class: "kicker" }, [
    el("span", { class: "topic-name" }, [topic.label]),
    el("span", { class: "dot", "aria-hidden": "true" }, ["·"]),
    el("span", {}, [`About ${idea.readSeconds || 20} seconds`]),
  ]);
  const title = el("h1", { class: "card-title", id: current ? "card-title" : undefined }, [idea.title]);
  const hook = el("p", { class: "card-hook" }, [idea.hook]);
  const source = el("p", { class: "card-source" }, [
    `${idea.source.author} · ${idea.source.title}`,
  ]);
  const scroll = el("div", { class: "card-scroll" }, [kicker, title, hook, source]);
  const actions = el("div", { class: "card-actions" });
  actions.append(
    el("button", { type: "button", class: "btn-primary", "data-act": "deeper" }, ["Go deeper"]),
  );
  const row = el("div", { class: "icon-row" });
  row.append(
    iconButton("chevron-up", "Previous idea", "prev"),
    iconButton("heart", "Like this idea", "like", { pressed: Boolean(state.likes[idea.id]) }),
    iconButton("bookmark", "Save this idea", "save", { pressed: state.collections.some((c) => c.ideaIds.includes(idea.id)) }),
    iconButton("speaker", "Listen to this idea", "listen"),
    iconButton("share", "Share this idea", "share"),
    iconButton("chevron-down", "Next idea", "next"),
  );
  actions.append(row);
  const meter = el("p", { class: "meter" }, [meterText()]);
  slot.append(scroll, actions, meter);
  if (!current) return;
  slot.querySelectorAll("[data-act]").forEach((button) => {
    button.addEventListener("click", () => onAction(button.dataset.act, idea));
  });
}

function iconButton(name, label, act, { pressed = false } = {}) {
  const button = el("button", {
    type: "button",
    class: "icon-btn",
    "aria-label": label,
    "data-act": act,
  });
  if (act === "like" || act === "save") button.setAttribute("aria-pressed", pressed ? "true" : "false");
  button.append(icon(name));
  return button;
}

function fillLimit(slot, current) {
  slot.classList.add("card-limit");
  const title = el("h1", { class: "card-title", id: current ? "card-title" : undefined }, ["That's today's ten."]);
  const body = el("p", { class: "card-hook" }, [
    "The free plan is ten new ideas a day. It resets at midnight on this device. Ideas you've already opened, and anything you saved, stay available. No ad, no quiz, no card.",
  ]);
  const actions = el("div", { class: "stack-actions" });
  const revisit = el("button", { type: "button", class: "btn-primary", "data-act": "revisit" }, ["Revisit today's ideas"]);
  const plus = el("a", { class: "btn-secondary", href: "#/pricing" }, ["See Plus"]);
  const saved = el("a", { class: "btn-ghost", href: "#/saved" }, ["Saved"]);
  actions.append(revisit, plus, saved);
  const note = el("p", { class: "meter" }, [`${FREE_DAILY} of ${FREE_DAILY} new ideas today`]);
  slot.append(
    el("p", { class: "kicker" }, [el("span", { class: "topic-name" }, ["Free plan"])]),
    title,
    body,
    actions,
    note,
  );
  if (current) {
    revisit.addEventListener("click", () => {
      const first = queue.findIndex((item) => item.kind === "idea");
      if (first >= 0) {
        index = first;
        paint();
        settle();
      }
    });
  }
}

function fillEnd(slot, item, current) {
  slot.classList.add("card-end");
  const libraryDone = item.filter === "foryou" || item.filter === "all";
  const titleText = item.filter === "collection"
    ? (item.name ? `${item.name} is empty` : "Nothing saved yet")
    : libraryDone
      ? "You've opened the ideas on this device."
      : "Nothing new in this topic today.";
  const bodyText = item.filter === "collection"
    ? "Save an idea from the feed and it will wait here."
    : libraryDone
      ? "When new cards are added, they show up in this feed. Your saves are still in Saved."
      : "You can switch topic, revisit what you've opened, or come back tomorrow for more new ones.";
  const back = item.filter === "collection"
    ? el("a", { class: "btn-primary", href: "#/saved" }, ["Back to saves"])
    : el("button", { type: "button", class: "btn-primary" }, ["Back to For you"]);
  if (current && item.filter !== "collection") back.addEventListener("click", () => setFilter("foryou"));
  slot.append(
    el("p", { class: "kicker" }, [el("span", { class: "topic-name" }, ["Library"])]),
    el("h1", { class: "card-title", id: current ? "card-title" : undefined }, [titleText]),
    el("p", { class: "card-hook" }, [bodyText]),
    el("div", { class: "stack-actions" }, [
      back,
      el("a", { class: "btn-secondary", href: "#/saved" }, ["Saved"]),
    ]),
  );
}

function onAction(act, idea) {
  engaged = true;
  if (act === "deeper") emit("deeper", idea);
  if (act === "like") {
    emit("like", idea);
    const button = document.querySelector('#slot-current [data-act="like"]');
    if (button) {
      button.classList.add("pop");
      button.addEventListener("animationend", () => button.classList.remove("pop"), { once: true });
    }
  }
  if (act === "save") emit("save", idea);
  if (act === "listen") emit("listen", idea);
  if (act === "share") emit("share", idea);
  if (act === "next") commit(1);
  if (act === "prev") commit(-1);
}

function announce() {
  const live = document.getElementById("live");
  const item = currentItem();
  if (!item) return;
  if (item.kind === "idea") {
    const idea = ideaById(item.id);
    if (idea) live.textContent = `${idea.title}. ${topicById(idea.topic).label}. ${meterText()}.`;
  } else if (item.kind === "limit") {
    live.textContent = "That's today's ten new ideas.";
  } else {
    live.textContent = "End of this list.";
  }
}

function feedShowing() {
  const view = document.getElementById("view-feed");
  return Boolean(view && !view.hidden && !document.body.classList.contains("is-editorial"));
}

export function resumeIfVisible() {
  if (feedShowing()) settle();
}

function settle() {
  const item = currentItem();
  engaged = false;
  stopDwell("nav");
  if (!item || !feedShowing()) return;
  if (mode.type === "collection") {
    markOpenedDay();
    announce();
    updateCoach();
    return;
  }
  if (item.kind === "idea") {
    markSeen(item.id);
    const idea = ideaById(item.id);
    dwellIdea = idea;
    dwellStart = performance.now();
    const meter = document.querySelector("#slot-current .meter");
    if (meter) meter.textContent = meterText();
  }
  syncHashToCard();
  announce();
  updateCoach();
  emit("chrome");
}

function stopDwell(reason) {
  if (!dwellIdea) return;
  const idea = dwellIdea;
  const ms = performance.now() - dwellStart;
  dwellIdea = null;
  if (reason === "skip" && ms < 1400 && !engaged) noteSkip(idea);
  else if (ms >= 8000) bumpOnce(idea, "dwell", 1);
}

function updateCoach() {
  const coach = document.getElementById("coach");
  const show = mode.type === "discover" && !getState().coachSeen && index === 0 && queue[0]?.kind === "idea";
  coach.hidden = !show;
  if (!show) return;
  const fine = window.matchMedia("(pointer: fine)").matches;
  coach.textContent = fine ? "Swipe up, or press the down arrow" : "Swipe up for the next idea";
}

export function dismissCoach() {
  update((s) => {
    s.coachSeen = true;
  });
  updateCoach();
}

export function commit(dir) {
  if (animating) return;
  if (dir > 0 && index >= queue.length - 1) {
    snapHome();
    return;
  }
  if (dir < 0 && index <= 0) {
    snapHome();
    return;
  }
  const reason = dir > 0 && !engaged ? "skip" : "nav";
  stopDwell(reason);
  engaged = false;
  stopSpeech();
  if (!getState().coachSeen) {
    update((s) => {
      s.coachSeen = true;
    });
  }
  if (motionReduced()) {
    index += dir;
    paint();
    settle();
    return;
  }
  animating = true;
  const token = ++animToken;
  const node = track();
  node.style.transition = "transform 280ms cubic-bezier(.2,.75,.2,1)";
  node.style.transform = dir > 0 ? "translate3d(0,-66.6667%,0)" : "translate3d(0,0,0)";
  const finish = () => {
    if (token !== animToken) return;
    animToken += 1;
    index += dir;
    paint();
    animating = false;
    settle();
  };
  const onEnd = (event) => {
    if (event.target !== node || event.propertyName !== "transform") return;
    node.removeEventListener("transitionend", onEnd);
    finish();
  };
  node.addEventListener("transitionend", onEnd);
  window.setTimeout(() => {
    node.removeEventListener("transitionend", onEnd);
    finish();
  }, 360);
}

function snapHome() {
  const node = track();
  if (motionReduced()) {
    node.style.transition = "none";
    node.style.transform = TRACK_HOME;
    return;
  }
  node.style.transition = "transform 220ms cubic-bezier(.2,.75,.2,1)";
  node.style.transform = TRACK_HOME;
}

function feedInteractive() {
  const view = document.getElementById("view-feed");
  return view && !view.hidden && !document.body.classList.contains("is-editorial");
}

function onPointerDown(event) {
  if (!feedInteractive() || animating) return;
  if (event.target.closest("button, a, input, textarea, label")) return;
  drag = {
    id: event.pointerId,
    y: event.clientY,
    lastY: event.clientY,
    lastT: performance.now(),
    dy: 0,
    v: 0,
  };
  track().style.transition = "none";
  try { reel().setPointerCapture(event.pointerId); } catch { /* ignore */ }
}

function onPointerMove(event) {
  if (!drag || event.pointerId !== drag.id) return;
  const now = performance.now();
  const dt = now - drag.lastT;
  const dy = event.clientY - drag.y;
  if (dt > 0) drag.v = (event.clientY - drag.lastY) / dt;
  drag.lastY = event.clientY;
  drag.lastT = now;
  let shown = dy;
  const atStart = index <= 0 && shown > 0;
  const atEnd = index >= queue.length - 1 && shown < 0;
  if (atStart || atEnd) shown *= 0.28;
  drag.dy = shown;
  track().style.transform = `translate3d(0, calc(-33.3333% + ${shown}px), 0)`;
}

function onPointerUp(event) {
  if (!drag || event.pointerId !== drag.id) return;
  const { dy, v } = drag;
  drag = null;
  const height = reel().clientHeight || 1;
  let dir = 0;
  if (dy < -height * 0.16 || v < -0.55) dir = 1;
  else if (dy > height * 0.16 || v > 0.55) dir = -1;
  if (dir === 0) snapHome();
  else commit(dir);
}

let wheelLock = 0;
function onWheel(event) {
  if (!feedInteractive()) return;
  event.preventDefault();
  if (document.querySelector(".sheet:not([hidden])")) return;
  const now = Date.now();
  if (now < wheelLock) return;
  if (Math.abs(event.deltaY) < 16) return;
  wheelLock = now + 480;
  commit(event.deltaY > 0 ? 1 : -1);
}

export function initFeed() {
  const node = reel();
  node.addEventListener("pointerdown", onPointerDown);
  node.addEventListener("pointermove", onPointerMove);
  node.addEventListener("pointerup", onPointerUp);
  node.addEventListener("pointercancel", onPointerUp);
  node.addEventListener("wheel", onWheel, { passive: false });
  document.getElementById("coach").addEventListener("click", dismissCoach);
  window.addEventListener("keydown", (event) => {
    const tag = event.target && event.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (document.querySelector(".sheet:not([hidden])")) {
      if (event.key === "Escape") {
        event.preventDefault();
        emit("close-sheet");
      }
      return;
    }
    if (!feedInteractive()) return;
    if (event.key === "ArrowDown" || event.key === "PageDown") {
      event.preventDefault();
      commit(1);
    } else if (event.key === "ArrowUp" || event.key === "PageUp") {
      event.preventDefault();
      commit(-1);
    }
  });
}

export function showMessage(title, body) {
  const slot = document.getElementById("slot-current");
  slot.inert = false;
  slot.removeAttribute("aria-hidden");
  slot.className = "card";
  slot.replaceChildren(
    el("h1", { class: "card-title", id: "card-title" }, [title]),
    el("p", { class: "card-hook" }, [body]),
    el("button", { type: "button", class: "btn-primary", id: "retry-load" }, ["Try again"]),
  );
}

export function refreshCurrent() {
  paint();
}
