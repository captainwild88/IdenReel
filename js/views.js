import { CHECKOUT, CONTACT_EMAIL, TOPICS, topicById } from "./config.js";
import { ideaById, ideaBySlug } from "./content.js";
import { el } from "./dom.js";
import { emit } from "./actions.js";
import {
  clearAll,
  clearEarlyAccess,
  deleteCollection,
  getState,
  streakCount,
  subscribe,
  update,
} from "./store.js";
import { FREE_DAILY } from "./config.js";

export function applyAppearance(state = getState()) {
  const root = document.documentElement;
  if (state.theme === "system") delete root.dataset.theme;
  else root.dataset.theme = state.theme;
  root.dataset.text = state.text || "md";
  if (state.motion === "reduce") root.dataset.motion = "reduce";
  else delete root.dataset.motion;
  const dark = root.dataset.theme === "dark"
    || (!root.dataset.theme && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    if (!meta.media) meta.setAttribute("content", dark ? "#13110F" : "#F4F0E7");
  });
}

export function renderChips(active) {
  const bar = document.getElementById("chips");
  bar.replaceChildren();
  const filters = [{ id: "foryou", short: "For you" }, { id: "all", short: "All" }, ...TOPICS];
  filters.forEach((topic) => {
    const button = el("button", {
      type: "button",
      class: "chip",
      "data-filter": topic.id,
      "aria-pressed": active === topic.id ? "true" : "false",
    }, [topic.short]);
    button.addEventListener("click", () => emit("filter", topic.id));
    bar.append(button);
  });
}

