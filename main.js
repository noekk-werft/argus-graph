var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => ArgusPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian = require("obsidian");

// src/layout.ts
var DEFAULT_OPTIONS = {
  maxInner: 36,
  maxOuter: 60,
  perParent: 3,
  rInner: 108,
  rOuter: 158
};
function buildReverse(resolved) {
  const rev = /* @__PURE__ */ new Map();
  for (const src of Object.keys(resolved)) {
    for (const dst of Object.keys(resolved[src])) {
      let set = rev.get(dst);
      if (!set) {
        set = /* @__PURE__ */ new Set();
        rev.set(dst, set);
      }
      set.add(src);
    }
  }
  return rev;
}
function folderOf(path) {
  const i = path.indexOf("/");
  return i === -1 ? "" : path.slice(0, i);
}
function outgoing(resolved, path) {
  var _a;
  return Object.keys((_a = resolved[path]) != null ? _a : {});
}
function incoming(rev, path) {
  var _a;
  return Array.from((_a = rev.get(path)) != null ? _a : []);
}
function neighbours(resolved, rev, path) {
  const s = /* @__PURE__ */ new Set([...outgoing(resolved, path), ...incoming(rev, path)]);
  s.delete(path);
  return s;
}
function degree(resolved, rev, path) {
  return neighbours(resolved, rev, path).size;
}
function layout(center, resolved, rev, opts = DEFAULT_OPTIONS) {
  const out = new Set(outgoing(resolved, center));
  const back = new Set(incoming(rev, center));
  out.delete(center);
  back.delete(center);
  let inner = Array.from(/* @__PURE__ */ new Set([...out, ...back]));
  if (inner.length > opts.maxInner) {
    inner = inner.map((p) => ({ p, d: degree(resolved, rev, p) })).sort((a, b) => b.d - a.d || a.p.localeCompare(b.p)).slice(0, opts.maxInner).map((x) => x.p);
  }
  inner.sort((a, b) => folderOf(a).localeCompare(folderOf(b)) || a.localeCompare(b));
  const n = inner.length;
  const nodes = [];
  if (n === 0) return nodes;
  const step = Math.PI * 2 / n;
  const start = -Math.PI / 2;
  const innerSet = new Set(inner);
  const angleOf = /* @__PURE__ */ new Map();
  inner.forEach((p, i) => {
    const angle = start + i * step;
    angleOf.set(p, angle);
    const kind = out.has(p) && back.has(p) ? "both" : out.has(p) ? "out" : "back";
    nodes.push({ path: p, depth: 1, angle, radius: opts.rInner, kind });
  });
  const taken = /* @__PURE__ */ new Set([center, ...inner]);
  let outerCount = 0;
  for (const parent of inner) {
    if (outerCount >= opts.maxOuter) break;
    const kids = Array.from(neighbours(resolved, rev, parent)).filter((k) => !taken.has(k) && !innerSet.has(k)).map((k) => ({ k, d: degree(resolved, rev, k) })).sort((a, b) => b.d - a.d || a.k.localeCompare(b.k)).slice(0, opts.perParent);
    const m = kids.length;
    const pa = angleOf.get(parent);
    kids.forEach(({ k }, j) => {
      if (outerCount >= opts.maxOuter) return;
      taken.add(k);
      outerCount++;
      const spread = step * 0.8;
      const offset = m === 1 ? 0 : -spread / 2 + spread * j / (m - 1);
      nodes.push({
        path: k,
        depth: 2,
        angle: pa + offset,
        radius: opts.rOuter,
        kind: "out",
        parent
      });
    });
  }
  return nodes;
}

