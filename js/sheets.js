import { CHECKOUT, CONTACT_EMAIL, PRICE_MONTHLY, PRICE_YEARLY, topicById } from "./config.js";
import { ideaById, searchIdeas } from "./content.js";
import { el, icon, prose } from "./dom.js";
import { emit, on } from "./actions.js";
import {
  addEarlyAccess,
  bumpOnce,
  createCollection,
  getState,
  isSaved,
  quickSave,
  remainingNew,
  setMembership,
  setReflection,
  toggleLike,
} from "./store.js";
import { rebalanceUpcoming, refreshCurrent } from "./feed.js";
import { pageUrl } from "./config.js";
import { speechAvailable, stopSpeech, toggleSpeak } from "./speech.js";

const stack = [];
let lastFocus = null;
let planChoice = "monthly";

function $(id) {
  return document.getElementById(id);
}

function toast(message) {
  const node = $("toast");
  node.textContent = message;
  node.hidden = false;
  window.clearTimeout(toast._t);
  toast._t = window.setTimeout(() => {
    node.hidden = true;
  }, 3200);
}

function lockBackground(locked) {
  document.getElementById("shell").inert = locked;
  document.getElementById("view-about").inert = locked;
  document.getElementById("view-pricing").inert = locked;
  document.body.classList.toggle("sheet-open", locked);
}

export function closeTop() {
  const sheet = stack.pop();
  if (!sheet) return;
  sheet.hidden = true;
  if (sheet.id === "sheet-deeper") stopSpeech();
  if (!stack.length) {
    $("backdrop").hidden = true;
    lockBackground(false);
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  } else {
    const next = stack[stack.length - 1];
    const focus = next.querySelector(".sheet-x") || next.querySelector("button, input, a");
    if (focus) focus.focus();
  }
}

function openSheet(sheet) {
  if (!stack.length) lastFocus = document.activeElement;
  stack.push(sheet);
  $("backdrop").hidden = false;
  sheet.hidden = false;
  lockBackground(true);
  const focus = sheet.querySelector("[data-autofocus]") || sheet.querySelector(".sheet-x");
  window.setTimeout(() => focus && focus.focus(), 30);
}

