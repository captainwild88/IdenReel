import { asset } from "./config.js";
import { on } from "./actions.js";
import { loadIdeas, allIdeas } from "./content.js";
import { getState } from "./store.js";
import { createCollection } from "./store.js";
import {
  initFeed,
  openCollection,
  openIdea,
  resumeIfVisible,
  setFilter,
  showMessage,
  startDiscover,
} from "./feed.js";
import { initSheets, toast } from "./sheets.js";
import {
  applyAppearance,
  fillPreview,
  initViews,
  parseHash,
  rememberIdeas,
  renderChips,
  renderRail,
  renderSaved,
  renderSettings,
  setDock,
  showPanel,
} from "./views.js";

let booted = false;

function setEditorial(onEditorial) {
  document.body.classList.toggle("is-editorial", onEditorial);
  document.body.classList.toggle("is-app", !onEditorial);
  document.getElementById("shell").hidden = onEditorial;
  document.getElementById("view-about").hidden = !onEditorial || parseHash().name !== "about";
  document.getElementById("view-pricing").hidden = !onEditorial || parseHash().name !== "pricing";
}

function route() {
  const hash = parseHash();
  const editorial = hash.name === "about" || hash.name === "pricing";
  document.body.classList.toggle("is-editorial", editorial);
  document.body.classList.toggle("is-app", !editorial);
  document.getElementById("shell").hidden = editorial;
  document.getElementById("view-about").hidden = hash.name !== "about";
  document.getElementById("view-pricing").hidden = hash.name !== "pricing";

  if (hash.name === "about") {
    document.title = "IdenReel — Swap your reels for IdenReel";
    if (booted) fillPreview(allIdeas());
    window.scrollTo(0, 0);
    return;
  }
  if (hash.name === "pricing") {
    document.title = "Pricing — IdenReel";
    window.scrollTo(0, 0);
    return;
  }

  document.title = hash.name === "saved"
    ? "Saved — IdenReel"
    : hash.name === "settings"
      ? "Settings — IdenReel"
      : "IdenReel";

  if (hash.name === "saved") {
    showPanel("saved");
    renderSaved();
    setDock("saved");
    return;
  }
  if (hash.name === "settings") {
    showPanel("settings");
    renderSettings();
    setDock("settings");
    return;
  }
  if (hash.name === "collection") {
    showPanel("feed");
    setDock("saved");
    openCollection(hash.id);
    return;
  }
  showPanel("feed");
  setDock("feed");
  if (!booted) return;
  if (hash.name === "idea") {
    const list = allIdeas();
    const idea = list.find((item) => item.slug === hash.slug);
    if (!idea) {
      showMessage("That idea isn't here", "The link may be old. The feed is still available.");
      return;
    }
    openIdea(idea.id, { allowOver: true });
    return;
  }
  const state = getState();
  const onFeed = document.getElementById("view-feed") && !document.getElementById("view-feed").hidden;
  if (onFeed) {
    startDiscover(state.filter || "foryou");
    renderChips(state.filter || "foryou");
  }
}

function markBooted() {
  if (typeof window.__idenreelMarkBooted === "function") window.__idenreelMarkBooted();
  else window.__idenreelBooted = true;
}

function showLoadError(detail) {
  markBooted();
  showPanel("feed");
  showMessage(
    "The ideas didn't load",
    detail || "Check your connection and tap Retry. If this phone saved a copy while the site was down, Retry throws that copy away.",
  );
  const retry = document.getElementById("retry-load");
  if (retry && !retry.dataset.bound) {
    retry.dataset.bound = "yes";
    retry.addEventListener("click", () => {
      if (typeof window.__idenreelRecover === "function") window.__idenreelRecover();
      else window.location.reload();
    });
  }
}

async function boot() {
  const slow = window.setTimeout(() => {
    if (!booted) showLoadError("This is taking too long. The saved copy on this phone may be out of date.");
  }, 8000);
  try {
  applyAppearance(getState());
  initViews();
  initSheets();
  initFeed();
  renderChips(getState().filter || "foryou");
  renderSettings();
  renderRail();
  on("filter", (id) => {
    showPanel("feed");
    setDock("feed");
    setFilter(id);
    renderChips(id);
    if ((location.hash || "").startsWith("#/idea") || (location.hash || "").startsWith("#/collection") || (location.hash || "") === "#/saved") {
      /* setFilter already rewrites idea hashes */
    }
    if (location.hash.startsWith("#/saved") || location.hash.startsWith("#/settings") || location.hash.startsWith("#/collection")) {
      history.replaceState(null, "", `${location.pathname}${location.search}#/`);
    }
  });
  on("create-collection", (name) => {
    const created = createCollection(name);
    if (!created) {
      toast("Give the collection a short name.");
      return;
    }
    renderSaved();
    toast(`Created ${created.name}`);
  });
  on("saved-changed", () => {
    if (parseHash().name === "saved") renderSaved();
  });
  on("chrome", () => renderRail());
  on("early-changed", () => {
    if (parseHash().name === "settings") renderSettings();
  });
  on("open-idea", ({ id, allowOver }) => {
    showPanel("feed");
    setDock("feed");
    document.body.classList.remove("is-editorial");
    document.body.classList.add("is-app");
    document.getElementById("shell").hidden = false;
    const opened = openIdea(id, { allowOver: Boolean(allowOver) });
    if (opened) {
      const idea = allIdeas().find((item) => item.id === id);
      if (idea) history.replaceState(null, "", `${location.pathname}${location.search}#/idea/${idea.slug}`);
    }
  });

    const ideas = await loadIdeas();
    rememberIdeas(ideas);
    booted = true;
    markBooted();
    window.clearTimeout(slow);
    fillPreview(ideas);
    route();
    resumeIfVisible();
  } catch (error) {
    window.clearTimeout(slow);
    const timedOut = error && (error.name === "AbortError" || /timeout|abort/i.test(String(error.message || "")));
    showLoadError(timedOut
      ? "The ideas took too long to arrive. Retry fetches a fresh copy and skips the saved one."
      : "The ideas could not be read. Retry clears a saved copy from this phone and tries again.");
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register(asset("sw.js"), { updateViaCache: "none" })
      .then((registration) => registration.update())
      .catch(() => {});
  }
}

window.addEventListener("hashchange", () => {
  if (!booted && parseHash().name !== "about" && parseHash().name !== "pricing") return;
  route();
  if (booted) resumeIfVisible();
});

boot();