export function setDock(name) {
  document.querySelectorAll(".dock a").forEach((link) => {
    const on = link.dataset.nav === name;
    if (on) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

export function showPanel(name) {
  const feed = document.getElementById("view-feed");
  const saved = document.getElementById("view-saved");
  const settings = document.getElementById("view-settings");
  feed.hidden = name !== "feed";
  saved.hidden = name !== "saved";
  settings.hidden = name !== "settings";
  document.getElementById("chips").hidden = name !== "feed";
  if (name !== "feed") document.getElementById("feed-banner").hidden = true;
}

export function renderSaved() {
  const root = document.getElementById("saved-root");
  const state = getState();
  root.replaceChildren();
  root.append(el("h1", {}, ["Saved"]));
  root.append(el("p", { class: "lede" }, [
    "Collections stay on this device. Nothing is uploaded.",
  ]));

  const likedIds = Object.keys(state.likes);
  const blocks = [
    { id: "liked", name: "Liked", ideaIds: likedIds, virtual: true },
    ...state.collections,
  ];
  blocks.forEach((collection) => {
    const card = el("article", { class: "collection" });
    const head = el("div", { class: "collection-head" });
    const open = el("a", { href: `#/collection/${collection.id}`, class: "collection-link" }, [
      el("span", { class: "collection-name" }, [collection.name]),
      el("span", { class: "collection-count" }, [
        `${collection.ideaIds.length} ${collection.ideaIds.length === 1 ? "idea" : "ideas"}`,
      ]),
    ]);
    head.append(open);
    if (!collection.virtual && collection.id !== "saved") {
      const remove = el("button", { type: "button", class: "text-button" }, ["Delete"]);
      remove.addEventListener("click", () => {
        if (remove.dataset.confirm === "yes") {
          deleteCollection(collection.id);
          renderSaved();
        } else {
          remove.dataset.confirm = "yes";
          remove.textContent = "Confirm delete";
        }
      });
      head.append(remove);
    }
    card.append(head);
    if (!collection.ideaIds.length) {
      card.append(el("p", { class: "hint" }, [
        collection.id === "liked" ? "Hearts you tap show up here." : "Nothing in here yet.",
      ]));
    } else {
      const ul = el("ul", { class: "idea-list" });
      collection.ideaIds.slice(0, 8).forEach((id) => {
        const idea = ideaById(id);
        const li = el("li");
        li.append(el("a", { href: `#/idea/${idea ? idea.slug : id}` }, [idea ? idea.title : "Saved idea"]));
        ul.append(li);
      });
      card.append(ul);
      if (collection.ideaIds.length > 8) {
        card.append(el("p", { class: "hint" }, ["Open the collection to swipe the rest."]));
      }
    }
    root.append(card);
  });

  const form = el("form", { class: "inline-form" });
  const label = el("label", { for: "new-collection" }, ["New collection"]);
  const input = el("input", {
    id: "new-collection",
    type: "text",
    maxlength: "40",
    placeholder: "Name",
    autocomplete: "off",
  });
  const add = el("button", { type: "submit", class: "btn-secondary" }, ["Create"]);
  form.append(label, input, add);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    emit("create-collection", input.value);
    input.value = "";
  });
  root.append(form);
}

export function rememberIdeas() {
  /* Ideas live in the content module once loaded. */
}

export function renderSettings() {
  const state = getState();
  document.querySelectorAll('input[name="theme"]').forEach((input) => {
    input.checked = input.value === state.theme;
  });
  document.querySelectorAll('input[name="text"]').forEach((input) => {
    input.checked = input.value === state.text;
  });
  document.querySelectorAll('input[name="motion"]').forEach((input) => {
    input.checked = input.value === state.motion;
  });
  const streaks = document.getElementById("set-streaks");
  const quizzes = document.getElementById("set-quizzes");
  streaks.checked = Boolean(state.streaks);
  quizzes.checked = Boolean(state.quizzes);
  const streakLine = document.getElementById("streak-line");
  if (state.streaks) {
    const n = streakCount(state);
    streakLine.hidden = false;
    streakLine.textContent = n === 0
      ? "No days counted yet. Open an idea and today will count. Missing a day changes the number quietly. We don't announce it."
      : `Opened on ${n} ${n === 1 ? "day" : "days"} in a row. This stays in Settings.`;
  } else streakLine.hidden = true;

  const emails = document.getElementById("stored-emails");
  emails.replaceChildren();
  if (!state.earlyAccess.length) {
    emails.append(el("p", { class: "hint" }, ["No early-access email is stored on this device."]));
  } else {
    state.earlyAccess.forEach((entry) => {
      emails.append(el("p", {}, [`${entry.email} · ${entry.plan}`]));
    });
    const clear = el("button", { type: "button", class: "text-button" }, ["Remove saved emails"]);
    clear.addEventListener("click", () => {
      clearEarlyAccess();
      renderSettings();
    });
    emails.append(clear);
  }

  const offline = document.getElementById("offline-status");
  offline.textContent = "Checking whether a copy is saved for offline…";
  if ("serviceWorker" in navigator && "caches" in window) {
    caches.keys().then((keys) => {
      const ready = keys.some((key) => key.startsWith("idenreel"));
      offline.textContent = ready
        ? "A copy of IdenReel and the ideas is stored on this device. After this page has loaded once online, it can open again offline."
        : "Open IdenReel once while you are online. It will keep a copy for later. Offline is not a paid extra.";
    }).catch(() => {
      offline.textContent = "Offline storage isn't available in this browser.";
    });
  } else {
    offline.textContent = "This browser doesn't support the offline copy.";
  }

  const meter = document.getElementById("settings-meter");
  const n = Math.min(state.daily.ids.length, FREE_DAILY);
  meter.textContent = `${n} of ${FREE_DAILY} new ideas opened today. The count resets at midnight on this device. It is not stored on a server.`;

  const portal = document.getElementById("portal-link");
  if (portal) portal.hidden = !CHECKOUT.portal;
}

export function renderRail() {
  const state = getState();
  const meter = document.getElementById("rail-meter");
  if (!meter) return;
  const n = Math.min(state.daily.ids.length, FREE_DAILY);
  meter.textContent = `${n} of ${FREE_DAILY} new ideas today. Free, on this device.`;
  const streak = document.getElementById("rail-streak");
  if (!streak) return;
  if (state.streaks) {
    streak.hidden = false;
    streak.textContent = `Days in a row: ${streakCount(state)}. No reminders.`;
  } else streak.hidden = true;
}

export function fillPreview(ideas) {
  const slot = document.getElementById("preview-card");
  if (!slot || !ideas?.length) return;
  const idea = ideas.find((item) => item.id === "identity-votes") || ideas[0];
  const topic = topicById(idea.topic);
  slot.dataset.topic = idea.topic;
  slot.replaceChildren(
    el("p", { class: "kicker" }, [el("span", { class: "topic-name" }, [topic.label])]),
    el("h2", { class: "card-title preview-title" }, [idea.title]),
    el("p", { class: "card-hook" }, [idea.hook]),
    el("p", { class: "card-source" }, [`${idea.source.author} · ${idea.source.title}`]),
  );
}

export function initViews() {
  document.querySelectorAll('input[name="theme"]').forEach((input) => {
    input.addEventListener("change", () => {
      if (!input.checked) return;
      update((s) => { s.theme = input.value; });
      applyAppearance();
    });
  });
  document.querySelectorAll('input[name="text"]').forEach((input) => {
    input.addEventListener("change", () => {
      if (!input.checked) return;
      update((s) => { s.text = input.value; });
      applyAppearance();
    });
  });
  document.querySelectorAll('input[name="motion"]').forEach((input) => {
    input.addEventListener("change", () => {
      if (!input.checked) return;
      update((s) => { s.motion = input.value; });
      applyAppearance();
    });
  });
  document.getElementById("set-streaks").addEventListener("change", (event) => {
    update((s) => { s.streaks = event.target.checked; });
    renderSettings();
    renderRail();
  });
  document.getElementById("set-quizzes").addEventListener("change", (event) => {
    update((s) => { s.quizzes = event.target.checked; });
  });
  const clear = document.getElementById("clear-data");
  const confirm = document.getElementById("clear-data-confirm");
  clear.addEventListener("click", () => { confirm.hidden = false; });
  confirm.addEventListener("click", () => {
    clearAll();
    applyAppearance();
    confirm.hidden = true;
    window.location.hash = "#/";
    window.location.reload();
  });
  document.getElementById("open-search").addEventListener("click", () => emit("open-search"));
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (getState().theme === "system") applyAppearance();
  });
  if (CONTACT_EMAIL) {
    document.querySelectorAll("[data-contact]").forEach((link) => {
      link.href = `mailto:${CONTACT_EMAIL}`;
      link.hidden = false;
    });
  }
  subscribe(() => {
    renderRail();
  });
}

export function parseHash() {
  const raw = (location.hash || "#/").replace(/^#/, "") || "/";
  const parts = raw.split("/").filter(Boolean);
  if (!parts.length) return { name: "feed" };
  const [head, second] = parts;
  if (head === "about") return { name: "about" };
  if (head === "pricing") return { name: "pricing" };
  if (head === "saved") return { name: "saved" };
  if (head === "settings") return { name: "settings" };
  if (head === "idea" && second) return { name: "idea", slug: decodeURIComponent(second) };
  if (head === "collection" && second) return { name: "collection", id: decodeURIComponent(second) };
  return { name: "feed" };
}

export function ideaFromRoute(route) {
  if (route.name !== "idea") return null;
  return ideaBySlug(route.slug);
}
