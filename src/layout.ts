// Pure layout logic with no Obsidian dependency, so it stays testable.

export type ResolvedLinks = Record<string, Record<string, number>>;
export type Reverse = Map<string, Set<string>>;

export type NodeKind = "out" | "back" | "both";

export interface IrisNode {
  path: string;
  depth: 1 | 2 | 3;
  angle: number; // radians, 0 = right, -PI/2 = up
  radius: number;
  kind: NodeKind; // only relevant for depth 1
  parent?: string; // only for depth 2 and 3
  ghost?: boolean; // a link to a note that does not exist yet
}

export interface LayoutOptions {
  maxInner: number; // maximum number of nodes in the inner ring
  maxOuter: number; // maximum number of nodes in the outer ring
  perParent: number; // maximum children per inner node
  rInner: number;
  rOuter: number;
  maxThird: number; // maximum number of nodes in the third ring, 0 = no third ring
  rThird: number;
  /** Paths for which this returns true never appear in the rings. */
  exclude?: (path: string) => boolean;
  /** Link texts of notes the centre links to that do not exist yet. Shown at the end of the inner ring. */
  ghosts?: string[];
}

export const DEFAULT_OPTIONS: LayoutOptions = {
  maxInner: 36,
  maxOuter: 60,
  perParent: 3,
  rInner: 108,
  rOuter: 158,
  maxThird: 0,
  rThird: 204,
};

/** Forward index: source -> the set of notes it links to. Kept next to the backlink index so it can be updated per note. */
export type Forward = Map<string, Set<string>>;

export function buildForward(resolved: ResolvedLinks): Forward {
  const fwd: Forward = new Map();
  for (const src of Object.keys(resolved)) fwd.set(src, new Set(Object.keys(resolved[src])));
  return fwd;
}

/**
 * Updates both indexes after one note's links changed, instead of rebuilding them for the whole vault.
 * Pass an empty list for a deleted note.
 */
export function updateLinks(rev: Reverse, fwd: Forward, src: string, targets: string[]) {
  const before = fwd.get(src) ?? new Set<string>();
  const after = new Set(targets);
  for (const dst of before) {
    if (after.has(dst)) continue;
    const set = rev.get(dst);
    set?.delete(src);
    if (set && set.size === 0) rev.delete(dst);
  }
  for (const dst of after) {
    if (before.has(dst)) continue;
    let set = rev.get(dst);
    if (!set) {
      set = new Set();
      rev.set(dst, set);
    }
    set.add(src);
  }
  if (after.size === 0) fwd.delete(src);
  else fwd.set(src, after);
}

/** Backlink index: target -> all sources linking to it. */
export function buildReverse(resolved: ResolvedLinks): Reverse {
  const rev: Reverse = new Map();
  for (const src of Object.keys(resolved)) {
    for (const dst of Object.keys(resolved[src])) {
      let set = rev.get(dst);
      if (!set) {
        set = new Set();
        rev.set(dst, set);
      }
      set.add(src);
    }
  }
  return rev;
}

export function folderOf(path: string): string {
  const i = path.indexOf("/");
  return i === -1 ? "" : path.slice(0, i);
}

function outgoing(resolved: ResolvedLinks, path: string): string[] {
  return Object.keys(resolved[path] ?? {});
}

function incoming(rev: Reverse, path: string): string[] {
  return Array.from(rev.get(path) ?? []);
}

export function neighbours(resolved: ResolvedLinks, rev: Reverse, path: string): Set<string> {
  const s = new Set<string>([...outgoing(resolved, path), ...incoming(rev, path)]);
  s.delete(path);
  return s;
}

export function degree(resolved: ResolvedLinks, rev: Reverse, path: string): number {
  return neighbours(resolved, rev, path).size;
}

/** A placed star and the angular room its own neighbours may use. */
interface Slot {
  path: string;
  angle: number;
  width: number;
}

