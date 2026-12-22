import {
  App,
  FileView,
  ItemView,
  Keymap,
  Menu,
  Notice,
  getAllTags,
  Plugin,
  PluginSettingTab,
  Setting,
  SettingDefinitionItem,
  TFile,
  ViewStateResult,
  WorkspaceLeaf,
  setIcon,
} from "obsidian";
import { initI18n, t as tr } from "./i18n";
import {
  DEFAULT_OPTIONS,
  Direction,
  Forward,
  IrisNode,
  Reverse,
  buildForward,
  buildReverse,
  degree,
  folderFilter,
  folderOf,
  isAttachment,
  layout,
  step,
  updateLinks,
} from "./layout";

const VIEW_TYPE = "argus-graph-view";
const W = 400; // drawing area in fixed units, scaled to the pixel size
const C = W / 2;
const TRAIL_MAX = 6;
// per ring: distance behind the eye plane, star size, growth per connection, opacity
const Z = { 1: 0, 2: 30, 3: 55 };
const SIZE = { 1: 11, 2: 6, 3: 3.5 };
const GROW = { 1: 0.7, 2: 0.35, 3: 0.15 };
const GLOW = { 1: 1, 2: 0.75, 3: 0.5 };
const connections = (n: number) => (n === 1 ? tr("connection") : tr("connections", { n }));
const KEYS: Record<string, Direction> = {
  ArrowRight: "next",
  ArrowLeft: "previous",
  ArrowUp: "outward",
  ArrowDown: "inward",
};

interface ArgusSettings {
  maxInner: number;
  maxOuter: number;
  maxThird: number;
  color: "folder" | "tag" | "age";
  tilt: boolean;
  spin: boolean;
  exclude: string;
  missing: boolean;
  attachments: boolean;
  labels: boolean;
}

const DEFAULT_SETTINGS: ArgusSettings = {
  maxInner: DEFAULT_OPTIONS.maxInner,
  maxOuter: DEFAULT_OPTIONS.maxOuter,
  maxThird: DEFAULT_OPTIONS.maxThird,
  color: "folder",
  tilt: true,
  spin: true,
  exclude: "",
  missing: true,
  attachments: true,
  labels: false,
};

interface Star extends IrisNode {
  hue: number;
  deg: number;
  phase: number;
  // current animation state (glides towards target angle/radius)
  ca: number;
  cr: number;
  al: number;
  // projected screen position from the last frame
  x: number;
  y: number;
  sc: number;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Folder -> hue within the range of real eye colours (amber through green to blue). */
function hueOf(path: string): number {
  return 25 + (hash(folderOf(path)) % 190);
}

function title(path: string): string {
  return path.replace(/\.md$/, "").split("/").pop() ?? path;
}

function wrapPi(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

const spriteCache = new Map<number, HTMLCanvasElement>();
/** Soft glow sprite, pre-rendered once per hue. */
function sprite(hue: number): HTMLCanvasElement {
  const key = Math.round(hue);
  let c = spriteCache.get(key);
  if (c) return c;
  c = createEl("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d") as CanvasRenderingContext2D;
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

export default class ArgusPlugin extends Plugin {
  settings: ArgusSettings = { ...DEFAULT_SETTINGS };

  async onload() {
    initI18n();
    await this.loadSettings();
    this.registerView(VIEW_TYPE, (leaf) => new ArgusView(leaf, this));
    this.addRibbonIcon("eye", tr("openArgus"), () => this.activate());
    this.addCommand({
      id: "open-view",
      name: tr("openView"),
      callback: () => this.activate(),
    });
    const each = (id: string, name: string, fn: (v: ArgusView) => void) =>
      this.addCommand({
        id,
        name,
        callback: () => {
          for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
            if (leaf.view instanceof ArgusView) fn(leaf.view);
          }
        },
      });
    each("toggle-pin", tr("togglePin"), (v) => v.togglePin());
    each("go-back", tr("goBack"), (v) => void v.goBack());
    each("go-forward", tr("goForward"), (v) => v.goForward());
    each("save-snapshot", tr("snapshot"), (v) => void v.saveSnapshot());
    this.registerHoverLinkSource(VIEW_TYPE, { display: "Argus Graph", defaultMod: true });
    this.addSettingTab(new ArgusSettingTab(this.app, this));
  }

  async loadSettings() {
    const saved = (await this.loadData()) as Partial<ArgusSettings> | null;
    this.settings = { ...DEFAULT_SETTINGS, ...(saved ?? {}) };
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
    await workspace.revealLeaf(leaf);
  }
}

const text = () =>
  ({
    color: [tr("colourBy"), tr("colourByDesc")],
    maxInner: [tr("innerRing"), tr("innerRingDesc")],
    maxOuter: [tr("outerRing"), tr("outerRingDesc")],
    maxThird: [tr("thirdRingSize"), tr("thirdRingSizeDesc")],
    attachments: [tr("attachments"), tr("attachmentsDesc")],
    tilt: [tr("tilt"), tr("tiltDesc")],
    spin: [tr("spin"), tr("spinDesc")],
    exclude: [tr("exclude"), tr("excludeDesc")],
    missing: [tr("missing"), tr("missingDesc")],
    labels: [tr("labels"), tr("labelsDesc")],
  }) as const;

class ArgusSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: ArgusPlugin) {
    super(app, plugin);
  }

