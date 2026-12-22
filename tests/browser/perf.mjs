// Measures Argus Graph on a generated vault: npm run perf [notes]
// CHROME_PATH picks the browser. Numbers are for comparing versions on one machine, not absolute promises.
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";
import { chromium } from "playwright-core";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const notes = Number(process.argv[2] ?? 4839);
const out = await esbuild.build({
  entryPoints: [here("page.js")], bundle: true, write: false, format: "iife", target: "es2022",
  alias: { obsidian: here("obsidian.js") },
});
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 420, height: 700 }, deviceScaleFactor: 2 });
await page.route("http://argus.test/**", (r) => r.fulfill({ contentType: "text/html", body: `<div id="view"></div><textarea id="editor"></textarea>` }));
await page.goto("http://argus.test/");
await page.addScriptTag({ content: out.outputFiles[0].text });

const result = await page.evaluate(async (count) => {
  // Preferential attachment with a fixed seed: a few hubs, many small notes, like a grown vault.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const links = {};
  const pool = [];
  const name = (i) => `F${i % 12}/Note ${i}.md`;
  for (let i = 0; i < count; i++) {
    const l = (links[name(i)] = {});
    for (let j = 0; i && j < 5; j++) l[rnd() < 0.7 ? pool[Math.floor(rnd() * pool.length)] : name(Math.floor(rnd() * i))] = 1;
    delete l[name(i)];
    pool.push(name(i), ...Object.keys(l));
  }
  const deg = {};
  for (const s in links) for (const d in links[s]) deg[d] = (deg[d] ?? 0) + 1;
  const hub = Object.keys(deg).sort((a, b) => deg[b] - deg[a])[0];
  await window.start(links, {}, hub, { tilt: true, spin: true });
  const v = window.view;
  cancelAnimationFrame(v.raf);

  const med = (n, fn) => {
    const t = [];
    for (let i = 0; i < n; i++) { const a = performance.now(); fn(i); t.push(performance.now() - a); }
    t.sort((a, b) => a - b);
    return `${t[n >> 1].toFixed(2)} ms (slowest ${t[n - 1].toFixed(2)})`;
  };
  let now = performance.now();
  // Reading a pixel back forces the drawing to really happen inside the measurement.
  const draw = () => { v.draw((now += 16)); v.ctx.getImageData(0, 0, 1, 1); };
  const r = { notes: count, links: Object.values(links).reduce((a, l) => a + Object.keys(l).length, 0), "links to the hub": deg[hub] };
  r["index, whole vault"] = med(15, () => v.reindex());
  r["rebuild rings, hub"] = med(25, () => v.rebuild());
  r["one note edited"] = med(25, () => {
    window.app.metadataCache.trigger("resolve", { path: name(count - 1) });
    window.app.metadataCache.trigger("resolved");
  });
  const t0 = performance.now();
  for (let i = 0; i < 100; i++) window.app.vault.trigger("delete", {});
  if (v.indexDirty) v.rebuild();
  r["100 notes deleted at once"] = `${(performance.now() - t0).toFixed(0)} ms`;
  r["frame, default rings"] = med(120, draw);
  Object.assign(window.plugin.settings, { view3d: true });
  for (let i = 0; i < 90; i++) draw();
  r["frame, 3D"] = med(120, draw);
  Object.assign(window.plugin.settings, { view3d: false });
  for (let i = 0; i < 90; i++) draw();
  Object.assign(window.plugin.settings, { maxInner: 60, maxOuter: 120, maxThird: 120, labels: true });
  r["rebuild rings, largest settings"] = med(25, () => v.rebuild());
  r["frame, largest settings"] = med(120, draw);
  return r;
}, notes);
console.table(result);
await browser.close();