export function layout(
  center: string,
  resolved: ResolvedLinks,
  rev: Reverse,
  opts: LayoutOptions = DEFAULT_OPTIONS
): IrisNode[] {
  const out = new Set(outgoing(resolved, center));
  const back = new Set(incoming(rev, center));
  out.delete(center);
  back.delete(center);
  const ex = opts.exclude;
  if (ex) {
    for (const p of out) if (ex(p)) out.delete(p);
    for (const p of back) if (ex(p)) back.delete(p);
  }

  // Inner ring: on overflow, keep the most connected neighbours first.
  let inner = Array.from(new Set([...out, ...back]));
  if (inner.length > opts.maxInner) {
    inner = inner
      .map((p) => ({ p, d: degree(resolved, rev, p) }))
      .sort((a, b) => b.d - a.d || a.p.localeCompare(b.p))
      .slice(0, opts.maxInner)
      .map((x) => x.p);
  }
  // Angular order: same folders sit together, then alphabetical.
  inner.sort((a, b) => folderOf(a).localeCompare(folderOf(b)) || a.localeCompare(b));

  const ghosts = (opts.ghosts ?? [])
    .filter((g) => !ex?.(g))
    .slice(0, Math.max(0, opts.maxInner - inner.length))
    .sort((a, b) => a.localeCompare(b));
  const ring = [...inner, ...ghosts];
  const ghostSet = new Set(ghosts);

  const n = ring.length;
  const nodes: IrisNode[] = [];
  if (n === 0) return nodes;

  const step = (Math.PI * 2) / n;
  const start = -Math.PI / 2;
  const angleOf = new Map<string, number>();

  ring.forEach((p, i) => {
    const angle = start + i * step;
    angleOf.set(p, angle);
    if (ghostSet.has(p)) {
      nodes.push({ path: p, depth: 1, angle, radius: opts.rInner, kind: "out", ghost: true });
      return;
    }
    const kind: NodeKind = out.has(p) && back.has(p) ? "both" : out.has(p) ? "out" : "back";
    nodes.push({ path: p, depth: 1, angle, radius: opts.rInner, kind });
  });

  // Outer rings: neighbours of the ring before, each within its parent's angular sector.
  const taken = new Set<string>([center, ...inner]);
  const grow = (parents: Slot[], depth: 2 | 3, radius: number, max: number, perParent: number): Slot[] => {
    const slots: Slot[] = [];
    for (const parent of parents) {
      if (slots.length >= max) break;
      const kids = Array.from(neighbours(resolved, rev, parent.path))
        .filter((k) => !taken.has(k) && !ex?.(k))
        .map((k) => ({ k, d: degree(resolved, rev, k) }))
        .sort((a, b) => b.d - a.d || a.k.localeCompare(b.k))
        .slice(0, Math.min(perParent, max - slots.length));
      const m = kids.length;
      // spread over at most 80 % of the sector so neighbouring sectors stay clear
      const spread = parent.width * 0.8;
      kids.forEach(({ k }, j) => {
        taken.add(k);
        const angle = parent.angle + (m === 1 ? 0 : -spread / 2 + (spread * j) / (m - 1));
        slots.push({ path: k, angle, width: m === 1 ? parent.width : spread / (m - 1) });
        nodes.push({ path: k, depth, angle, radius, kind: "out", parent: parent.path });
      });
    }
    return slots;
  };
  const first = inner.map((p) => ({ path: p, angle: angleOf.get(p) as number, width: step }));
  const second = grow(first, 2, opts.rOuter, opts.maxOuter, opts.perParent);
  if (opts.maxThird > 0) grow(second, 3, opts.rThird, opts.maxThird, 2);
  return nodes;
}

export type Direction = "next" | "previous" | "outward" | "inward";

/**
 * The star a keyboard step leads to. "next" and "previous" walk around a ring,
 * "outward" and "inward" change rings along the branch. Returns the current star if there is nowhere to go.
 */
export function step(nodes: IrisNode[], current: string | null, dir: Direction): string | null {
  const cur = nodes.find((n) => n.path === current);
  if (!cur) return nodes.find((n) => n.depth === 1)?.path ?? null;
  if (dir === "inward") return cur.parent ?? cur.path;
  if (dir === "outward") return nodes.find((n) => n.parent === cur.path)?.path ?? cur.path;
  const ring = nodes.filter((n) => n.depth === cur.depth).sort((a, b) => a.angle - b.angle);
  const i = ring.indexOf(cur) + (dir === "next" ? 1 : -1);
  return ring[(i + ring.length) % ring.length].path;
}

/**
 * When each star joins the eye, given each note's own date: never before the star it hangs on.
 * Missing notes have no date and only belong to the present (Infinity).
 */
export function joinDates(nodes: IrisNode[], dateOf: (path: string) => number): Map<string, number> {
  const dates = new Map<string, number>();
  // parents come before their children in the layout
  for (const n of nodes) {
    dates.set(n.path, n.ghost ? Infinity : Math.max(dateOf(n.path), n.parent ? (dates.get(n.parent) ?? 0) : 0));
  }
  return dates;
}

/** The stops of the time slider: the end of every day on which something was added, oldest first. */
export function dayStops(dates: Iterable<number>): number[] {
  const days = new Set<number>();
  for (const d of dates) if (Number.isFinite(d)) days.add(new Date(d).setHours(23, 59, 59, 999));
  return [...days].sort((a, b) => a - b);
}

/** Everything that is not a Markdown note: images, PDFs, canvases and so on. */
export function isAttachment(path: string): boolean {
  return !/\.md$/i.test(path);
}

/** Parses the "excluded folders" setting into a predicate. One folder per line or comma separated. */
export function folderFilter(spec: string): ((path: string) => boolean) | undefined {
  const dirs = spec
    .split(/[\n,]/)
    .map((d) => d.trim().replace(/^\/+|\/+$/g, ""))
    .filter((d) => d.length > 0);
  if (dirs.length === 0) return undefined;
  return (path) => dirs.some((d) => path === d || path.startsWith(d + "/"));
}
