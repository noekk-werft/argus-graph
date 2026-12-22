// Runs the real plugin in Chrome against a stand-in for Obsidian: npm run test:browser
// CHROME_PATH picks the browser, SHOTS=<folder> also saves screenshots.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";
import { chromium } from "playwright-core";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const links = {
  "Hub.md": { "Work/Plan.md": 1, "Work/Budget.md": 1, "Ideas/Garden.md": 1, "img/photo.png": 1 },
  "Work/Plan.md": { "Hub.md": 1, "Work/Tasks.md": 1, "Work/People.md": 1 },
  "Work/Tasks.md": { "Work/Deep.md": 1 },
  "Ideas/Garden.md": { "Ideas/Plants.md": 1 },
  "Journal/Today.md": { "Hub.md": 1 },
  "Alone.md": {},
};
let browser, page, js;
const errors = [];

before(async () => {
  const out = await esbuild.build({
    entryPoints: [here("page.js")], bundle: true, write: false, format: "iife", target: "es2022",
    alias: { obsidian: here("obsidian.js") },
  });
  js = out.outputFiles[0].text;
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
});
after(() => browser?.close());

async function open(settings = {}, { lang = "en", width = 420, context = {} } = {}) {
  await page?.context().close();
  errors.length = 0;
  page = await (await browser.newContext({ viewport: { width, height: 560 }, deviceScaleFactor: 2, ...context })).newPage();
  page.setDefaultTimeout(3000);
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.route("http://argus.test/**", (r) =>
    r.fulfill({ contentType: "text/html", body: `<style>body{margin:0;background:#1e1e1e;color:#ddd;font-family:sans-serif}${readFileSync(here("../../styles.css"), "utf8")}</style><div id="view"></div><textarea id="editor"></textarea>` })
  );
  await page.goto(`http://argus.test/?lang=${lang}`);
  await page.addScriptTag({ content: js });
  await page.evaluate(([l, s]) => window.start(l, { "Hub.md": { "Not yet": 1 } }, "Hub.md", s), [links, { spin: false, tilt: false, ...settings }]);
  await page.waitForTimeout(900);
}
const caption = () => page.textContent(".argus-caption");
const stars = () => page.evaluate(() => window.view.stars.map((s) => ({ path: s.path, depth: s.depth, ghost: !!s.ghost })));
const center = () => page.evaluate(() => window.view.center);
const log = (name) => page.evaluate((n) => window.log.filter((l) => l[0] === n), name);
const at = (path) =>
  page.evaluate((p) => {
    const s = window.view.stars.find((n) => n.path === p);
    const r = document.querySelector("canvas").getBoundingClientRect();
    return [r.left + (s.x / 400) * r.width, r.top + (s.y / 400) * r.height];
  }, path);
const shot = async (name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });

beforeEach(() => open());
const check = (name, fn) => test(name, async () => { await fn(); assert.deepEqual(errors, []); });

check("draws the eye with notes, an attachment and a missing note", async () => {
  await shot("default");
  const all = await stars();
  assert.ok(all.some((s) => s.path === "img/photo.png"));
  assert.ok(all.some((s) => s.ghost && s.path === "Not yet"));
  assert.match(await caption(), /^Hub · 5 connections$/);
});

check("hover names a star, click moves the eye, back and forward return", async () => {
  await page.mouse.move(...(await at("Work/Plan.md")));
  assert.match(await caption(), /^Plan · 3 connections · links both ways$/);
  await page.mouse.click(...(await at("Work/Plan.md")));
  await page.waitForTimeout(700);
  assert.equal(await center(), "Work/Plan.md");
  await page.click("[data-icon=arrow-left]");
  assert.equal(await center(), "Hub.md");
  await page.click("[data-icon=arrow-right]");
  assert.equal(await center(), "Work/Plan.md");
});

