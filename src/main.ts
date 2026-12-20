import { ItemView, Plugin, TFile, WorkspaceLeaf, debounce, Keymap } from "obsidian";
import { IrisNode, Reverse, buildReverse, degree, folderOf, layout } from "./layout";

const VIEW_TYPE = "argus-graph-view";
const W = 400; // Zeichenfläche in festen Einheiten, wird auf die Pixelgröße skaliert
const C = W / 2;

interface Star extends IrisNode {
  hue: number;
  deg: number;
  phase: number;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Ordner -> Farbton im Bereich echter Augenfarben (Bernstein über Grün bis Blau). */
function hueOf(path: string): number {
  return 25 + (hash(folderOf(path)) % 190);
}

function title(path: string): string {
  return path.replace(/\.md$/, "").split("/").pop() ?? path;
}

const spriteCache = new Map<number, HTMLCanvasElement>();
/** Weicher Leuchtpunkt, einmal je Farbton vorgerendert. */
function sprite(hue: number): HTMLCanvasElement {
  const key = Math.round(hue);
  let c = spriteCache.get(key);
  if (c) return c;
  c = document.createElement("canvas");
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
  async onload() {
    this.registerView(VIEW_TYPE, (leaf) => new ArgusView(leaf));
    this.addRibbonIcon("eye", "Open Argus Graph", () => this.activate());
    this.addCommand({
      id: "open-argus-graph",
      name: "Open Argus Graph",
      callback: () => this.activate(),
    });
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
}

class ArgusView extends ItemView {
  private center: string | null = null;
  private reverse: Reverse = new Map();
  private canvas!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;
  private caption!: HTMLElement;
  private stars: Star[] = [];
  private hits: { s: Star; x: number; y: number }[] = [];
  private hover: Star | null = null;
  private px = 400; // Kantenlänge der Zeichenfläche in CSS-Pixeln
  private raf = 0;
  private t0 = 0;
  private pr = 36;
  private centerDeg = 0;
  private bg: { x: number; y: number; r: number; ph: number }[] = [];
  private tex: { a: number; r0: number; r1: number }[] = [];

  constructor(leaf: WorkspaceLeaf) {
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
      this.canvas = root.createEl("canvas", { cls: "argus-canvas" });
      this.ctx = this.canvas.getContext("2d") as CanvasRenderingContext2D;
      this.caption = root.createDiv({ cls: "argus-caption", text: "Argus Graph" });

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

      this.canvas.addEventListener("pointermove", (ev) => this.onMove(ev));
      this.canvas.addEventListener("pointerleave", () => this.setHover(null));
      this.canvas.addEventListener("click", (ev) => {
        if (this.hover) this.openNote(this.hover.path, ev);
      });

      const refresh = debounce(
        () => {
          this.reverse = buildReverse(this.app.metadataCache.resolvedLinks);
          this.rebuild();
        },
        400,
        true
      );
      this.reverse = buildReverse(this.app.metadataCache.resolvedLinks);
      this.registerEvent(this.app.metadataCache.on("resolved", refresh));
      this.registerEvent(this.app.workspace.on("file-open", (f) => this.follow(f)));
      this.registerEvent(
        this.app.workspace.on("active-leaf-change", () => {
          if (this.app.workspace.getActiveViewOfType(ArgusView)) return;
          this.follow(this.app.workspace.getActiveFile());
        })
      );
      this.follow(this.app.workspace.getActiveFile());

      this.raf = requestAnimationFrame(this.frame);
    } catch (e) {
      this.fail(e);
    }
  }

  async onClose() {
    cancelAnimationFrame(this.raf);
  }

  /** Fehler sichtbar machen, statt eine leere Ansicht zu zeigen. */
  private fail(e: unknown) {
    cancelAnimationFrame(this.raf);
    console.error("[Argus Graph]", e);
    const msg = e instanceof Error ? `${e.name}: ${e.message}\n${e.stack ?? ""}` : String(e);
    this.contentEl.empty();
    this.contentEl.createEl("pre", { text: "Argus Graph error\n" + msg, cls: "argus-error" });
  }

  private resize() {
    const avail = this.contentEl.clientWidth - 16;
    this.px = Math.max(200, Math.min(avail > 0 ? avail : 400, 640));
    const dpr = window.devicePixelRatio || 1;
    this.canvas.style.width = this.px + "px";
    this.canvas.style.height = this.px + "px";
    this.canvas.width = Math.round(this.px * dpr);
    this.canvas.height = Math.round(this.px * dpr);
  }

  private follow(f: TFile | null) {
    if (!f || f.extension !== "md") return;
    if (f.path === this.center) return;
    this.center = f.path;
    this.rebuild();
  }

  private rebuild() {
    this.hover = null;
    if (!this.center) {
      this.stars = [];
      return;
    }
    const resolved = this.app.metadataCache.resolvedLinks;
    this.centerDeg = degree(resolved, this.reverse, this.center);
    this.stars = layout(this.center, resolved, this.reverse).map((n) => ({
      ...n,
      hue: hueOf(n.path),
      deg: degree(resolved, this.reverse, n.path),
      phase: (hash(n.path) % 628) / 100,
    }));
    this.t0 = performance.now();
    this.setCaption(null);
  }

  private setCaption(s: Star | null) {
    if (!this.center) {
      this.caption.setText("No note in focus");
      return;
    }
    if (!s) {
      this.caption.setText(`${title(this.center)} \u00B7 ${this.centerDeg} connections`);
      return;
    }
    const rel =
      s.depth === 2
        ? "second ring"
        : s.kind === "both"
        ? "links both ways"
        : s.kind === "out"
        ? "linked from here"
        : "links here";
    this.caption.setText(`${title(s.path)} \u00B7 ${s.deg} connections \u00B7 ${rel}`);
  }

  private setHover(s: Star | null) {
    if (s === this.hover) return;
    this.hover = s;
    this.canvas.style.cursor = s ? "pointer" : "default";
    this.setCaption(s);
  }

  private onMove(ev: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    const x = ((ev.clientX - r.left) * W) / r.width;
    const y = ((ev.clientY - r.top) * W) / r.height;
    let best: Star | null = null;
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

  private openNote(path: string, ev: MouseEvent) {
    const f = this.app.vault.getAbstractFileByPath(path);
    if (!(f instanceof TFile)) return;
    const leaf = this.app.workspace.getLeaf(Keymap.isModEvent(ev) ? "tab" : false);
    leaf.openFile(f);
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    if (!this.containerEl.isShown()) return;
    try {
      this.draw(now);
    } catch (e) {
      this.fail(e);
    }
  };

  private draw(now: number) {
    const g = this.ctx;
    const t = now / 1000;
    const k = (this.canvas.width / W) as number;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;

    // Hintergrund und Nebel
    g.fillStyle = "#03050a";
    g.fillRect(0, 0, W, W);
    const neb = g.createRadialGradient(C, C, 20, C, C, 200);
    neb.addColorStop(0, "rgba(150,95,35,0.42)");
    neb.addColorStop(0.5, "rgba(45,90,80,0.26)");
    neb.addColorStop(1, "rgba(10,20,40,0)");
    g.fillStyle = neb;
    g.fillRect(0, 0, W, W);

    g.globalCompositeOperation = "lighter";
    for (const b of this.bg) {
      g.globalAlpha = 0.25 + 0.2 * Math.sin(t * 1.3 + b.ph);
      g.fillStyle = "#cfe3ff";
      g.fillRect(b.x, b.y, b.r, b.r);
    }
    g.globalAlpha = 0.07;
    g.strokeStyle = "#e8d6a8";
    g.lineWidth = 0.7;
    g.beginPath();
    for (const f of this.tex) {
      g.moveTo(C + Math.cos(f.a) * f.r0, C + Math.sin(f.a) * f.r0);
      g.lineTo(C + Math.cos(f.a) * f.r1, C + Math.sin(f.a) * f.r1);
    }
    g.stroke();
    g.globalAlpha = 1;

    // Pupille weitet sich sanft mit der Zahl der Verbindungen: 30 bis 48.
    const target = 30 + Math.min(this.centerDeg, 30) * 0.6;
    this.pr += (target - this.pr) * 0.07;
    const pr = this.pr;

    // Einblendung: Sterne wandern beim Fokuswechsel von der Pupille nach außen.
    const p = Math.min(1, (performance.now() - this.t0) / 700);
    const ease = 1 - Math.pow(1 - p, 3);

    const at = (s: Star, scale = 1): [number, number] => {
      const r = (pr + (s.radius - pr) * ease) * scale;
      return [C + Math.cos(s.angle) * r, C + Math.sin(s.angle) * r];
    };
    const byPath = new Map<string, Star>();
    this.stars.forEach((s) => byPath.set(s.path, s));
    this.hits = [];

    // Äußerer Ring: feine Verbindungen zum Elternknoten
    g.lineWidth = 0.6;
    for (const s of this.stars) {
      if (s.depth !== 2) continue;
      const par = byPath.get(s.parent as string);
      if (!par) continue;
      const [x0, y0] = at(par);
      const [x1, y1] = at(s);
      g.strokeStyle = `hsla(${s.hue},40%,70%,${this.hover === s || this.hover === par ? 0.5 : 0.14})`;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
    }

    // Fasern und Lichtteilchen: Teilchen fließen in Linkrichtung.
    for (const s of this.stars) {
      if (s.depth !== 1) continue;
      const hot = this.hover === s;
      const a0 = s.angle;
      const x0 = C + Math.cos(a0) * pr;
      const y0 = C + Math.sin(a0) * pr;
      const [x1, y1] = at(s);
      const cx = C + Math.cos(a0 + 0.07) * ((pr + s.radius * ease) / 2);
      const cy = C + Math.sin(a0 + 0.07) * ((pr + s.radius * ease) / 2);
      g.strokeStyle = `hsla(${s.hue},65%,62%,${hot ? 0.95 : 0.3})`;
      g.lineWidth = hot ? 2.2 : s.kind === "both" ? 1.6 : 0.9;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(cx, cy, x1, y1);
      g.stroke();

      const flows = s.kind === "both" ? [0, 1] : [s.kind === "out" ? 0 : 1];
      for (const dir of flows) {
        let u = (t * 0.22 + s.phase * 0.37 + dir * 0.5) % 1;
        if (dir === 1) u = 1 - u;
        const v = 1 - u;
        const x = v * v * x0 + 2 * v * u * cx + u * u * x1;
        const y = v * v * y0 + 2 * v * u * cy + u * u * y1;
        g.drawImage(sprite(s.hue), x - 3.5, y - 3.5, 7, 7);
      }
    }

    // Sterne
    for (const s of this.stars) {
      const hot = this.hover === s;
      const [x, y] = at(s);
      const base = s.depth === 1 ? 11 : 6;
      const size = (base + Math.min(s.deg, 20) * (s.depth === 1 ? 0.7 : 0.35)) * (1 + 0.1 * Math.sin(t * 1.8 + s.phase)) * (hot ? 1.7 : 1);
      g.globalAlpha = s.depth === 1 ? 1 : 0.75;
      g.drawImage(sprite(s.hue), x - size, y - size, size * 2, size * 2);
      this.hits.push({ s, x, y });
    }
    g.globalAlpha = 1;

    // Pupille als Schwarzes Loch mit leuchtendem Rand
    const ring = g.createRadialGradient(C, C, pr * 0.85, C, C, pr * 1.6);
    ring.addColorStop(0, "rgba(255,190,90,0.0)");
    ring.addColorStop(0.18, `rgba(255,200,110,${0.55 + 0.1 * Math.sin(t * 1.5)})`);
    ring.addColorStop(1, "rgba(255,150,60,0)");
    g.fillStyle = ring;
    g.beginPath();
    g.arc(C, C, pr * 1.6, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#000";
    g.beginPath();
    g.arc(C, C, pr, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(255,215,140,0.55)";
    g.lineWidth = 1;
    g.stroke();

    // Beschriftung
    g.font = "12px Georgia, serif";
    g.textAlign = "center";
    g.fillStyle = "rgba(235,225,205,0.9)";
    if (this.hover) {
      const [x, y] = at(this.hover);
      g.textAlign = x > C ? "left" : "right";
      g.fillText(title(this.hover.path), x + (x > C ? 12 : -12), y + 4);
    }
  }
}