// src/main.ts
var VIEW_TYPE = "argus-graph-view";
var W = 400;
var C = W / 2;
var TRAIL_MAX = 6;
var DEFAULT_SETTINGS = {
  maxInner: DEFAULT_OPTIONS.maxInner,
  maxOuter: DEFAULT_OPTIONS.maxOuter,
  color: "folder",
  tilt: true,
  spin: true
};
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function hueOf(path) {
  return 25 + hash(folderOf(path)) % 190;
}
function title(path) {
  var _a;
  return (_a = path.replace(/\.md$/, "").split("/").pop()) != null ? _a : path;
}
function wrapPi(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
var spriteCache = /* @__PURE__ */ new Map();
function sprite(hue) {
  const key = Math.round(hue);
  let c = spriteCache.get(key);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "hsla(0,0%,100%,1)");
  gr.addColorStop(0.18, `hsla(${key},70%,78%,0.95)`);
  gr.addColorStop(0.45, `hsla(${key},65%,55%,0.35)`);
  gr.addColorStop(1, `hsla(${key},60%,40%,0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  spriteCache.set(key, c);
  return c;
}
var ArgusPlugin = class extends import_obsidian.Plugin {
  constructor() {
    super(...arguments);
    this.settings = { ...DEFAULT_SETTINGS };
  }
  async onload() {
    await this.loadSettings();
    this.registerView(VIEW_TYPE, (leaf) => new ArgusView(leaf, this));
    this.addRibbonIcon("eye", "Open Argus Graph", () => this.activate());
    this.addCommand({
      id: "open-argus-graph",
      name: "Open Argus Graph",
      callback: () => this.activate()
    });
    this.addSettingTab(new ArgusSettingTab(this.app, this));
  }
  async loadSettings() {
    const saved = await this.loadData();
    this.settings = { ...DEFAULT_SETTINGS, ...saved != null ? saved : {} };
  }
  async saveSettings() {
    await this.saveData(this.settings);
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      const v = leaf.view;
      if (v instanceof ArgusView) v.applySettings();
    }
  }
  async activate() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE)[0];
    if (!leaf) {
      const right = workspace.getRightLeaf(false);
      if (!right) return;
      leaf = right;
      await leaf.setViewState({ type: VIEW_TYPE, active: true });
    }
    workspace.revealLeaf(leaf);
  }
  onunload() {
    this.app.workspace.detachLeavesOfType(VIEW_TYPE);
  }
};
var ArgusSettingTab = class extends import_obsidian.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    const s = this.plugin.settings;
    new import_obsidian.Setting(containerEl).setName("Colour by").setDesc("Folder gives each top-level folder its own hue. Age runs from warm (recently changed) to cool (old).").addDropdown(
      (d) => d.addOption("folder", "Folder").addOption("age", "Age").setValue(s.color).onChange(async (v) => {
        s.color = v === "age" ? "age" : "folder";
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Inner ring size").setDesc("Maximum number of directly linked notes shown. The most connected ones are kept.").addSlider(
      (sl) => sl.setLimits(8, 60, 2).setValue(s.maxInner).setDynamicTooltip().onChange(async (v) => {
        s.maxInner = v;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Outer ring size").setDesc("Maximum number of notes two links away.").addSlider(
      (sl) => sl.setLimits(0, 120, 4).setValue(s.maxOuter).setDynamicTooltip().onChange(async (v) => {
        s.maxOuter = v;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Tilt with the pointer").setDesc("The eye turns slightly towards the pointer and sways gently when idle.").addToggle(
      (t) => t.setValue(s.tilt).onChange(async (v) => {
        s.tilt = v;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Slow rotation").setDesc("The rings turn slowly. Pauses while you hover a star. Both motion options are ignored if your system asks for reduced motion.").addToggle(
      (t) => t.setValue(s.spin).onChange(async (v) => {
        s.spin = v;
        await this.plugin.saveSettings();
      })
    );
  }
};
var ArgusView = class extends import_obsidian.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.center = null;
    this.prevCenter = null;
    this.trail = [];
    this.reverse = /* @__PURE__ */ new Map();
    this.stars = [];
    this.leaving = [];
    this.hits = [];
    this.hover = null;
    this.px = 400;
    // Kantenlänge der Zeichenfläche in CSS-Pixeln
    this.raf = 0;
    this.last = 0;
    this.tick = 0;
    this.pr = 36;
    this.centerDeg = 0;
    this.bg = [];
    this.tex = [];
    this.reduce = false;
    // Neigung und Drehung
    this.tiltX = 0;
    this.tiltY = 0;
    this.rot = 0;
    this.over = false;
    this.mx = 0.5;
    this.my = 0.5;
    this.cX = 1;
    this.sX = 0;
    this.cY = 1;
    this.sY = 0;
    // Klick wurde ausgelöst, Datei öffnet sich noch: Polling darf den Fokus nicht zurückdrehen
    this.pendingPath = null;
    this.pendingUntil = 0;
    this.frame = (now) => {
      this.raf = requestAnimationFrame(this.frame);
      if (!this.containerEl.isShown()) return;
      if (++this.tick % 20 === 0) this.syncFocus();
      try {
        this.draw(now);
      } catch (e) {
        this.fail(e);
      }
    };
  }
  getViewType() {
    return VIEW_TYPE;
  }
  getDisplayText() {
    return "Argus Graph";
  }
  getIcon() {
    return "eye";
  }
  async onOpen() {
    var _a;
    try {
      const root = this.contentEl;
      root.empty();
      root.addClass("argus-root");
      this.canvas = root.createEl("canvas", { cls: "argus-canvas" });
      this.ctx = this.canvas.getContext("2d");
      this.caption = root.createDiv({ cls: "argus-caption", text: "Argus Graph" });
      this.trailEl = root.createDiv({ cls: "argus-trail" });
      this.reduce = !!((_a = window.matchMedia) == null ? void 0 : _a.call(window, "(prefers-reduced-motion: reduce)").matches);
      for (let i = 0; i < 110; i++) {
        const h = hash("bg" + i);
        this.bg.push({ x: h % W, y: (h >>> 9) % W, r: 0.4 + (h >>> 18) % 10 / 12, ph: h % 628 / 100 });
      }
      for (let i = 0; i < 170; i++) {
        const h = hash("fiber" + i);
        this.tex.push({ a: i / 170 * Math.PI * 2 + (h % 9 - 4) * 4e-3, r0: 44 + h % 22, r1: 110 + (h >>> 8) % 62 });
      }
      const ro = new ResizeObserver(() => this.resize());
      ro.observe(root);
      this.register(() => ro.disconnect());
      this.resize();
      this.canvas.addEventListener("pointermove", (ev) => this.onMove(ev));
      this.canvas.addEventListener("pointerleave", () => {
        this.over = false;
        this.setHover(null);
      });
      this.canvas.addEventListener("click", (ev) => {
        if (this.hover) void this.openNote(this.hover.path, !!import_obsidian.Keymap.isModEvent(ev));
      });
      this.reverse = buildReverse(this.app.metadataCache.resolvedLinks);
      this.registerEvent(
        this.app.metadataCache.on("resolved", () => {
          this.reverse = buildReverse(this.app.metadataCache.resolvedLinks);
          this.rebuild();
        })
      );
      const sync = () => this.syncFocus();
      this.registerEvent(this.app.workspace.on("file-open", (f) => this.syncFocus(f)));
      this.registerEvent(this.app.workspace.on("active-leaf-change", sync));
      this.registerEvent(this.app.workspace.on("layout-change", sync));
      this.syncFocus();
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    } catch (e) {
      this.fail(e);
    }
  }
  async onClose() {
    cancelAnimationFrame(this.raf);
  }
  applySettings() {
    this.rebuild();
  }
  /** Fehler sichtbar machen, statt eine leere Ansicht zu zeigen. */
  fail(e) {
    var _a;
    cancelAnimationFrame(this.raf);
    console.error("[Argus Graph]", e);
    const msg = e instanceof Error ? `${e.name}: ${e.message}
${(_a = e.stack) != null ? _a : ""}` : String(e);
    this.contentEl.empty();
    this.contentEl.createEl("pre", { text: "Argus Graph error\n" + msg, cls: "argus-error" });
  }
  resize() {
    const avail = this.contentEl.clientWidth - 16;
    this.px = Math.max(200, Math.min(avail > 0 ? avail : 400, 640));
    const dpr = window.devicePixelRatio || 1;
    this.canvas.style.width = this.px + "px";
    this.canvas.style.height = this.px + "px";
    this.canvas.width = Math.round(this.px * dpr);
    this.canvas.height = Math.round(this.px * dpr);
  }
  /** Datei der zuletzt benutzten Editor-Ansicht im Hauptbereich. Unabhängig davon, welche Seitenleiste gerade Fokus hat. */
  currentFile() {
    var _a;
    const ws = this.app.workspace;
    const v = (_a = ws.getMostRecentLeaf()) == null ? void 0 : _a.view;
    if (v instanceof import_obsidian.FileView && v.file instanceof import_obsidian.TFile) return v.file;
    const active = ws.getActiveFile();
    if (active) return active;
    if (!this.center) {
      let found = null;
      ws.iterateRootLeaves((l) => {
        const lv = l.view;
        if (!found && lv instanceof import_obsidian.FileView && lv.file instanceof import_obsidian.TFile && lv.file.extension === "md") found = lv.file;
      });
      return found;
    }
    return null;
  }
  syncFocus(opened) {
    const f = opened != null ? opened : this.currentFile();
    if (!f || f.extension !== "md") return;
    if (this.pendingPath) {
      if (f.path === this.pendingPath || performance.now() > this.pendingUntil) this.pendingPath = null;
      else return;
    }
    this.setCenter(f.path);
  }
  setCenter(path) {
    if (path === this.center) return;
    if (this.center) {
      this.trail = this.trail.filter((p) => p !== this.center && p !== path);
      this.trail.push(this.center);
      if (this.trail.length > TRAIL_MAX) this.trail.shift();
    }
    this.prevCenter = this.center;
    this.center = path;
    this.rebuild();
    this.renderTrail();
  }
  renderTrail() {
    this.trailEl.empty();
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const p = this.trail[i];
      const chip = this.trailEl.createEl("button", { cls: "argus-chip", text: title(p) });
      chip.title = p;
      chip.addEventListener("click", (ev) => void this.openNote(p, !!import_obsidian.Keymap.isModEvent(ev)));
    }
  }
  hueFor(path) {
    if (this.plugin.settings.color === "age") {
      const f = this.app.vault.getAbstractFileByPath(path);
      if (f instanceof import_obsidian.TFile) {
        const days = Math.max(0, (Date.now() - f.stat.mtime) / 864e5);
        return 28 + Math.min(1, Math.log1p(days) / Math.log1p(365)) * 185;
      }
    }
    return hueOf(path);
  }
  rebuild() {
    this.hover = null;
    const old = new Map(this.stars.map((s2) => [s2.path, s2]));
    if (!this.center) {
      this.leaving.push(...this.stars);
      this.stars = [];
      this.prevCenter = null;
      return;
    }
    const resolved = this.app.metadataCache.resolvedLinks;
    const s = this.plugin.settings;
    this.centerDeg = degree(resolved, this.reverse, this.center);
    const next = layout(this.center, resolved, this.reverse, {
      ...DEFAULT_OPTIONS,
      maxInner: s.maxInner,
      maxOuter: s.maxOuter
    }).map((n) => {
      const o = old.get(n.path);
      const fromOldCenter = n.path === this.prevCenter;
      return {
        ...n,
        hue: this.hueFor(n.path),
        deg: degree(resolved, this.reverse, n.path),
        phase: hash(n.path) % 628 / 100,
        ca: o ? o.ca : n.angle,
        cr: o ? o.cr : fromOldCenter ? 0 : this.pr,
        al: o ? o.al : fromOldCenter ? 1 : 0,
        x: C,
        y: C,
        sc: 1
      };
    });
    const keep = new Set(next.map((n) => n.path));
    for (const o of old.values()) if (!keep.has(o.path)) this.leaving.push(o);
    this.stars = next;
    this.prevCenter = null;
    this.setCaption(null);
  }
  setCaption(s) {
    if (!this.center) {
      this.caption.setText("No note in focus");
      return;
    }
    if (!s) {
      this.caption.setText(`${title(this.center)} \xB7 ${this.centerDeg} connections`);
      return;
    }
    const rel = s.depth === 2 ? "second ring" : s.kind === "both" ? "links both ways" : s.kind === "out" ? "linked from here" : "links here";
    this.caption.setText(`${title(s.path)} \xB7 ${s.deg} connections \xB7 ${rel}`);
  }
  setHover(s) {
    if (s === this.hover) return;
    this.hover = s;
    this.canvas.style.cursor = s ? "pointer" : "default";
    this.setCaption(s);
  }
  onMove(ev) {
    const r = this.canvas.getBoundingClientRect();
    this.over = true;
    this.mx = (ev.clientX - r.left) / r.width;
    this.my = (ev.clientY - r.top) / r.height;
    const x = this.mx * W;
    const y = this.my * W;
    let best = null;
    let bd = 13 * 13;
    for (const h of this.hits) {
      const d = (h.x - x) ** 2 + (h.y - y) ** 2;
      if (d < bd) {
        bd = d;
        best = h.s;
      }
    }
    this.setHover(best);
  }
  /** Öffnet die Notiz im Hauptbereich. Der Fokus der Ansicht folgt sofort, ohne auf Obsidians Ereignisse zu warten. */
  async openNote(path, newTab) {
    const f = this.app.vault.getAbstractFileByPath(path);
    if (!(f instanceof import_obsidian.TFile)) return;
    const ws = this.app.workspace;
    let leaf = null;
    if (!newTab) {
      const recent = ws.getMostRecentLeaf();
      const pinned = recent == null ? void 0 : recent.pinned;
      if (recent && recent !== this.leaf && recent.view instanceof import_obsidian.FileView && !pinned) leaf = recent;
    }
    if (!leaf) leaf = ws.getLeaf("tab");
    this.pendingPath = path;
    this.pendingUntil = performance.now() + 1500;
    this.setCenter(path);
    await leaf.openFile(f);
    ws.setActiveLeaf(leaf, { focus: false });
  }
  /** Dreht einen Punkt der Augenebene (dx, dy, dz) um die Neigungsachsen und projiziert ihn. */
  proj(dx, dy, dz) {
    const X1 = dx * this.cY + dz * this.sY;
    const Z1 = -dx * this.sY + dz * this.cY;
    const Y2 = dy * this.cX - Z1 * this.sX;
    const Z2 = dy * this.sX + Z1 * this.cX;
    const s = 520 / (520 + Z2);
    return [C + X1 * s, C + Y2 * s, s];
  }
  place(a, r, z) {
    const b = a + this.rot;
    return this.proj(Math.cos(b) * r, Math.sin(b) * r, z);
  }
  draw(now) {
    const g = this.ctx;
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1e3));
    this.last = now;
    const t = now / 1e3;
    const set = this.plugin.settings;
    const k = this.canvas.width / W;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    const ek = this.reduce ? 1 : 1 - Math.exp(-dt * 7);
    const target = 30 + Math.min(this.centerDeg, 30) * 0.6;
    this.pr += (target - this.pr) * (this.reduce ? 1 : 1 - Math.exp(-dt * 4));
    const pr = this.pr;
    const moving = !this.reduce;
    let tx = 0;
    let ty = 0;
    if (set.tilt && moving) {
      if (this.over) {
        tx = (this.my - 0.5) * 0.8;
        ty = -(this.mx - 0.5) * 0.8;
      } else {
        tx = 0.12 * Math.sin(t * 0.4);
        ty = 0.18 * Math.sin(t * 0.27 + 1);
      }
    }
    const tk = 1 - Math.exp(-dt * 3.5);
    this.tiltX += (tx - this.tiltX) * tk;
    this.tiltY += (ty - this.tiltY) * tk;
    this.cX = Math.cos(this.tiltX);
    this.sX = Math.sin(this.tiltX);
    this.cY = Math.cos(this.tiltY);
    this.sY = Math.sin(this.tiltY);
    if (set.spin && moving && !this.hover) this.rot += dt * 0.012;
    for (const s of this.stars) {
      s.ca += wrapPi(s.angle - s.ca) * ek;
      s.cr += (s.radius - s.cr) * ek;
      s.al += (1 - s.al) * ek;
    }
    for (let i = this.leaving.length - 1; i >= 0; i--) {
      const l = this.leaving[i];
      l.cr += (pr * 0.3 - l.cr) * ek;
      l.al -= this.reduce ? 1 : dt * 3.2;
      if (l.al <= 0) this.leaving.splice(i, 1);
    }
    g.fillStyle = "#03050a";
    g.fillRect(0, 0, W, W);
    const neb = g.createRadialGradient(C, C, 20, C, C, 200);
    neb.addColorStop(0, "rgba(150,95,35,0.42)");
    neb.addColorStop(0.5, "rgba(45,90,80,0.26)");
    neb.addColorStop(1, "rgba(10,20,40,0)");
    g.fillStyle = neb;
    g.fillRect(0, 0, W, W);
    g.globalCompositeOperation = "lighter";
    const ox = -this.tiltY * 26;
    const oy = this.tiltX * 26;
    for (const b of this.bg) {
      g.globalAlpha = 0.25 + 0.2 * Math.sin(t * 1.3 + b.ph);
      g.fillStyle = "#cfe3ff";
      g.fillRect(b.x + ox, b.y + oy, b.r, b.r);
    }
    g.globalAlpha = 0.07;
    g.strokeStyle = "#e8d6a8";
    g.lineWidth = 0.7;
    g.beginPath();
    for (const f of this.tex) {
      const [x0, y0] = this.place(f.a - this.rot * 0.4, f.r0, 0);
      const [x1, y1] = this.place(f.a - this.rot * 0.4, f.r1, 0);
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
    }
    g.stroke();
    g.globalAlpha = 1;
    const byPath = /* @__PURE__ */ new Map();
    for (const s of this.stars) {
      const [x, y, sc] = this.place(s.ca, s.cr, s.depth === 2 ? 30 : 0);
      s.x = x;
      s.y = y;
      s.sc = sc;
      byPath.set(s.path, s);
    }
    this.hits = [];
    g.lineWidth = 0.6;
    for (const s of this.stars) {
      if (s.depth !== 2) continue;
      const par = byPath.get(s.parent);
      if (!par) continue;
      const a = (this.hover === s || this.hover === par ? 0.5 : 0.14) * Math.min(s.al, par.al);
      g.strokeStyle = `hsla(${s.hue},40%,70%,${a})`;
      g.beginPath();
      g.moveTo(par.x, par.y);
      g.lineTo(s.x, s.y);
      g.stroke();
    }
    for (const s of this.stars) {
      if (s.depth !== 1) continue;
      const hot = this.hover === s;
      const [x0, y0] = this.place(s.ca, pr, 0);
      const mid = (pr + s.cr) / 2;
      const [cx, cy] = this.place(s.ca + 0.07, mid, 0);
      g.strokeStyle = `hsla(${s.hue},65%,62%,${(hot ? 0.95 : 0.3) * s.al})`;
      g.lineWidth = hot ? 2.2 : s.kind === "both" ? 1.6 : 0.9;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(cx, cy, s.x, s.y);
      g.stroke();
      const flows = s.kind === "both" ? [0, 1] : [s.kind === "out" ? 0 : 1];
      for (const dir of flows) {
        let u = (t * 0.22 + s.phase * 0.37 + dir * 0.5) % 1;
        if (dir === 1) u = 1 - u;
        const v = 1 - u;
        const x = v * v * x0 + 2 * v * u * cx + u * u * s.x;
        const y = v * v * y0 + 2 * v * u * cy + u * u * s.y;
        g.globalAlpha = s.al;
        g.drawImage(sprite(s.hue), x - 3.5, y - 3.5, 7, 7);
      }
    }
    g.globalAlpha = 1;
    for (const l of this.leaving) {
      const [x, y, sc] = this.place(l.ca, l.cr, l.depth === 2 ? 30 : 0);
      const size = (l.depth === 1 ? 11 : 6) * sc;
      g.globalAlpha = Math.max(0, l.al) * (l.depth === 1 ? 1 : 0.75);
      g.drawImage(sprite(l.hue), x - size, y - size, size * 2, size * 2);
    }
    for (const s of this.stars) {
      const hot = this.hover === s;
      const base = s.depth === 1 ? 11 : 6;
      const size = (base + Math.min(s.deg, 20) * (s.depth === 1 ? 0.7 : 0.35)) * (1 + 0.1 * Math.sin(t * 1.8 + s.phase)) * (hot ? 1.7 : 1) * s.sc;
      g.globalAlpha = (s.depth === 1 ? 1 : 0.75) * Math.min(1, s.al);
      g.drawImage(sprite(s.hue), s.x - size, s.y - size, size * 2, size * 2);
      if (s.al > 0.6) this.hits.push({ s, x: s.x, y: s.y });
    }
    g.globalAlpha = 1;
    g.save();
    g.translate(C, C);
    g.scale(this.cY, this.cX);
    const ring = g.createRadialGradient(0, 0, pr * 0.85, 0, 0, pr * 1.6);
    ring.addColorStop(0, "rgba(255,190,90,0.0)");
    ring.addColorStop(0.18, `rgba(255,200,110,${0.55 + 0.1 * Math.sin(t * 1.5)})`);
    ring.addColorStop(1, "rgba(255,150,60,0)");
    g.fillStyle = ring;
    g.beginPath();
    g.arc(0, 0, pr * 1.6, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#000";
    g.beginPath();
    g.arc(0, 0, pr, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(255,215,140,0.55)";
    g.lineWidth = 1;
    g.stroke();
    g.restore();
    g.font = "12px Georgia, serif";
    g.textAlign = "center";
    g.fillStyle = "rgba(235,225,205,0.9)";
    if (this.center && this.stars.length === 0) {
      g.fillStyle = "rgba(235,225,205,0.55)";
      g.fillText("No connections yet", C, C + pr * this.cX + 28);
    }
    if (this.hover) {
      g.fillStyle = "rgba(235,225,205,0.9)";
      g.textAlign = this.hover.x > C ? "left" : "right";
      g.fillText(title(this.hover.path), this.hover.x + (this.hover.x > C ? 12 : -12), this.hover.y + 4);
    }
  }
};