  /** Obsidian 1.13 and later render these and include them in the settings search. */
  getSettingDefinitions(): SettingDefinitionItem<keyof ArgusSettings>[] {
    const TEXT = text();
    return [
      {
        name: TEXT.color[0],
        desc: TEXT.color[1],
        control: { type: "dropdown", key: "color", options: { folder: tr("folder"), tag: tr("tag"), age: tr("age") } },
      },
      {
        name: TEXT.maxInner[0],
        desc: TEXT.maxInner[1],
        control: { type: "slider", key: "maxInner", min: 8, max: 60, step: 2 },
      },
      {
        name: TEXT.maxOuter[0],
        desc: TEXT.maxOuter[1],
        control: { type: "slider", key: "maxOuter", min: 0, max: 120, step: 4 },
      },
      {
        name: TEXT.maxThird[0],
        desc: TEXT.maxThird[1],
        control: { type: "slider", key: "maxThird", min: 0, max: 120, step: 4 },
      },
      { name: TEXT.tilt[0], desc: TEXT.tilt[1], control: { type: "toggle", key: "tilt" } },
      { name: TEXT.spin[0], desc: TEXT.spin[1], control: { type: "toggle", key: "spin" } },
      { name: TEXT.missing[0], desc: TEXT.missing[1], control: { type: "toggle", key: "missing" } },
      { name: TEXT.attachments[0], desc: TEXT.attachments[1], control: { type: "toggle", key: "attachments" } },
      { name: TEXT.labels[0], desc: TEXT.labels[1], control: { type: "toggle", key: "labels" } },
      {
        name: TEXT.exclude[0],
        desc: TEXT.exclude[1],
        control: { type: "textarea", key: "exclude", placeholder: "Templates\nArchive", rows: 3 },
      },
    ];
  }

  getControlValue(key: string): unknown {
    return this.plugin.settings[key as keyof ArgusSettings];
  }

  async setControlValue(key: string, value: unknown) {
    const s = this.plugin.settings as unknown as Record<string, unknown>;
    s[key] = key === "color" ? (value === "age" || value === "tag" ? value : "folder") : value;
    await this.plugin.saveSettings();
  }

  /** Fallback for Obsidian before 1.13, which has no declarative settings. */
  display() {
    const { containerEl } = this;
    containerEl.empty();
    const s = this.plugin.settings;
    const TEXT = text();

    new Setting(containerEl)
      .setName(TEXT.color[0])
      .setDesc(TEXT.color[1])
      .addDropdown((d) =>
        d
          .addOption("folder", tr("folder"))
          .addOption("tag", tr("tag"))
          .addOption("age", tr("age"))
          .setValue(s.color)
          .onChange((v) => this.setControlValue("color", v))
      );

    const slider = (key: "maxInner" | "maxOuter" | "maxThird", min: number, max: number, step: number) => {
      const row = new Setting(containerEl).setName(`${TEXT[key][0]}: ${s[key]}`).setDesc(TEXT[key][1]);
      row.addSlider((sl) =>
        sl
          .setLimits(min, max, step)
          .setValue(s[key])
          .onChange(async (v) => {
            row.setName(`${TEXT[key][0]}: ${v}`);
            await this.setControlValue(key, v);
          })
      );
    };
    slider("maxInner", 8, 60, 2);
    slider("maxOuter", 0, 120, 4);
    slider("maxThird", 0, 120, 4);

    for (const key of ["tilt", "spin", "missing", "attachments", "labels"] as const) {
      new Setting(containerEl)
        .setName(TEXT[key][0])
        .setDesc(TEXT[key][1])
        .addToggle((t) => t.setValue(s[key]).onChange((v) => this.setControlValue(key, v)));
    }

    new Setting(containerEl)
      .setName(TEXT.exclude[0])
      .setDesc(TEXT.exclude[1])
      .addTextArea((t) =>
        t
          .setPlaceholder("Templates\nArchive")
          .setValue(s.exclude)
          .onChange((v) => this.setControlValue("exclude", v))
      );
  }
}