check("the keyboard walks, opens and goes back without losing focus", async () => {
  await page.focus("canvas");
  await page.keyboard.press("ArrowRight");
  const first = await caption();
  await page.keyboard.press("ArrowRight");
  assert.notEqual(await caption(), first);
  for (let i = 0; i < 9 && !(await caption()).startsWith("Plan"); i++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowUp");
  assert.match(await caption(), /second ring/);
  await page.keyboard.press("ArrowDown");
  assert.match(await caption(), /^Plan/);
  await shot("keyboard");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(100);
  assert.equal(await center(), "Work/Plan.md");
  assert.equal(await page.evaluate(() => document.activeElement.tagName), "CANVAS");
  await page.keyboard.press("Backspace");
  await page.waitForTimeout(100);
  assert.equal(await center(), "Hub.md");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  assert.match(await caption(), /^Hub/);
});

check("a missing note is created on click", async () => {
  await page.mouse.click(...(await at("Not yet")));
  assert.deepEqual(await log("openLinkText"), [["openLinkText", "Not yet"]]);
});

check("attachments can be hidden, the third ring switched on", async () => {
  await page.evaluate(() => window.plugin.tab.setControlValue("attachments", false));
  assert.ok(!(await stars()).some((s) => s.path.endsWith(".png")));
  assert.ok(!(await stars()).some((s) => s.depth === 3));
  await page.evaluate(() => window.plugin.tab.setControlValue("maxThird", 40));
  assert.deepEqual((await stars()).filter((s) => s.depth === 3).map((s) => s.path), ["Work/Deep.md"]);
  await page.waitForTimeout(900);
  await page.mouse.move(...(await at("Work/Deep.md")));
  assert.match(await caption(), /^Deep · 1 connection · third ring$/);
  await shot("third-ring");
});

check("a selected star stays selected when links change elsewhere", async () => {
  await page.mouse.move(...(await at("Work/Plan.md")));
  await page.evaluate(() => {
    window.app.metadataCache.resolvedLinks["Alone.md"] = { "Work/Plan.md": 1 };
    window.app.metadataCache.trigger("resolve", { path: "Alone.md" });
    window.app.metadataCache.trigger("resolved");
  });
  assert.match(await caption(), /^Plan · 4 connections/);
});

check("renaming the focused note keeps the focus and the trail clean", async () => {
  await page.evaluate(() => window.app.vault.rename("Hub.md", "Centre.md"));
  await page.waitForTimeout(500);
  assert.equal(await center(), "Centre.md");
  assert.equal(await page.locator(".argus-chip").count(), 0);
  assert.match(await caption(), /^Centre · 5 connections$/);
});

check("pin holds the eye while another note opens", async () => {
  await page.click(".argus-pin");
  await page.evaluate(() => window.app.open("Alone.md"));
  assert.equal(await center(), "Hub.md");
  await page.click(".argus-pin");
  assert.equal(await center(), "Alone.md");
});

check("right-click menu and snapshot", async () => {
  await page.mouse.click(...(await at("Work/Plan.md")), { button: "right" });
  assert.equal(await page.evaluate(() => window.Menu.last.items.length), 5);
  await page.click("[data-icon=camera]");
  await page.waitForTimeout(300);
  assert.ok((await log("createBinary"))[0][2] > 1000);
});

check("on touch the first tap names a star, the second opens it", async () => {
  await open({}, { context: { hasTouch: true } });
  const p = await at("Work/Plan.md");
  await page.touchscreen.tap(...p);
  assert.match(await caption(), /^Plan/);
  assert.equal(await center(), "Hub.md");
  await page.touchscreen.tap(...p);
  await page.waitForTimeout(100);
  assert.equal(await center(), "Work/Plan.md");
});

check("German labels fit a narrow sidebar", async () => {
  await open({ labels: true, maxThird: 40 }, { lang: "de", width: 230 });
  await shot("narrow-german");
  assert.match(await caption(), /5 Verbindungen/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
});

const settle = () => page.waitForTimeout(1300);
const drag = async (from, by) => {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + by[0], from[1] + by[1], { steps: 8 });
  await page.mouse.up();
};

check("3D: the button switches, orbits have depth, a drag turns them", async () => {
  await page.click("[data-icon=orbit]");
  await settle();
  assert.equal(await page.evaluate(() => window.plugin.data.view3d), true);
  const z = () => page.evaluate(() => window.view.stars.map((s) => s.z));
  const before = await z();
  assert.ok(Math.min(...before) < -40 && Math.max(...before) > 40);
  await shot("3d");
  await drag([30, 380], [90, -40]);
  assert.equal(await center(), "Hub.md");
  assert.notDeepEqual(await z(), before);
  await shot("3d-turned");
  await page.click("[data-icon=orbit]");
  await settle();
  assert.ok((await z()).every((v) => v >= 0));
});

check("3D: stars can still be named and opened, also after a drag", async () => {
  await open({ view3d: true, maxThird: 40, labels: true });
  await drag([30, 380], [60, 20]);
  await page.waitForTimeout(100);
  await page.mouse.move(...(await at("Work/Plan.md")));
  assert.match(await caption(), /^Plan/);
  await page.mouse.click(...(await at("Work/Plan.md")));
  await page.waitForTimeout(100);
  assert.equal(await center(), "Work/Plan.md");
});

check("3D: on touch a drag turns, a tap still selects", async () => {
  await open({ view3d: true }, { context: { hasTouch: true } });
  await page.touchscreen.tap(...(await at("Work/Plan.md")));
  assert.match(await caption(), /^Plan/);
  const rot = await page.evaluate(() => window.view.rot);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x ? [{ x, y: 200 }] : [] });
  await touch("touchStart", 150);
  for (let x = 160; x <= 250; x += 10) await touch("touchMove", x);
  await touch("touchEnd");
  assert.ok((await page.evaluate(() => window.view.rot)) < rot - 0.3);
  assert.equal(await center(), "Hub.md");
});

check("3D: Shift with the arrow keys turns the eye", async () => {
  await open({ view3d: true });
  await page.focus("canvas");
  const angle = () => page.evaluate(() => [window.view.rot, window.view.pitch]);
  const [rot, pitch] = await angle();
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Shift+ArrowDown");
  const [rot2, pitch2] = await angle();
  assert.ok(rot2 < rot && pitch2 > pitch);
  assert.match(await caption(), /^Hub/);
});

check("deleting many notes rebuilds once per frame, not once per note", async () => {
  await page.evaluate(() => {
    window.count = 0;
    const real = window.view.rebuild.bind(window.view);
    window.view.rebuild = () => (window.count++, real());
    for (let i = 0; i < 50; i++) window.app.vault.trigger("delete", {});
  });
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => window.count), 1);
});
