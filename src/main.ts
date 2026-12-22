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
import { day, initI18n, t as tr } from "./i18n";
import {
  DEFAULT_OPTIONS,
  Direction,
  Forward,
  IrisNode,
  Reverse,
  buildForward,
  buildReverse,
  dayStops,
  degree,
  folderFilter,
  folderOf,
  isAttachment,
  joinDates,
  layout,
  neighbours,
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
// 3D view: every ring is an orbit with its own inclination around its own axis (radians)
const ORBIT = {
  1: { inc: 0, axis: 0 },
  2: { inc: 0.32, axis: 0.6 },
  3: { inc: -0.38, axis: 2.3 },
};
const PITCH = -1.02; // start angle of the 3D view, 0 = from straight above
const PITCH_MIN = -1.5;
const FIT = 0.86; // shrinks the 3D orbits so near stars stay inside the picture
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
  view3d: boolean;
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
  view3d: false,
};

interface Star extends IrisNode {
  hue: number;
  /** when this star joined the eye, for time travel */
  born: number;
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
  /** distance behind the centre of the eye, negative = in front of it */
  z: number;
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

/** Projected point: x, y, scale, depth behind the centre of the eye. */
type Point = [number, number, number, number];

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
    each("time-travel", tr("timeTravel"), (v) => v.toggleTime());
    this.addCommand({ id: "toggle-3d", name: tr("toggle3d"), callback: () => void this.toggle3d() });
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