function trap(event) {
  const sheet = stack[stack.length - 1];
  if (!sheet || event.key !== "Tab") return;
  const nodes = [...sheet.querySelectorAll("a[href], button:not([disabled]), input:not([disabled]), textarea, select")]
    .filter((node) => !node.closest("[hidden]") && node.offsetParent !== null);
  if (!nodes.length) return;
  const first = nodes[0];
  const last = nodes[nodes.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function sourceLabel(idea) {
  const kinds = { talk: "Talk", podcast: "Podcast", paper: "Paper", book: "Book" };
  const kind = kinds[idea.source.type] || "Source";
  const year = idea.source.year ? ` · ${idea.source.year}` : "";
  return `${kind} · ${idea.source.author} · ${idea.source.title}${year}`;
}

function findLabel(idea) {
  if (idea.source.type === "talk") return "Watch the talk";
  if (idea.source.type === "podcast") return "Find the show";
  if (idea.source.type === "paper") return "Find the paper";
  return "Find the book";
}

let deeperIdea = null;

function fillDeeper(idea) {
  deeperIdea = idea;
  bumpOnce(idea, "deep", 2);
  $("deeper-kicker").textContent = topicById(idea.topic).label;
  $("deeper-title").textContent = idea.title;
  $("deeper-byline").textContent = sourceLabel(idea);
  prose($("deeper-explanation"), idea.explanation);
  const list = $("deeper-apply");
  list.replaceChildren();
  (idea.apply || []).forEach((step) => {
    const li = document.createElement("li");
    li.textContent = step;
    list.append(li);
  });
  prose($("deeper-caveats"), idea.caveats);
  prose($("deeper-idengap"), idea.idengap);
  const quiz = $("deeper-quiz");
  const on = getState().quizzes;
  quiz.hidden = !on;
  if (on) {
    $("deeper-reflect").textContent = idea.reflect || "";
    const box = $("reflect-text");
    box.value = getState().reflections[idea.id] || "";
  }
  const link = $("deeper-link");
  link.href = idea.source.url;
  link.textContent = findLabel(idea);
  $("sheet-deeper").dataset.topic = idea.topic;
  const listen = $("deeper-listen");
  listen.setAttribute("aria-pressed", "false");
  listen.textContent = "Listen to this note";
}

function deeperScript(idea) {
  const steps = (idea.apply || []).map((step, i) => `${i + 1}. ${step}`).join(" ");
  return `${idea.title}. ${idea.explanation} Try it today. ${steps} Where this stops. ${idea.caveats} The Idengap take. ${idea.idengap}`;
}

function fillSave(idea) {
  $("save-title").textContent = idea.title;
  const list = $("save-list");
  list.replaceChildren();
  getState().collections.forEach((collection) => {
    const id = `col-${collection.id}`;
    const input = el("input", { type: "checkbox", id, checked: collection.ideaIds.includes(idea.id) ? "checked" : null });
    input.checked = collection.ideaIds.includes(idea.id);
    input.addEventListener("change", () => {
      setMembership(collection.id, idea.id, input.checked);
      refreshCurrent();
    });
    const label = el("label", { class: "check-row", for: id }, [input, el("span", {}, [collection.name])]);
    list.append(label);
  });
  $("save-new").value = "";
  $("sheet-save").dataset.idea = idea.id;
}

function shareUrl(idea) {
  return pageUrl(`#/idea/${idea.slug}`);
}

async function nativeShare(idea) {
  const url = shareUrl(idea);
  const data = {
    title: `${idea.title} · IdenReel`,
    text: `${idea.hook}\n\n— ${idea.source.author}, ${idea.source.title}\n\nSwap your reels for IdenReel.`,
    url,
  };
  if (navigator.share) {
    try {
      await navigator.share(data);
      return "shared";
    } catch (error) {
      if (error && error.name === "AbortError") return "abort";
    }
  }
  return "sheet";
}

function openShareSheet(idea) {
  const url = shareUrl(idea);
  $("share-title").textContent = idea.title;
  $("share-url").textContent = url;
  $("sheet-share").dataset.url = url;
  openSheet($("sheet-share"));
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.append(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    area.remove();
    return ok;
  }
}

function openEarly(plan) {
  planChoice = plan;
  const price = plan === "yearly" ? `${PRICE_YEARLY} a year` : plan === "monthly" ? `${PRICE_MONTHLY} a month` : "either plan";
  $("early-plan").textContent = `You chose ${price}. GST is included. The renewal price is the same number. Nothing will be charged. Payments are not switched on.`;
  $("early-email").value = "";
  $("early-error").textContent = "";
  $("early-done").hidden = true;
  $("early-save").hidden = false;
  openSheet($("sheet-early"));
}

function openSearch() {
  $("search-input").value = "";
  $("search-results").replaceChildren();
  $("search-empty").hidden = true;
  openSheet($("sheet-search"));
  $("search-input").focus();
}

function renderSearch(query) {
  const results = $("search-results");
  results.replaceChildren();
  const found = searchIdeas(query);
  $("search-empty").hidden = found.length > 0 || query.trim().length < 2;
  if (query.trim().length < 2) {
    $("search-empty").hidden = false;
    $("search-empty").textContent = "Type at least two letters. Search looks at titles, authors, and the ideas.";
    return;
  }
  if (!found.length) {
    $("search-empty").hidden = false;
    $("search-empty").textContent = "Nothing matched. Try an author or a topic.";
    return;
  }
  const state = getState();
  found.forEach((idea) => {
    const unseen = !state.seen[idea.id];
    const blocked = unseen && remainingNew(state) <= 0;
    const li = el("li");
    const button = el("button", { type: "button", class: "result" });
    button.append(
      el("span", { class: "result-title" }, [idea.title]),
      el("span", { class: "result-meta" }, [
        `${topicById(idea.topic).label} · ${idea.source.author}`,
        blocked ? " · Tomorrow" : "",
      ]),
    );
    button.addEventListener("click", () => {
      closeTop();
      emit("open-idea", { id: idea.id, allowOver: false });
    });
    li.append(button);
    results.append(li);
  });
}

export function initSheets() {
  $("backdrop").addEventListener("click", closeTop);
  document.querySelectorAll("[data-close]").forEach((button) => {
    button.addEventListener("click", closeTop);
  });
  document.addEventListener("keydown", trap);

  $("reflect-text").addEventListener("input", () => {
    if (!deeperIdea) return;
    setReflection(deeperIdea.id, $("reflect-text").value);
  });

  $("deeper-listen").addEventListener("click", () => {
    if (!deeperIdea) return;
    if (!speechAvailable()) {
      toast("Listening isn't available in this browser.");
      return;
    }
    const started = toggleSpeak(deeperScript(deeperIdea), `deep:${deeperIdea.id}`, () => {
      $("deeper-listen").setAttribute("aria-pressed", "false");
      $("deeper-listen").textContent = "Listen to this note";
    });
    $("deeper-listen").setAttribute("aria-pressed", started ? "true" : "false");
    $("deeper-listen").textContent = started ? "Stop" : "Listen to this note";
    if (started) bumpOnce(deeperIdea, "listen", 1);
  });

  $("save-add").addEventListener("click", () => {
    const ideaId = $("sheet-save").dataset.idea;
    const created = createCollection($("save-new").value);
    if (!created) {
      $("save-error").textContent = "Give the collection a name.";
      return;
    }
    $("save-error").textContent = "";
    setMembership(created.id, ideaId, true);
    const idea = ideaById(ideaId);
    if (idea) fillSave(idea);
    emit("saved-changed");
    toast(`Added to ${created.name}`);
  });

  $("share-copy").addEventListener("click", async () => {
    const url = $("sheet-share").dataset.url || "";
    const ok = await copyText(url);
    toast(ok ? "Link copied" : "Copy the link from the box");
  });

  $("share-native").addEventListener("click", async () => {
    const url = $("sheet-share").dataset.url || "";
    if (!navigator.share) {
      toast("This browser doesn't have a share sheet. The link is copied instead if it can be.");
      await copyText(url);
      return;
    }
    try {
      await navigator.share({ title: "IdenReel", url, text: $("share-title").textContent });
    } catch (error) {
      if (!error || error.name !== "AbortError") toast("Share didn't complete. You can copy the link.");
    }
  });

  $("search-input").addEventListener("input", () => renderSearch($("search-input").value));

  $("early-save").addEventListener("click", () => {
    const email = $("early-email").value.trim();
    const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    if (!ok) {
      $("early-error").textContent = "That doesn't look like an email address.";
      $("early-email").setAttribute("aria-invalid", "true");
      return;
    }
    $("early-email").removeAttribute("aria-invalid");
    $("early-error").textContent = "";
    addEarlyAccess(email, planChoice);
    $("early-done").hidden = false;
    $("early-save").hidden = true;
    emit("early-changed");
  });

  const mailto = $("early-mailto");
  mailto.addEventListener("click", (event) => {
    const email = $("early-email").value.trim();
    const subject = encodeURIComponent("IdenReel early access");
    const body = encodeURIComponent(
      `Please add me to IdenReel early access.\nPlan: ${planChoice}\nEmail: ${email}\n\nThis message was created on my device. The app does not send it for me.`,
    );
    const address = CONTACT_EMAIL || "";
    mailto.href = `mailto:${address}?subject=${subject}&body=${body}`;
  });

  document.querySelectorAll("[data-plan]").forEach((button) => {
    button.addEventListener("click", () => {
      const plan = button.dataset.plan;
      const url = CHECKOUT[plan] || "";
      if (url) {
        window.location.assign(url);
        return;
      }
      openEarly(plan);
    });
  });

  on("deeper", (idea) => {
    fillDeeper(idea);
    openSheet($("sheet-deeper"));
  });
  on("save", (idea) => {
    const added = !isSaved(idea.id);
    if (added) quickSave(idea);
    fillSave(idea);
    refreshCurrent();
    emit("saved-changed");
    openSheet($("sheet-save"));
    if (added) toast("Saved on this device");
  });
  on("like", (idea) => {
    toggleLike(idea);
    refreshCurrent();
    rebalanceUpcoming();
  });
  on("share", async (idea) => {
    const result = await nativeShare(idea);
    if (result === "sheet") openShareSheet(idea);
  });
  on("listen", (idea) => {
    if (!speechAvailable()) {
      toast("Listening isn't available in this browser.");
      return;
    }
    const text = `${idea.title}. ${idea.hook} From ${idea.source.author}, ${idea.source.title}.`;
    const started = toggleSpeak(text, `card:${idea.id}`, () => {
      const button = document.querySelector('#slot-current [data-act="listen"]');
      if (button) button.setAttribute("aria-pressed", "false");
    });
    const button = document.querySelector('#slot-current [data-act="listen"]');
    if (button) button.setAttribute("aria-pressed", started ? "true" : "false");
    if (started) bumpOnce(idea, "listen", 1);
  });
  on("show-limit", ({ title }) => {
    $("limit-name").textContent = title
      ? `“${title}” is still in the library. It isn't hidden behind an ad.`
      : "The rest of the library is still there.";
    openSheet($("sheet-limit"));
  });
  on("close-sheet", closeTop);
  on("open-search", openSearch);

  const portal = $("portal-link");
  if (portal) {
    if (CHECKOUT.portal) {
      portal.href = CHECKOUT.portal;
      portal.hidden = false;
    } else portal.hidden = true;
  }
}

export { toast };
