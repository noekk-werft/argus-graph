// Reine Layout-Logik ohne Obsidian-Abhängigkeit, damit sie testbar bleibt.

export type ResolvedLinks = Record<string, Record<string, number>>;
export type Reverse = Map<string, Set<string>>;

export type NodeKind = "out" | "back" | "both";

export interface IrisNode {
  path: string;
  depth: 1 | 2;
  angle: number; // Radiant, 0 = rechts, -PI/2 = oben
  radius: number;
  kind: NodeKind; // nur für depth 1 relevant
  parent?: string; // nur für depth 2
}

export interface LayoutOptions {
  maxInner: number; // maximale Anzahl Knoten im inneren Ring
  maxOuter: number; // maximale Anzahl Knoten im äußeren Ring
  perParent: number; // maximale Kinder je innerem Knoten
  rInner: number;
  rOuter: number;
}

export const DEFAULT_OPTIONS: LayoutOptions = {
  maxInner: 36,
  maxOuter: 60,
  perParent: 3,
  rInner: 108,
  rOuter: 158,
};

/** Backlink-Index: Ziel -> alle Quellen, die darauf verlinken. */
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

  // Innerer Ring: bei Überlauf zuerst die am stärksten vernetzten Nachbarn behalten.
  let inner = Array.from(new Set([...out, ...back]));
  if (inner.length > opts.maxInner) {
    inner = inner
      .map((p) => ({ p, d: degree(resolved, rev, p) }))
      .sort((a, b) => b.d - a.d || a.p.localeCompare(b.p))
      .slice(0, opts.maxInner)
      .map((x) => x.p);
  }
  // Winkelreihenfolge: gleiche Ordner liegen nebeneinander, dann alphabetisch.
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

  // Äußerer Ring: Nachbarn der Nachbarn, jeweils im Winkelsektor des Elternknotens.
  const taken = new Set<string>([center, ...inner]);
  let outerCount = 0;
  for (const parent of inner) {
    if (outerCount >= opts.maxOuter) break;
    const kids = Array.from(neighbours(resolved, rev, parent))
      .filter((k) => !taken.has(k) && !innerSet.has(k))
      .map((k) => ({ k, d: degree(resolved, rev, k) }))
      .sort((a, b) => b.d - a.d || a.k.localeCompare(b.k))
      .slice(0, opts.perParent);
    const m = kids.length;
    const pa = angleOf.get(parent) as number;
    kids.forEach(({ k }, j) => {
      if (outerCount >= opts.maxOuter) return;
      taken.add(k);
      outerCount++;
      // verteilt auf höchstens 80 % des Sektors, damit Nachbarsektoren frei bleiben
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
