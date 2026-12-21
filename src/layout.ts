// Pure layout logic with no Obsidian dependency, so it stays testable.

export type ResolvedLinks = Record<string, Record<string, number>>;
export type Reverse = Map<string, Set<string>>;

export type NodeKind = "out" | "back" | "both";

export interface IrisNode {
  path: string;
  depth: 1 | 2;
  angle: number; // radians, 0 = right, -PI/2 = up
  radius: number;
  kind: NodeKind; // only relevant for depth 1
  parent?: string; // only for depth 2
}

export interface LayoutOptions {
  maxInner: number; // maximum number of nodes in the inner ring
  maxOuter: number; // maximum number of nodes in the outer ring
  perParent: number; // maximum children per inner node
  rInner: number;
  rOuter: number;
  /** Paths for which this returns true never appear in the rings. */
  exclude?: (path: string) => boolean;
}

export const DEFAULT_OPTIONS: LayoutOptions = {
  maxInner: 36,
  maxOuter: 60,
  perParent: 3,
  rInner: 108,
  rOuter: 158,
};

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

function neighbours(resolved: ResolvedLinks, rev: Reverse, path: string): Set<string> {
  const s = new Set<string>([...outgoing(resolved, path), ...incoming(rev, path)]);
  s.delete(path);
  return s;
}

export function degree(resolved: ResolvedLinks, rev: Reverse, path: string): number {
  return neighbours(resolved, rev, path).size;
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

  const n = inner.length;
  const nodes: IrisNode[] = [];
  if (n === 0) return nodes;

  const step = (Math.PI * 2) / n;
  const start = -Math.PI / 2;
  const innerSet = new Set(inner);
  const angleOf = new Map<string, number>();

  inner.forEach((p, i) => {
    const angle = start + i * step;
    angleOf.set(p, angle);
    const kind: NodeKind = out.has(p) && back.has(p) ? "both" : out.has(p) ? "out" : "back";
    nodes.push({ path: p, depth: 1, angle, radius: opts.rInner, kind });
  });

  // Outer ring: neighbours of neighbours, each within its parent's angular sector.
  const taken = new Set<string>([center, ...inner]);
  let outerCount = 0;
  for (const parent of inner) {
    if (outerCount >= opts.maxOuter) break;
    const kids = Array.from(neighbours(resolved, rev, parent))
      .filter((k) => !taken.has(k) && !innerSet.has(k) && !ex?.(k))
      .map((k) => ({ k, d: degree(resolved, rev, k) }))
      .sort((a, b) => b.d - a.d || a.k.localeCompare(b.k))
      .slice(0, opts.perParent);
    const m = kids.length;
    const pa = angleOf.get(parent) as number;
    kids.forEach(({ k }, j) => {
      if (outerCount >= opts.maxOuter) return;
      taken.add(k);
      outerCount++;
      // spread over at most 80 % of the sector so neighbouring sectors stay clear
      const spread = step * 0.8;
      const offset = m === 1 ? 0 : -spread / 2 + (spread * j) / (m - 1);
      nodes.push({
        path: k,
        depth: 2,
        angle: pa + offset,
        radius: opts.rOuter,
        kind: "out",
        parent,
      });
    });
  }
  return nodes;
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