  async toggle3d() {
    this.settings.view3d = !this.settings.view3d;
    await this.saveSettings();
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
    view3d: [tr("view3d"), tr("view3dDesc")],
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
      { name: TEXT.view3d[0], desc: TEXT.view3d[1], control: { type: "toggle", key: "view3d" } },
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

    for (const key of ["view3d", "tilt", "spin", "missing", "attachments", "labels"] as const) {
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
  private indexDirty = false;
  private canvas!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;
  private caption!: HTMLElement;
  private pinBtn!: HTMLElement;
  private backBtn!: HTMLElement;
  private fwdBtn!: HTMLElement;
  private d3Btn!: HTMLElement;
  // time travel: stars that joined after `until` are hidden
  private timeBtn!: HTMLElement;
  private timeRow!: HTMLElement;
  private playBtn!: HTMLElement;
  private slider!: HTMLInputElement;
  private dateEl!: HTMLElement;
  private until = Infinity;
  private stops: number[] = [];
  private linkDates: number[] = [];
  private playing = false;
  private nextStep = 0;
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
  // 3D view: 0 = flat eye, 1 = full depth, glides in between
  private d3 = 0;
  private pitch = PITCH;
  private drag: { x: number; y: number; moved: boolean } | null = null;
  private dragged = false;
  private backdrop: HTMLCanvasElement | null = null;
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
      this.d3Btn = button("orbit", tr("toggle3d"), () => void this.plugin.toggle3d());
      this.d3Btn.addClass("argus-3d");
      this.timeBtn = button("history", tr("timeTravel"), () => this.toggleTime());
      button("camera", tr("snapshot"), () => void this.saveSnapshot());
      this.timeRow = root.createDiv({ cls: "argus-time is-off" });
      this.playBtn = this.timeRow.createDiv({ cls: "clickable-icon" });
      this.playBtn.addEventListener("click", () => this.play(!this.playing));
      this.slider = this.timeRow.createEl("input", { attr: { type: "range", min: "0", step: "1", "aria-label": tr("timeSlider") } });
      this.slider.addEventListener("input", () => {
        this.play(false);
        this.travel(Number(this.slider.value));
      });
      this.dateEl = this.timeRow.createDiv({ cls: "argus-date" });
      this.play(false);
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
        this.dragged = false;
        // In 3D, dragging the empty space (or anywhere with a finger) turns the eye.
        const free = this.touch || !this.hitAt(ev.clientX, ev.clientY, 13);
        this.drag = this.plugin.settings.view3d && ev.button === 0 && free ? { x: ev.clientX, y: ev.clientY, moved: false } : null;
      });
      this.canvas.addEventListener("pointerup", () => {
        this.canvas.removeClass("is-turning");
        this.dragged = !!this.drag?.moved;
        this.drag = null;
      });
      this.canvas.addEventListener("pointercancel", () => {
        this.canvas.removeClass("is-turning");
        this.drag = null;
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

      this.d3 = this.plugin.settings.view3d ? 1 : 0;
      this.show3d();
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
      // Only once per frame: deleting a folder sends one event for every note in it.
      const full = () => {
        this.indexDirty = true;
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
    this.show3d();
    this.rebuild();
  }

  private show3d() {
    const on = this.plugin.settings.view3d;
    this.d3Btn.toggleClass("is-active", on);
    this.canvas.toggleClass("is-3d", on);
    this.drag = null;
  }

  toggleTime() {
    const on = this.timeRow.hasClass("is-off");
    this.timeRow.toggleClass("is-off", !on);
    this.timeBtn.toggleClass("is-active", on);
    this.play(false);
    if (!on) this.travel(this.stops.length - 1);
  }

  private play(on: boolean) {
    this.playing = on && this.stops.length > 1;
    setIcon(this.playBtn, this.playing ? "pause" : "play");
    this.playBtn.setAttr("aria-label", this.playing ? tr("pause") : tr("play"));
    if (!this.playing) return;
    // at the end: start over from the oldest note
    if (this.until === Infinity) this.travel(0);
    this.nextStep = 0;
  }

  /** Shows the eye as of one stop of the slider. The last stop is the present. */
  private travel(i: number) {
    this.until = i >= this.stops.length - 1 ? Infinity : this.stops[i];
    if (this.hover && this.hover.born > this.until) this.setHover(null);
    this.showDate();
    if (!this.hover) this.setCaption(null);
  }

  private showDate() {
    const last = this.stops.length - 1;
    // the stop at or before the date shown, which stays the same when the eye moves on
    const i = this.until === Infinity ? last : this.stops.filter((s) => s <= this.until).length - 1;
    this.slider.max = String(Math.max(0, last));
    this.slider.value = String(Math.max(0, i));
    this.slider.disabled = last < 1;
    this.playBtn.toggleClass("is-disabled", last < 1);
    const label = this.until === Infinity ? tr("now") : day(this.until);
    this.dateEl.setText(label);
    this.slider.setAttr("aria-valuetext", label);
  }

  /** Connections of the note in focus at the date shown. */
  private linksThen(): number {
    return this.until === Infinity ? this.centerDeg : this.linkDates.filter((d) => d <= this.until).length;
  }

  /** The earlier of created and changed: copying or syncing a vault can reset the creation date. */
  private dateOf(path: string): number {
    const f = this.app.vault.getAbstractFileByPath(path);
    return f instanceof TFile ? Math.min(f.stat.ctime, f.stat.mtime) : 0;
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
    this.indexDirty = false;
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
    this.backdrop = null;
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
    if (this.indexDirty) this.reindex();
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
    const nodes = layout(this.center, resolved, this.reverse, {
      ...DEFAULT_OPTIONS,
      maxInner: s.maxInner,
      maxOuter: s.maxOuter,
      maxThird: s.maxThird,
      exclude: (p) => (!s.attachments && isAttachment(p)) || !!hidden?.(p),
      ghosts: s.missing ? Object.keys(this.app.metadataCache.unresolvedLinks[this.center] ?? {}) : [],
    });
    const dates = joinDates(nodes, (p) => this.dateOf(p));
    this.stops = dayStops(dates.values());
    this.linkDates = [...neighbours(resolved, this.reverse, this.center)].map((p) => this.dateOf(p));
    const next: Star[] = nodes.map((n) => {
      const o = old.get(n.path);
      const fromOldCenter = n.path === this.prevCenter;
      return {
        ...n,
        born: dates.get(n.path) ?? 0,
        hue: n.ghost ? 40 : this.hueFor(n.path),
        deg: n.ghost ? 0 : degree(resolved, this.reverse, n.path),
        phase: (hash(n.path) % 628) / 100,
        ca: o ? o.ca : n.angle,
        cr: o ? o.cr : fromOldCenter ? 0 : this.pr,
        al: o ? o.al : fromOldCenter ? 1 : 0,
        x: C,
        y: C,
        sc: 1,
        z: 0,
      };
    });
    const keep = new Set(next.map((n) => n.path));
    for (const o of old.values()) if (!keep.has(o.path)) this.leaving.push(o);
    this.stars = next;
    this.prevCenter = null;
    this.showDate();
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
      this.caption.setText(`${title(this.center)} \u00B7 ${connections(this.linksThen())}`);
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
    this.canvas.style.cursor = s ? "pointer" : "";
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
    if (this.drag && this.turn(ev)) return;
    if (ev.pointerType !== "mouse") return;
    const s = this.hitAt(ev.clientX, ev.clientY, 13);
    const changed = s !== this.hover;
    this.setHover(s);
    if (s && changed && !s.ghost) this.preview(ev, s);
  }

  /** Turns the 3D view with the pointer. Returns true once the pointer moved far enough to count as a drag. */
  private turn(ev: PointerEvent): boolean {
    const d = this.drag;
    if (!d || !(ev.buttons & 1)) {
      this.drag = null;
      return false;
    }
    const dx = ev.clientX - d.x;
    const dy = ev.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return false;
    if (!d.moved) {
      this.canvas.setPointerCapture(ev.pointerId);
      this.setHover(null);
      this.canvas.addClass("is-turning");
    }
    d.moved = true;
    d.x = ev.clientX;
    d.y = ev.clientY;
    this.rotate(dx, dy);
    return true;
  }

  /** Moves the near side of the orbits by about that many CSS pixels. */
  private rotate(dx: number, dy: number) {
    const f = 3 / this.px;
    this.rot -= dx * f;
    this.pitch = Math.min(0, Math.max(PITCH_MIN, this.pitch + dy * f));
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
    // The click that ends a drag is not meant for the star under it.
    if (this.dragged) {
      this.dragged = false;
      return;
    }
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

  /** Arrow keys select a star, Enter opens it, Backspace goes back, Escape clears the selection. Shift+arrows turn the 3D view. */
  private onKey(ev: KeyboardEvent) {
    const dir = KEYS[ev.key];
    if (dir && ev.shiftKey && this.plugin.settings.view3d) {
      const n = this.px / 20;
      this.rotate(dir === "next" ? n : dir === "previous" ? -n : 0, dir === "inward" ? n : dir === "outward" ? -n : 0);
    } else if (dir) {
      const path = step(this.stars.filter((s) => s.born <= this.until), this.hover?.path ?? null, dir);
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
      if (this.indexDirty) this.rebuild();
      if (this.playing && now >= this.nextStep) this.advance(now);
      this.draw(now);
    } catch (e) {
      this.fail(e);
    }
  };

  /** Next stop of the time lapse. The whole growth takes about eight seconds, however many days it covers. */
  private advance(now: number) {
    if (this.nextStep > 0) this.travel(Number(this.slider.value) + 1);
    this.nextStep = now + Math.min(600, Math.max(80, 8000 / this.stops.length));
    if (this.until === Infinity) this.play(false);
  }

  /** Rotates a point of the eye plane (dx, dy, dz) around the tilt axes and projects it: x, y, scale, depth. */
  private proj(dx: number, dy: number, dz: number): Point {
    const X1 = dx * this.cY + dz * this.sY;
    const Z1 = -dx * this.sY + dz * this.cY;
    const Y2 = dy * this.cX - Z1 * this.sX;
    const Z2 = dy * this.sX + Z1 * this.cX;
    const s = 520 / (520 + Z2);
    return [C + X1 * s, C + Y2 * s, s, Z2];
  }

  /** Position on a ring. The flat eye stacks the rings behind each other, the 3D view inclines them as orbits. */
  private place(a: number, r: number, ring: 1 | 2 | 3): Point {
    const d = this.d3;
    if (d === 0) return this.proj(Math.cos(a + this.rot) * r, Math.sin(a + this.rot) * r, Z[ring]);
    const { inc, axis } = ORBIT[ring];
    const q = r * (1 - (1 - FIT) * d);
    // along the inclination axis, and across it
    const u = Math.cos(a - axis) * q;
    const v = Math.sin(a - axis) * q;
    const w = v * Math.cos(inc * d);
    const b = axis + this.rot;
    return this.proj(u * Math.cos(b) - w * Math.sin(b), u * Math.sin(b) + w * Math.cos(b), v * Math.sin(inc * d) + Z[ring] * (1 - d));
  }

  /** Background and nebula never change, so they are painted once per size. */
  private paintBackdrop(): HTMLCanvasElement {
    const c = createEl("canvas");
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    const g = c.getContext("2d") as CanvasRenderingContext2D;
    g.scale(c.width / W, c.height / W);
    g.fillStyle = "#03050a";
    g.fillRect(0, 0, W, W);
    const neb = g.createRadialGradient(C, C, 20, C, C, 200);
    neb.addColorStop(0, "rgba(150,95,35,0.42)");
    neb.addColorStop(0.5, "rgba(45,90,80,0.26)");
    neb.addColorStop(1, "rgba(10,20,40,0)");
    g.fillStyle = neb;
    g.fillRect(0, 0, W, W);
    return c;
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
    const target = 30 + Math.min(this.linksThen(), 30) * 0.6;
    this.pr += (target - this.pr) * (this.reduce ? 1 : 1 - Math.exp(-dt * 4));
    const pr = this.pr;

    const moving = !this.reduce;
    let tx = 0;
    let ty = 0;
    if (set.tilt && moving) {
      if (set.view3d) {
        // a gentle sway that rests while the pointer is over the eye, so stars hold still
        if (!this.over) {
          tx = 0.05 * Math.sin(t * 0.4);
          ty = 0.08 * Math.sin(t * 0.27 + 1);
        }
      } else if (this.over) {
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
    const goal = set.view3d ? 1 : 0;
    this.d3 += (goal - this.d3) * (this.reduce ? 1 : 1 - Math.exp(-dt * 5));
    if (Math.abs(goal - this.d3) < 0.002) this.d3 = goal;
    const d3 = this.d3;
    const pitch = this.tiltX + this.pitch * d3;
    this.cX = Math.cos(pitch);
    this.sX = Math.sin(pitch);
    this.cY = Math.cos(this.tiltY);
    this.sY = Math.sin(this.tiltY);
    if (set.spin && moving && !this.hover && !this.drag) this.rot += dt * 0.012;

    for (const s of this.stars) {
      s.ca += wrapPi(s.angle - s.ca) * ek;
      s.cr += (s.radius - s.cr) * ek;
      s.al += ((s.born <= this.until ? 1 : 0) - s.al) * ek;
    }
    for (let i = this.leaving.length - 1; i >= 0; i--) {
      const l = this.leaving[i];
      l.cr += (pr * 0.3 - l.cr) * ek;
      l.al -= this.reduce ? 1 : dt * 3.2;
      if (l.al <= 0) this.leaving.splice(i, 1);
    }

    this.backdrop ??= this.paintBackdrop();
    g.drawImage(this.backdrop, 0, 0, W, W);

    g.globalCompositeOperation = "lighter";
    // distant stars drift the opposite way, which adds depth
    const ox = -this.tiltY * 26;
    const oy = this.tiltX * 26;
    for (const b of this.bg) {
      g.globalAlpha = 0.25 + 0.2 * Math.sin(t * 1.3 + b.ph);
      g.fillStyle = "#cfe3ff";
      g.fillRect(b.x + ox, b.y + oy, b.r, b.r);
    }
    g.globalAlpha = 1;

    // positions for this frame
    const byPath = new Map<string, Star>();
    for (const s of [...this.leaving, ...this.stars]) {
      [s.x, s.y, s.sc, s.z] = this.place(s.ca, s.cr, s.depth);
      byPath.set(s.path, s);
    }
    this.hits = [];

    // Everything glows additively, so only the pupil hides things: what lies behind it is drawn first.
    // The flat eye has no front half, there the pupil covers everything.
    const solid = d3 > 0.3;
    this.drawHalf(g, t, byPath, solid ? "back" : "all");
    this.drawPupil(g, t, d3);
    if (solid) {
      g.globalCompositeOperation = "lighter";
      this.drawHalf(g, t, byPath, "front");
      g.globalCompositeOperation = "source-over";
    }
    g.globalAlpha = 1;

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

  /** Fibres, light particles and stars on one side of the pupil, or all of them. */
  private drawHalf(g: CanvasRenderingContext2D, t: number, byPath: Map<string, Star>, half: "all" | "back" | "front") {
    const d3 = this.d3;
    const pr = this.pr;
    const here = (z: number) => half === "all" || z < 0 === (half === "front");
    // far things are dimmer and smaller in 3D
    const fog = (sc: number) => 1 - d3 * (1 - Math.min(1, Math.max(0.3, (sc - 0.55) / 0.5)));

    g.globalAlpha = 0.07;
    g.strokeStyle = "#e8d6a8";
    g.lineWidth = 0.7;
    g.beginPath();
    for (const f of this.tex) {
      const [x0, y0, , z] = this.place(f.a - this.rot * 0.4, f.r0, 1);
      if (!here(z)) continue;
      const [x1, y1] = this.place(f.a - this.rot * 0.4, f.r1, 1);
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
    }
    g.stroke();

    if (d3 > 0) {
      // the orbits themselves, so the inclination of each ring is readable
      const radius = { 1: DEFAULT_OPTIONS.rInner, 2: DEFAULT_OPTIONS.rOuter, 3: DEFAULT_OPTIONS.rThird };
      const used = new Set(this.stars.map((s) => s.depth));
      g.globalAlpha = 0.16 * d3;
      g.beginPath();
      for (const ring of used) {
        let pen = false;
        for (let i = 0; i <= 72; i++) {
          const [x, y, , z] = this.place((i / 72) * Math.PI * 2, radius[ring], ring);
          if (pen) g.lineTo(x, y);
          else g.moveTo(x, y);
          pen = here(z);
        }
      }
      g.stroke();
    }
    g.globalAlpha = 1;

    // outer rings: fine connections to the parent node
    g.lineWidth = 0.6;
    for (const s of this.stars) {
      if (s.depth === 1) continue;
      const par = byPath.get(s.parent as string);
      if (!par || !here((par.z + s.z) / 2)) continue;
      const a = (this.hover === s || this.hover === par ? 0.5 : s.depth === 2 ? 0.14 : 0.08) * Math.min(s.al, par.al);
      g.strokeStyle = `hsla(${s.hue},40%,70%,${a})`;
      g.beginPath();
      g.moveTo(par.x, par.y);
      g.lineTo(s.x, s.y);
      g.stroke();
    }

    // fibres and light particles: particles flow in link direction.
    for (const s of this.stars) {
      if (s.depth !== 1 || !here(s.z)) continue;
      const hot = this.hover === s;
      const [x0, y0] = this.place(s.ca, pr, 1);
      const mid = (pr + s.cr) / 2;
      const [cx, cy] = this.place(s.ca + 0.07, mid, 1);
      g.strokeStyle = `hsla(${s.hue},65%,62%,${(hot ? 0.95 : 0.3 * fog(s.sc)) * s.al})`;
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
        g.globalAlpha = s.al * fog(s.sc);
        g.drawImage(sprite(s.hue), x - 3.5, y - 3.5, 7, 7);
      }
      g.globalAlpha = 1;
    }

    // stars, outgoing ones first, then current ones
    for (const l of this.leaving) {
      // they sink into the pupil, so it has to cover them
      if (l.ghost || half === "front") continue;
      const size = SIZE[l.depth] * l.sc;
      g.globalAlpha = Math.max(0, l.al) * GLOW[l.depth];
      g.drawImage(sprite(l.hue), l.x - size, l.y - size, size * 2, size * 2);
    }
    for (const s of this.stars) {
      if (!here(s.z)) continue;
      const hot = this.hover === s;
      const size =
        (SIZE[s.depth] + Math.min(s.deg, 20) * GROW[s.depth]) *
        (1 + 0.1 * Math.sin(t * 1.8 + s.phase)) *
        (hot ? 1.7 : 1) *
        s.sc *
        (1 + (s.sc - 1) * d3);
      g.globalAlpha = (hot ? 1 : GLOW[s.depth] * fog(s.sc)) * Math.min(1, s.al);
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
      // a star behind the pupil cannot be pointed at
      const covered = half === "back" && Math.hypot(s.x - C, s.y - C) < pr;
      if (s.al > 0.6 && !covered) this.hits.push({ s, x: s.x, y: s.y });
    }
    g.globalAlpha = 1;
  }

  /** The pupil: a black hole with a glowing rim. Flat it tilts with the eye, in 3D it is a sphere. */
  private drawPupil(g: CanvasRenderingContext2D, t: number, d3: number) {
    const pr = this.pr;
    g.save();
    g.translate(C, C);
    g.scale(this.cY + (1 - this.cY) * d3, this.cX + (1 - this.cX) * d3);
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
  }
}
