import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdir, cp, rm } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const preview = "/tmp/iden-preview";
const shots = path.join(root, "test-results");
const base = "http://127.0.0.1:8765/IdenReel/";

await rm(preview, { recursive: true, force: true });
await mkdir(path.join(preview, "IdenReel"), { recursive: true });
await mkdir(shots, { recursive: true });
await cp(path.join(root, "_site"), path.join(preview, "IdenReel"), { recursive: true });

const server = spawn("python3", ["-m", "http.server", "8765", "--bind", "127.0.0.1", "--directory", preview], {
  stdio: "ignore",
});
await new Promise((resolve) => setTimeout(resolve, 400));

const browser = await chromium.launch({ headless: true });
const failures = [];
function check(name, ok, detail = "") {
  if (!ok) failures.push(`${name}${detail ? `: ${detail}` : ""}`);
  else console.log("ok", name);
}

async function fresh(viewport, options = {}) {
  const context = await browser.newContext({
    viewport,
    reducedMotion: options.reducedMotion || "reduce",
    colorScheme: options.colorScheme || "dark",
    serviceWorkers: "allow",
  });
  const page = await context.newPage();
  const external = [];
  const errors = [];
  page.on("request", (request) => {
    const host = new URL(request.url()).hostname;
    if (host !== "127.0.0.1" && host !== "localhost") external.push(request.url());
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (error) => errors.push(String(error)));
  return { context, page, external, errors };
}

try {
  const mobile = await fresh({ width: 390, height: 844 });
  await mobile.page.goto(base, { waitUntil: "networkidle" });
  await mobile.page.waitForSelector("#slot-current .card-title");
  const firstTitle = (await mobile.page.locator("#slot-current .card-title").innerText()).trim();
  check("feed shows a card without a signup wall", firstTitle.length > 0 && !/sign up|create an account|quiz/i.test(await mobile.page.locator("body").innerText()));
  check("no external requests", mobile.external.length === 0, mobile.external.join(" "));

  await mobile.page.keyboard.press("ArrowDown");
  await mobile.page.waitForFunction((title) => document.querySelector("#slot-current .card-title")?.textContent?.trim() !== title, firstTitle);
  const secondTitle = (await mobile.page.locator("#slot-current .card-title").innerText()).trim();
  check("arrow key moves to the next idea", secondTitle !== firstTitle, `${firstTitle} -> ${secondTitle}`);

  const titleBox = await mobile.page.locator("#slot-current .card-title").boundingBox();
  await mobile.page.mouse.move(titleBox.x + titleBox.width / 2, titleBox.y + 30);
  await mobile.page.mouse.down();
  await mobile.page.mouse.move(titleBox.x + titleBox.width / 2, Math.max(8, titleBox.y - 220), { steps: 12 });
  await mobile.page.mouse.up();
  await mobile.page.waitForTimeout(400);
  const thirdTitle = (await mobile.page.locator("#slot-current .card-title").innerText()).trim();
  check("drag swipe moves forward", thirdTitle !== secondTitle, `${secondTitle} -> ${thirdTitle}`);

  await mobile.page.screenshot({ path: path.join(shots, "phone-feed.png") });

  await mobile.page.getByRole("button", { name: "Go deeper" }).click();
  await mobile.page.waitForSelector("#sheet-deeper:not([hidden])");
  const deeper = await mobile.page.locator("#sheet-deeper").innerText();
  check("go deeper has the idea, the limit, and the Idengap take", /Where this stops/.test(deeper) && /The Idengap take/.test(deeper) && /Try it today/.test(deeper));
  check("go deeper names a source", (await mobile.page.locator("#deeper-byline").innerText()).length > 8);
  await mobile.page.screenshot({ path: path.join(shots, "phone-go-deeper.png") });
  await mobile.page.getByRole("button", { name: "Close" }).first().click();
  await mobile.page.waitForSelector("#sheet-deeper", { state: "hidden" });

  await mobile.page.getByRole("button", { name: "Save this idea" }).click();
  await mobile.page.waitForSelector("#sheet-save:not([hidden])");
  const savedTitle = (await mobile.page.locator("#slot-current .card-title").innerText()).trim();
  await mobile.page.getByRole("button", { name: "Close" }).first().click();
  await mobile.page.goto(`${base}#/saved`);
  await mobile.page.waitForTimeout(200);
  check("saved collection lists the idea", (await mobile.page.locator("#saved-root").innerText()).includes(savedTitle));

  await mobile.page.getByRole("button", { name: "Like this idea" }).click().catch(() => {});
  await mobile.page.goto(`${base}#/idea/habit-stacking`);
  await mobile.page.waitForFunction(() => /Tie the new habit/.test(document.querySelector("#slot-current .card-title")?.textContent || ""));
  check("share link opens that idea", /Tie the new habit/.test(await mobile.page.locator("#slot-current .card-title").innerText()));
  await mobile.page.getByRole("button", { name: "Share this idea" }).click();
  await mobile.page.waitForSelector("#sheet-share:not([hidden])");
  const shareUrl = await mobile.page.locator("#share-url").innerText();
  check("share sheet has a hash link", shareUrl.includes("#/idea/habit-stacking"), shareUrl);
  await mobile.page.getByRole("button", { name: "Close" }).first().click();

  await mobile.page.getByRole("button", { name: "Search ideas" }).click();
  await mobile.page.locator("#search-input").fill("marshmallow");
  await mobile.page.waitForSelector("#search-results button");
  check("search finds the marshmallow card", /marshmallow/i.test(await mobile.page.locator("#search-results").innerText()));
  await mobile.page.locator("#search-results button").first().click();
  await mobile.page.waitForFunction(() => /marshmallow/i.test(document.querySelector("#slot-current .card-title")?.textContent || ""));

  await mobile.page.evaluate(() => {
    window.__spoken = [];
    const synth = window.speechSynthesis;
    synth.cancel = () => {};
    synth.speak = (utterance) => {
      window.__spoken.push(utterance.text);
      utterance.onend?.();
    };
    Object.defineProperty(synth, "speaking", { get: () => false });
  });
  await mobile.page.getByRole("button", { name: "Listen to this idea" }).click();
  const spoken = await mobile.page.evaluate(() => window.__spoken || []);
  check("listen uses speech synthesis", spoken.length > 0 && /marshmallow/i.test(spoken[0] || ""), spoken[0] || "none");

  await mobile.page.goto(`${base}#/settings`);
  check("streaks off by default", !(await mobile.page.locator("#set-streaks").isChecked()));
  check("quizzes off by default", !(await mobile.page.locator("#set-quizzes").isChecked()));
  await mobile.page.locator("#set-quizzes").check();
  await mobile.page.goto(`${base}#/idea/habit-stacking`);
  await mobile.page.getByRole("button", { name: "Go deeper" }).click();
  check("quiz toggle reveals a reflection, not a test", await mobile.page.locator("#deeper-quiz").isVisible() && /Not a test/.test(await mobile.page.locator("#deeper-quiz").innerText()));
  await mobile.page.getByRole("button", { name: "Close" }).first().click();

  await mobile.page.goto(`${base}#/settings`);
  await mobile.page.locator('input[name="text"][value="xl"]').check();
  check("text size setting sticks", await mobile.page.evaluate(() => document.documentElement.dataset.text === "xl"));
  await mobile.page.locator('input[name="theme"][value="light"]').check();
  check("light theme sticks", await mobile.page.evaluate(() => document.documentElement.dataset.theme === "light"));

  await mobile.page.goto(`${base}#/pricing`);
  const pricing = await mobile.page.locator("#view-pricing").innerText();
  check("pricing shows both prices and the same renewal", /A\$7\.99/.test(pricing) && /Renews at A\$7\.99/.test(pricing) && /A\$59/.test(pricing) && /Renews at A\$59/.test(pricing) && /GST/.test(pricing) && /14-day/.test(pricing) && /3 days/.test(pricing) && /one tap/i.test(pricing));
  await mobile.page.getByRole("button", { name: "Join the early access list" }).first().click();
  const early = await mobile.page.locator("#sheet-early").innerText();
  check("early access does not charge", /does not charge|Nothing will be charged|nothing was charged|will not be charged|Nothing will be charged/i.test(early));
  await mobile.page.locator("#early-email").fill("brody@example.com");
  await mobile.page.getByRole("button", { name: "Save on this device" }).click();
  const stored = await mobile.page.evaluate(() => localStorage.getItem("idenreel.v1"));
  check("email stored only locally", stored.includes("brody@example.com"));

  await mobile.page.goto(`${base}#/about`);
  await mobile.page.waitForSelector(".display");
  const about = await mobile.page.locator("#view-about").innerText();
  check("about has the tagline and the why", /Swap your reels for/.test(about) && /Why we built this/.test(about));
  check("about does not name competitors", !/Deepstash|Blinkist|Headway|Imprint/.test(about));
  await mobile.page.screenshot({ path: path.join(shots, "phone-about.png"), fullPage: true });

  const cspErrors = mobile.errors.filter((line) => /content security policy|refused to/i.test(line));
  check("no CSP console errors", cspErrors.length === 0, cspErrors.join(" | "));
  const realErrors = mobile.errors.filter((line) => !/favicon|manifest/i.test(line));
  check("no page errors", realErrors.length === 0, realErrors.join(" | "));
  await mobile.context.close();

  const limit = await fresh({ width: 390, height: 844 });
  await limit.page.goto(base, { waitUntil: "networkidle" });
  await limit.page.waitForSelector("#slot-current .card-title");
  const seen = [];
  for (let i = 0; i < 10; i += 1) {
    seen.push((await limit.page.locator("#slot-current .card-title").innerText()).trim());
    await limit.page.keyboard.press("ArrowDown");
    await limit.page.waitForTimeout(40);
  }
  const limitText = await limit.page.locator("#slot-current").innerText();
  check("eleventh card is the daily limit", /That's today's ten/.test(limitText), limitText.slice(0, 80));
  check("ten distinct ideas before the limit", new Set(seen).size === 10, String(new Set(seen).size));
  await limit.page.reload({ waitUntil: "networkidle" });
  await limit.page.waitForSelector("#slot-current .card-title");
  check("limit persists after reload", /That's today's ten/.test(await limit.page.locator("#slot-current").innerText()));
  await limit.page.keyboard.press("ArrowUp");
  await limit.page.waitForTimeout(50);
  check("can revisit after the limit", !/That's today's ten/.test(await limit.page.locator("#slot-current .card-title").innerText()));
  await limit.context.close();

  const offline = await fresh({ width: 390, height: 844 });
  await offline.page.goto(base, { waitUntil: "networkidle" });
  await offline.page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15000 });
  const titleOnline = (await offline.page.locator("#slot-current .card-title").innerText()).trim();
  await offline.context.setOffline(true);
  await offline.page.reload({ waitUntil: "domcontentloaded" });
  await offline.page.waitForSelector("#slot-current .card-title", { timeout: 8000 });
  const titleOffline = (await offline.page.locator("#slot-current .card-title").innerText()).trim();
  check("offline reload still shows an idea", titleOffline.length > 3 && !/didn't load/i.test(titleOffline), titleOffline);
  check("offline card is real content", titleOffline !== "Loading ideas");
  await offline.context.close();

  const desktop = await fresh({ width: 1280, height: 800 }, { colorScheme: "light" });
  await desktop.page.goto(`${base}#/about`, { waitUntil: "networkidle" });
  await desktop.page.screenshot({ path: path.join(shots, "desktop-about.png"), fullPage: false });
  await desktop.page.goto(base, { waitUntil: "networkidle" });
  const railVisible = await desktop.page.locator(".rail").isVisible();
  check("desktop shows the side rail", railVisible);
  const before = (await desktop.page.locator("#slot-current .card-title").innerText()).trim();
  const reelBox = await desktop.page.locator("#reel").boundingBox();
  await desktop.page.mouse.move(reelBox.x + reelBox.width / 2, reelBox.y + reelBox.height / 2);
  await desktop.page.mouse.wheel(0, 400);
  await desktop.page.waitForTimeout(200);
  const after = (await desktop.page.locator("#slot-current .card-title").innerText()).trim();
  check("desktop wheel moves the feed", before !== after, `${before} -> ${after}`);
  await desktop.page.screenshot({ path: path.join(shots, "desktop-feed.png") });
  await desktop.context.close();

  const narrow = await fresh({ width: 375, height: 667 });
  await narrow.page.goto(base, { waitUntil: "networkidle" });
  await narrow.page.evaluate(() => { document.documentElement.dataset.text = "xl"; });
  const goVisible = await narrow.page.getByRole("button", { name: "Go deeper" }).isVisible();
  check("go deeper stays visible on a small phone", goVisible);
  await narrow.context.close();
} finally {
  await browser.close();
  server.kill();
}

if (failures.length) {
  console.error("FAILED");
  for (const failure of failures) console.error(" -", failure);
  process.exit(1);
}
console.log("e2e passed");