class ArgusView extends ItemView {
  private center: string | null = null;
  private prevCenter: string | null = null;
  private trail: string[] = [];
  private forward: string[] = [];
  private lastDpr = 0;
  private reverse: Reverse = new Map();
  private forwardIdx: Forward = new Map();
  private linksDirty = false;
  private canvas!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;
  private caption!: HTMLElement;
  private pinBtn!: HTMLElement;
  private backBtn!: HTMLElement;
  private fwdBtn!: HTMLElement;
  private pinned = false;
  private touch = false;
  private trailEl!: HTMLElement;
  private stars: Star[] = [];
  private leaving: Star[] = [];
  private hits: { s: Star; x: number; y: number }[] = [];
  private hover: Star | null = null;
  private px = 400; // side length of the canvas in CSS pixels
  private raf = 0;
  private last = 0;
  private tick = 0;
  private pr = 36;
  private centerDeg = 0;
  private bg: { x: number; y: number; r: number; ph: number }[] = [];
  private tex: { a: number; r0: number; r1: number }[] = [];
  private reduce = false;
  // tilt and rotation
  private tiltX = 0;
  private tiltY = 0;
  private rot = 0;
  private over = false;
  private mx = 0.5;
  private my = 0.5;
  private cX = 1;
  private sX = 0;
  private cY = 1;
  private sY = 0;
  // click fired, file still opening: polling must not turn the focus back
  private pendingPath: string | null = null;
  private pendingUntil = 0;

  constructor(leaf: WorkspaceLeaf, private plugin: ArgusPlugin) {
    super(leaf);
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
    try {
      const root = this.contentEl;
      root.empty();
      root.addClass("argus-root");
      this.canvas = root.createEl("canvas", {
        cls: "argus-canvas",
        attr: { tabindex: "0", role: "application", "aria-label": tr("canvasLabel") },
      });
      this.ctx = this.canvas.getContext("2d") as CanvasRenderingContext2D;
      const bar = root.createDiv({ cls: "argus-bar" });
      const button = (icon: string, label: string, fn: () => void) => {
        const b = bar.createDiv({ cls: "clickable-icon", attr: { "aria-label": label } });
        setIcon(b, icon);
        b.addEventListener("click", fn);
        return b;
      };
      this.backBtn = button("arrow-left", tr("goBack"), () => void this.goBack());
      this.fwdBtn = button("arrow-right", tr("goForward"), () => this.goForward());
      this.caption = bar.createDiv({ cls: "argus-caption", text: "Argus Graph", attr: { "aria-live": "polite" } });
      this.pinBtn = button("pin", tr("pin"), () => this.togglePin());
      this.pinBtn.addClass("argus-pin");
      button("camera", tr("snapshot"), () => void this.saveSnapshot());
      this.trailEl = root.createDiv({ cls: "argus-trail" });
      this.reduce = !!this.win().matchMedia?.("(prefers-reduced-motion: reduce)").matches;

      for (let i = 0; i < 110; i++) {
        const h = hash("bg" + i);
        this.bg.push({ x: h % W, y: (h >>> 9) % W, r: 0.4 + ((h >>> 18) % 10) / 12, ph: (h % 628) / 100 });
      }
      for (let i = 0; i < 170; i++) {
        const h = hash("fiber" + i);
        this.tex.push({ a: (i / 170) * Math.PI * 2 + ((h % 9) - 4) * 0.004, r0: 44 + (h % 22), r1: 110 + ((h >>> 8) % 62) });
      }

      const ro = new ResizeObserver(() => this.resize());
      ro.observe(root);
      this.register(() => ro.disconnect());
      this.resize();

      this.canvas.addEventListener("pointerdown", (ev) => {
        this.touch = ev.pointerType !== "mouse";
      });
      this.canvas.addEventListener("pointermove", (ev) => this.onMove(ev));
      this.canvas.addEventListener("pointerleave", (ev) => {
        this.over = false;
        // A finger lifting also fires pointerleave: keep the tapped star selected.
        if (ev.pointerType === "mouse") this.setHover(null);
      });
      this.canvas.addEventListener("click", (ev) => this.onClick(ev));
      this.canvas.addEventListener("contextmenu", (ev) => this.onContextMenu(ev));
      this.canvas.addEventListener("keydown", (ev) => this.onKey(ev));
      this.canvas.addEventListener("dragstart", (ev) => this.onDragStart(ev));

      this.reindex();
      // One note's links changed: update the indexes for that note only.
      this.registerEvent(
        this.app.metadataCache.on("resolve", (f) => {
          updateLinks(this.reverse, this.forwardIdx, f.path, Object.keys(this.app.metadataCache.resolvedLinks[f.path] ?? {}));
          this.linksDirty = true;
        })
      );
      // All pending changes are in: recompute the layout, but without gliding from the old centre.
      this.registerEvent(
        this.app.metadataCache.on("resolved", () => {
          if (!this.linksDirty) return;
          this.linksDirty = false;
          this.rebuild();
        })
      );
      // Deletes and renames touch other notes' links too, so rebuild the indexes then.
      const full = () => {
        this.reindex();
        this.rebuild();
      };
      this.registerEvent(this.app.vault.on("delete", full));
      this.registerEvent(
        this.app.vault.on("rename", (f, oldPath) => {
          // Follow the new name, so the old one does not linger in the focus or the trail.
          const moved = (p: string) => (p === oldPath ? f.path : p);
          if (this.center) this.center = moved(this.center);
          this.trail = this.trail.map(moved);
          this.forward = this.forward.map(moved);
          full();
          this.renderTrail();
        })
      );
      const sync = () => this.syncFocus();
      this.registerEvent(this.app.workspace.on("file-open", (f) => this.syncFocus(f)));
      this.registerEvent(this.app.workspace.on("active-leaf-change", sync));
      this.registerEvent(this.app.workspace.on("layout-change", sync));
      this.syncFocus();

      this.last = performance.now();
      this.raf = this.win().requestAnimationFrame(this.frame);
    } catch (e) {
      this.fail(e);
    }
  }

  async onClose() {
    this.win().cancelAnimationFrame(this.raf);
  }

  applySettings() {
    this.rebuild();
  }

  /** Show errors instead of an empty view. */
  private fail(e: unknown) {
    this.win().cancelAnimationFrame(this.raf);
    console.error("[Argus Graph]", e);
    const msg = e instanceof Error ? `${e.name}: ${e.message}\n${e.stack ?? ""}` : String(e);
    this.contentEl.empty();
    this.contentEl.createEl("pre", { text: "Argus Graph error\n" + msg, cls: "argus-error" });
  }

  private reindex() {
    const resolved = this.app.metadataCache.resolvedLinks;
    this.reverse = buildReverse(resolved);
    this.forwardIdx = buildForward(resolved);
  }

  /** The window this view lives in. Differs from the main window when the view is in a pop-out window. */
  private win(): Window {
    return this.containerEl.win ?? window;
  }

  togglePin() {
    this.pinned = !this.pinned;
    this.pinBtn.toggleClass("is-active", this.pinned);
    this.pinBtn.setAttr("aria-label", this.pinned ? tr("unpin") : tr("pin"));
    if (!this.pinned) this.syncFocus();
    this.app.workspace.requestSaveLayout();
  }

  private resize() {
    const avail = this.contentEl.clientWidth - 16;
    this.px = Math.max(200, Math.min(avail > 0 ? avail : 400, 640));
    const dpr = this.win().devicePixelRatio || 1;
    this.lastDpr = this.win().devicePixelRatio;
    this.canvas.style.width = this.px + "px";
    this.canvas.style.height = this.px + "px";
    this.canvas.width = Math.round(this.px * dpr);
    this.canvas.height = Math.round(this.px * dpr);
  }

  /** File of the most recently used editor view in the main area, regardless of which sidebar has focus. */
  private currentFile(): TFile | null {
    const ws = this.app.workspace;
    const v = ws.getMostRecentLeaf()?.view;
    if (v instanceof FileView && v.file instanceof TFile) return v.file;
    // Another view type was active last (e.g. a graph): take the last active file,
    // and on the very first run any open Markdown file in the main area.
    const active = ws.getActiveFile();
    if (active) return active;
    if (!this.center) {
      let found: TFile | null = null;
      ws.iterateRootLeaves((l) => {
        const lv = l.view;
        if (!found && lv instanceof FileView && lv.file instanceof TFile && lv.file.extension === "md") found = lv.file;
      });
      return found;
    }
    return null;
  }

  private syncFocus(opened?: TFile | null) {
    if (this.pinned) return;
    const f = opened ?? this.currentFile();
    if (!f || f.extension !== "md") return;
    if (this.pendingPath) {
      if (f.path === this.pendingPath || performance.now() > this.pendingUntil) this.pendingPath = null;
      else return;
    }
    this.setCenter(f.path);
  }

  /**
   * Moves the focus. "back" and "forward" walk the trail like a browser history,
   * every other move clears the forward list.
   */
  private setCenter(path: string, mode: "go" | "back" | "forward" = "go") {
    if (path === this.center) return;
    if (this.center) {
      this.trail = this.trail.filter((p) => p !== this.center && p !== path);
      if (mode === "back") this.forward.push(this.center);
      else this.trail.push(this.center);
      if (this.trail.length > TRAIL_MAX) this.trail.shift();
    }
    if (mode === "go") this.forward = [];
    if (mode === "forward") this.forward.pop();
    this.prevCenter = this.center;
    this.center = path;
    this.rebuild();
    this.renderTrail();
    this.app.workspace.requestSaveLayout();
  }

  goBack() {
    const p = this.trail[this.trail.length - 1];
    return p ? this.openNote(p, false, "back") : undefined;
  }

  goForward() {
    const p = this.forward[this.forward.length - 1];
    if (p) void this.openNote(p, false, "forward");
  }

  /** Kept by Obsidian in the workspace layout, so focus, trail and pin survive a restart. */
  getState(): Record<string, unknown> {
    return { ...super.getState(), center: this.center, trail: this.trail, pinned: this.pinned };
  }

  async setState(state: unknown, result: ViewStateResult): Promise<void> {
    const st = (state ?? {}) as { center?: unknown; trail?: unknown; pinned?: unknown };
    const exists = (p: unknown): p is string => typeof p === "string" && this.app.vault.getAbstractFileByPath(p) instanceof TFile;
    if (Array.isArray(st.trail)) this.trail = st.trail.filter(exists).slice(-TRAIL_MAX);
    if (st.pinned === true && exists(st.center)) {
      this.pinned = true;
      this.pinBtn?.addClass("is-active");
      this.pinBtn?.setAttr("aria-label", tr("unpin"));
      this.center = null;
      this.setCenter(st.center);
    }
    if (this.trailEl) this.renderTrail();
    await super.setState(state, result);
  }

  private renderTrail() {
    if (!this.trailEl) return;
    this.trailEl.empty();
    this.backBtn.toggleClass("is-disabled", this.trail.length === 0);
    this.fwdBtn.toggleClass("is-disabled", this.forward.length === 0);
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const p = this.trail[i];
      const chip = this.trailEl.createEl("button", { cls: "argus-chip", text: title(p) });
      chip.title = p;
      chip.addEventListener("click", (ev) => void this.openNote(p, !!Keymap.isModEvent(ev)));
    }
  }

  private hueFor(path: string): number {
    if (this.plugin.settings.color === "tag") {
      const f = this.app.vault.getAbstractFileByPath(path);
      const cache = f instanceof TFile ? this.app.metadataCache.getFileCache(f) : null;
      const tag = cache ? getAllTags(cache)?.[0] : undefined;
      return tag ? 25 + (hash(tag.toLowerCase()) % 190) : hueOf(path);
    }
    if (this.plugin.settings.color === "age") {
      const f = this.app.vault.getAbstractFileByPath(path);
      if (f instanceof TFile) {
        const days = Math.max(0, (Date.now() - f.stat.mtime) / 86400000);
        return 28 + Math.min(1, Math.log1p(days) / Math.log1p(365)) * 185;
      }
    }
    return hueOf(path);
  }

  private rebuild() {
    // Keep the selected star when only links or settings changed.
    const selected = this.prevCenter ? null : this.hover?.path;
    this.setHover(null);
    const old = new Map(this.stars.map((s) => [s.path, s]));
    if (!this.center) {
      this.leaving.push(...this.stars);
      this.stars = [];
      this.prevCenter = null;
      return;
    }
    const resolved = this.app.metadataCache.resolvedLinks;
    const s = this.plugin.settings;
    this.centerDeg = degree(resolved, this.reverse, this.center);
    const hidden = folderFilter(s.exclude);
    const next: Star[] = layout(this.center, resolved, this.reverse, {
      ...DEFAULT_OPTIONS,
      maxInner: s.maxInner,
      maxOuter: s.maxOuter,
      maxThird: s.maxThird,
      exclude: (p) => (!s.attachments && isAttachment(p)) || !!hidden?.(p),
      ghosts: s.missing ? Object.keys(this.app.metadataCache.unresolvedLinks[this.center] ?? {}) : [],
    }).map((n) => {
      const o = old.get(n.path);
      const fromOldCenter = n.path === this.prevCenter;
      return {
        ...n,
        hue: n.ghost ? 40 : this.hueFor(n.path),
        deg: n.ghost ? 0 : degree(resolved, this.reverse, n.path),
        phase: (hash(n.path) % 628) / 100,
        ca: o ? o.ca : n.angle,
        cr: o ? o.cr : fromOldCenter ? 0 : this.pr,
        al: o ? o.al : fromOldCenter ? 1 : 0,
        x: C,
        y: C,
        sc: 1,
      };
    });
    const keep = new Set(next.map((n) => n.path));
    for (const o of old.values()) if (!keep.has(o.path)) this.leaving.push(o);
    this.stars = next;
    this.prevCenter = null;
    this.setCaption(null);
    if (selected) this.setHover(next.find((n) => n.path === selected) ?? null);
  }

  private setCaption(s: Star | null) {
    if (!this.caption) return;
    if (!this.center) {
      this.caption.setText(tr("noFocus"));
      return;
    }
    if (!s) {
      this.caption.setText(`${title(this.center)} \u00B7 ${connections(this.centerDeg)}`);
      return;
    }
    if (s.ghost) {
      this.caption.setText(`${s.path} \u00B7 ${tr("missingNote")}`);
      return;
    }
    const rel =
      s.depth === 3
        ? tr("thirdRing")
        : s.depth === 2
        ? tr("secondRing")
        : s.kind === "both"
        ? tr("bothWays")
        : s.kind === "out"
        ? tr("linkedFromHere")
        : tr("linksHere");
    this.caption.setText(`${title(s.path)} \u00B7 ${connections(s.deg)} \u00B7 ${rel}${isAttachment(s.path) ? ` \u00B7 ${tr("attachment")}` : ""}`);
  }

  private setHover(s: Star | null) {
    if (s === this.hover) return;
    this.hover = s;
    this.canvas.style.cursor = s ? "pointer" : "default";
    this.canvas.draggable = !!s && !this.touch;
    this.setCaption(s);
  }

  /** Star at a screen position. Fingers get a larger hit radius than the mouse. */
  private hitAt(clientX: number, clientY: number, radius: number): Star | null {
    const r = this.canvas.getBoundingClientRect();
    const x = ((clientX - r.left) / r.width) * W;
    const y = ((clientY - r.top) / r.height) * W;
    let best: Star | null = null;
    let bd = radius * radius;
    for (const h of this.hits) {
      const d = (h.x - x) ** 2 + (h.y - y) ** 2;
      if (d < bd) {
        bd = d;
        best = h.s;
      }
    }
    return best;
  }

  private onMove(ev: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    this.over = true;
    this.mx = (ev.clientX - r.left) / r.width;
    this.my = (ev.clientY - r.top) / r.height;
    if (ev.pointerType !== "mouse") return;
    const s = this.hitAt(ev.clientX, ev.clientY, 13);
    const changed = s !== this.hover;
    this.setHover(s);
    if (s && changed && !s.ghost) this.preview(ev, s);
  }

  /** Ctrl/Cmd-hover shows Obsidian's page preview, like a link in the editor. */
  private preview(ev: MouseEvent, s: Star) {
    this.app.workspace.trigger("hover-link", {
      event: ev,
      source: VIEW_TYPE,
      hoverParent: this,
      targetEl: this.canvas,
      linktext: s.path,
      sourcePath: this.center ?? "",
    });
  }

  /**
   * Mouse: a click opens the star under the pointer.
   * Touch: the first tap selects a star and shows its name, a second tap on it opens it.
   */
  private onClick(ev: MouseEvent) {
    const s = this.hitAt(ev.clientX, ev.clientY, this.touch ? 22 : 13);
    if (!s) {
      if (this.touch) this.setHover(null);
      return;
    }
    if (this.touch && s !== this.hover) {
      this.setHover(s);
      return;
    }
    void this.openStar(s, ev);
  }

  private async openStar(s: Star, ev: MouseEvent | KeyboardEvent) {
    if (s.ghost) {
      // Creates the note the way a click on an unresolved link in the editor does.
      await this.app.workspace.openLinkText(s.path, this.center ?? "", Keymap.isModEvent(ev));
      return;
    }
    await this.openNote(s.path, !!Keymap.isModEvent(ev));
  }

  /** Arrow keys select a star, Enter opens it, Backspace goes back, Escape clears the selection. */
  private onKey(ev: KeyboardEvent) {
    const dir = KEYS[ev.key];
    if (dir) {
      const path = step(this.stars, this.hover?.path ?? null, dir);
      this.setHover(this.stars.find((s) => s.path === path) ?? null);
    } else if (ev.key === "Enter" && this.hover) {
      // Opening a note moves the keyboard focus to the editor: bring it back so you can keep walking.
      void this.openStar(this.hover, ev).then(() => this.canvas.focus());
    } else if (ev.key === "Backspace") {
      void this.goBack()?.then(() => this.canvas.focus());
    } else if (ev.key === "Escape" && this.hover) {
      this.setHover(null);
    } else {
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
  }

  private onContextMenu(ev: MouseEvent) {
    const s = this.hitAt(ev.clientX, ev.clientY, this.touch ? 22 : 13);
    if (!s) return;
    const f = this.app.vault.getAbstractFileByPath(s.path);
    if (!(f instanceof TFile)) return;
    ev.preventDefault();
    const ws = this.app.workspace;
    const menu = new Menu();
    menu.addItem((i) => i.setTitle(tr("focusHere")).setIcon("eye").onClick(() => void this.openNote(s.path, false)));
    menu.addItem((i) =>
      i.setTitle(tr("openNewTab")).setIcon("file-plus").onClick(() => void this.openNote(s.path, true))
    );
    menu.addItem((i) => i.setTitle(tr("openRight")).setIcon("separator-vertical").onClick(() => void ws.getLeaf("split").openFile(f)));
    menu.addItem((i) => i.setTitle(tr("openWindow")).setIcon("picture-in-picture-2").onClick(() => void ws.getLeaf("window").openFile(f)));
    menu.addItem((i) =>
      i
        .setTitle(tr("copyLink"))
        .setIcon("link")
        .onClick(async () => {
          await navigator.clipboard.writeText(this.app.fileManager.generateMarkdownLink(f, this.center ?? ""));
          new Notice(tr("linkCopied"));
        })
    );
    menu.addSeparator();
    // Lets Obsidian and other plugins add their file actions, such as reveal in file explorer.
    ws.trigger("file-menu", menu, f, "argus-graph", this.leaf);
    menu.showAtMouseEvent(ev);
  }

  /** Dragging a star into a note inserts a link to it. */
  private onDragStart(ev: DragEvent) {
    const s = this.hover;
    const f = s ? this.app.vault.getAbstractFileByPath(s.path) : null;
    if (!(f instanceof TFile) || !ev.dataTransfer) {
      ev.preventDefault();
      return;
    }
    ev.dataTransfer.setData("text/plain", this.app.fileManager.generateMarkdownLink(f, this.center ?? ""));
    ev.dataTransfer.effectAllowed = "copy";
  }

  /** Saves the current picture as a PNG next to your other attachments. */
  async saveSnapshot() {
    try {
      const blob = await new Promise<Blob | null>((res) => this.canvas.toBlob(res, "image/png"));
      if (!blob) throw new Error("empty canvas");
      const stamp = window.moment().format("YYYY-MM-DD HHmmss");
      const name = `Argus ${this.center ? title(this.center) : "Graph"} ${stamp}.png`.replace(/[\\/:*?"<>|#^[\]]/g, " ");
      const path = await this.app.fileManager.getAvailablePathForAttachment(name, this.center ?? "");
      await this.app.vault.createBinary(path, await blob.arrayBuffer());
      new Notice(tr("snapshotSaved", { path }));
    } catch (e) {
      console.error("[Argus Graph]", e);
      new Notice(tr("snapshotFailed"));
    }
  }

  /** Opens the note in the main area. The view's focus follows at once, without waiting for Obsidian's events. */
  private async openNote(path: string, newTab: boolean, mode: "go" | "back" | "forward" = "go") {
    const f = this.app.vault.getAbstractFileByPath(path);
    if (!(f instanceof TFile)) return;
    const ws = this.app.workspace;
    let leaf: WorkspaceLeaf | null = null;
    if (!newTab) {
      // Only replace a real file view, never e.g. a graph or this view itself.
      const recent = ws.getMostRecentLeaf();
      const pinned = (recent as unknown as { pinned?: boolean } | null)?.pinned;
      if (recent && recent !== this.leaf && recent.view instanceof FileView && !pinned) leaf = recent;
    }
    if (!leaf) leaf = ws.getLeaf("tab");
    this.pendingPath = path;
    this.pendingUntil = performance.now() + 1500;
    this.setCenter(path, mode);
    await leaf.openFile(f);
    ws.setActiveLeaf(leaf, { focus: false });
  }

  private frame = (now: number) => {
    this.raf = this.win().requestAnimationFrame(this.frame);
    if (!this.containerEl.isShown()) return;
    // Safety net: check the active note about three times a second in case an event is missed.
    if (++this.tick % 20 === 0) {
      this.syncFocus();
      // The window may have moved to a screen with a different pixel density.
      if (this.win().devicePixelRatio !== this.lastDpr) this.resize();
    }
    try {
      this.draw(now);
    } catch (e) {
      this.fail(e);
    }
  };

  /** Rotates a point of the eye plane (dx, dy, dz) around the tilt axes and projects it. */
  private proj(dx: number, dy: number, dz: number): [number, number, number] {
    const X1 = dx * this.cY + dz * this.sY;
    const Z1 = -dx * this.sY + dz * this.cY;
    const Y2 = dy * this.cX - Z1 * this.sX;
    const Z2 = dy * this.sX + Z1 * this.cX;
    const s = 520 / (520 + Z2);
    return [C + X1 * s, C + Y2 * s, s];
  }

  private place(a: number, r: number, z: number): [number, number, number] {
    const b = a + this.rot;
    return this.proj(Math.cos(b) * r, Math.sin(b) * r, z);
  }

  private draw(now: number) {
    const g = this.ctx;
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const t = now / 1000;
    const set = this.plugin.settings;
    const k = this.canvas.width / W;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;

    // animation state: everything glides exponentially towards its target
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

    // background and nebula
    g.fillStyle = "#03050a";
    g.fillRect(0, 0, W, W);
    const neb = g.createRadialGradient(C, C, 20, C, C, 200);
    neb.addColorStop(0, "rgba(150,95,35,0.42)");
    neb.addColorStop(0.5, "rgba(45,90,80,0.26)");
    neb.addColorStop(1, "rgba(10,20,40,0)");
    g.fillStyle = neb;
    g.fillRect(0, 0, W, W);

    g.globalCompositeOperation = "lighter";
    // distant stars drift the opposite way, which adds depth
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

    // positions for this frame
    const byPath = new Map<string, Star>();
    for (const s of this.stars) {
      const [x, y, sc] = this.place(s.ca, s.cr, Z[s.depth]);
      s.x = x;
      s.y = y;
      s.sc = sc;
      byPath.set(s.path, s);
    }
    this.hits = [];

    // outer ring: fine connections to the parent node
    g.lineWidth = 0.6;
    for (const s of this.stars) {
      if (s.depth === 1) continue;
      const par = byPath.get(s.parent as string);
      if (!par) continue;
      const a = (this.hover === s || this.hover === par ? 0.5 : s.depth === 2 ? 0.14 : 0.08) * Math.min(s.al, par.al);
      g.strokeStyle = `hsla(${s.hue},40%,70%,${a})`;
      g.beginPath();
      g.moveTo(par.x, par.y);
      g.lineTo(s.x, s.y);
      g.stroke();
    }

    // fibres and light particles: particles flow in link direction.
    for (const s of this.stars) {
      if (s.depth !== 1) continue;
      const hot = this.hover === s;
      const [x0, y0] = this.place(s.ca, pr, 0);
      const mid = (pr + s.cr) / 2;
      const [cx, cy] = this.place(s.ca + 0.07, mid, 0);
      g.strokeStyle = `hsla(${s.hue},65%,62%,${(hot ? 0.95 : 0.3) * s.al})`;
      g.lineWidth = hot ? 2.2 : s.kind === "both" ? 1.6 : 0.9;
      if (s.ghost) g.setLineDash([2, 4]);
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(cx, cy, s.x, s.y);
      g.stroke();
      g.setLineDash([]);
      if (s.ghost) continue;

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

    // stars, outgoing ones first, then current ones
    for (const l of this.leaving) {
      const [x, y, sc] = this.place(l.ca, l.cr, Z[l.depth]);
      if (l.ghost) continue;
      const size = SIZE[l.depth] * sc;
      g.globalAlpha = Math.max(0, l.al) * GLOW[l.depth];
      g.drawImage(sprite(l.hue), x - size, y - size, size * 2, size * 2);
    }
    for (const s of this.stars) {
      const hot = this.hover === s;
      const size =
        (SIZE[s.depth] + Math.min(s.deg, 20) * GROW[s.depth]) *
        (1 + 0.1 * Math.sin(t * 1.8 + s.phase)) *
        (hot ? 1.7 : 1) *
        s.sc;
      g.globalAlpha = (hot ? 1 : GLOW[s.depth]) * Math.min(1, s.al);
      if (s.ghost) {
        // a note that does not exist yet: a faint hollow star
        g.strokeStyle = `rgba(235,225,205,${hot ? 0.9 : 0.45})`;
        g.lineWidth = 1;
        g.setLineDash([2, 2]);
        g.beginPath();
        g.arc(s.x, s.y, size * 0.45, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
      } else if (isAttachment(s.path)) {
        // attachments: a small diamond with a soft glow
        const d = size * 0.42;
        g.drawImage(sprite(s.hue), s.x - size * 0.7, s.y - size * 0.7, size * 1.4, size * 1.4);
        g.fillStyle = `hsl(${s.hue},55%,72%)`;
        g.beginPath();
        g.moveTo(s.x, s.y - d);
        g.lineTo(s.x + d, s.y);
        g.lineTo(s.x, s.y + d);
        g.lineTo(s.x - d, s.y);
        g.fill();
      } else {
        g.drawImage(sprite(s.hue), s.x - size, s.y - size, size * 2, size * 2);
      }
      if (s.al > 0.6) this.hits.push({ s, x: s.x, y: s.y });
    }
    g.globalAlpha = 1;

    // pupil as a black hole with a glowing rim, squashed into an ellipse by the tilt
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
      g.fillText(tr("noConnections"), C, C + pr * this.cX + 28);
    }
    if (set.labels) {
      // permanent names for the inner ring, pointing outwards
      g.font = "9px Georgia, serif";
      g.fillStyle = "rgba(235,225,205,0.7)";
      for (const s of this.stars) {
        if (s.depth !== 1 || s === this.hover || s.al < 0.6) continue;
        const dx = s.x - C;
        const dy = s.y - C;
        const len = Math.hypot(dx, dy) || 1;
        const name = s.ghost ? s.path : title(s.path);
        g.textAlign = Math.abs(dx) < 8 ? "center" : dx > 0 ? "left" : "right";
        g.fillText(name.length > 18 ? name.slice(0, 17) + "\u2026" : name, s.x + (dx / len) * 13, s.y + (dy / len) * 13 + 3);
      }
      g.font = "12px Georgia, serif";
    }
    if (this.hover) {
      g.fillStyle = "rgba(235,225,205,0.9)";
      g.textAlign = this.hover.x > C ? "left" : "right";
      g.fillText(this.hover.ghost ? this.hover.path : title(this.hover.path), this.hover.x + (this.hover.x > C ? 12 : -12), this.hover.y + 4);
    }
  }
}
