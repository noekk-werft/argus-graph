// Run with: npm test  (Node 22.6+, uses --experimental-strip-types to load the TypeScript source)
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_OPTIONS, buildForward, buildReverse, degree, folderFilter, dayStops, folderOf, isAttachment, joinDates, layout, step, updateLinks } from "../src/layout.ts";

const links = {
  "a.md": { "b.md": 1, "c.md": 1 },
  "b.md": { "a.md": 1, "d.md": 1 },
  "c.md": { "e.md": 1 },
  "x/f.md": { "a.md": 1 },
  "Templates/t.md": { "a.md": 1 },
};
const rev = buildReverse(links);

test("buildReverse lists every source per target", () => {
  assert.deepEqual([...rev.get("a.md")].sort(), ["Templates/t.md", "b.md", "x/f.md"]);
  assert.equal(rev.get("zzz.md"), undefined);
});

test("degree counts links and backlinks once", () => {
  // a links to b, c; b, x/f and Templates/t link to a; b is both ways
  assert.equal(degree(links, rev, "a.md"), 4);
});

test("inner ring holds direct neighbours with the right kind", () => {
  const inner = layout("a.md", links, rev).filter((n) => n.depth === 1);
  const kind = Object.fromEntries(inner.map((n) => [n.path, n.kind]));
  assert.deepEqual(kind, { "b.md": "both", "c.md": "out", "x/f.md": "back", "Templates/t.md": "back" });
  assert.ok(inner.every((n) => n.radius === DEFAULT_OPTIONS.rInner));
});

test("outer ring holds neighbours of neighbours, never the centre or inner nodes", () => {
  const nodes = layout("a.md", links, rev);
  const outer = nodes.filter((n) => n.depth === 2);
  assert.deepEqual(outer.map((n) => n.path).sort(), ["d.md", "e.md"]);
  assert.equal(outer.find((n) => n.path === "d.md").parent, "b.md");
  assert.ok(!nodes.some((n) => n.path === "a.md"));
});

test("a note without links gives an empty layout", () => {
  assert.deepEqual(layout("lonely.md", links, rev), []);
});

test("maxInner keeps the most connected neighbours", () => {
  const nodes = layout("a.md", links, rev, { ...DEFAULT_OPTIONS, maxInner: 1 });
  assert.deepEqual(nodes.filter((n) => n.depth === 1).map((n) => n.path), ["b.md"]);
});

test("maxOuter caps the outer ring", () => {
  const nodes = layout("a.md", links, rev, { ...DEFAULT_OPTIONS, maxOuter: 1 });
  assert.equal(nodes.filter((n) => n.depth === 2).length, 1);
});

test("inner angles are evenly spread, starting at the top", () => {
  const inner = layout("a.md", links, rev).filter((n) => n.depth === 1);
  assert.equal(inner[0].angle, -Math.PI / 2);
  const step = inner[1].angle - inner[0].angle;
  assert.ok(Math.abs(step - (Math.PI * 2) / inner.length) < 1e-9);
});

test("folderOf returns the top-level folder", () => {
  assert.equal(folderOf("x/y/z.md"), "x");
  assert.equal(folderOf("root.md"), "");
});

test("folderFilter matches folders and their subfolders only", () => {
  const ex = folderFilter(" Templates/ \n Archive, ");
  assert.ok(ex("Templates/t.md"));
  assert.ok(ex("Archive/old/n.md"));
  assert.ok(!ex("TemplatesX/n.md"));
  assert.equal(folderFilter("  \n "), undefined);
});

test("excluded folders never appear in the rings", () => {
  const nodes = layout("a.md", links, rev, { ...DEFAULT_OPTIONS, exclude: folderFilter("Templates") });
  assert.ok(!nodes.some((n) => n.path.startsWith("Templates/")));
  assert.ok(nodes.some((n) => n.path === "x/f.md"));
});

test("updateLinks keeps both indexes equal to a full rebuild", () => {
  const r = buildReverse(links);
  const f = buildForward(links);
  // b stops linking to d and starts linking to c
  const changed = { ...links, "b.md": { "a.md": 1, "c.md": 1 } };
  updateLinks(r, f, "b.md", Object.keys(changed["b.md"]));
  assert.deepEqual(r, buildReverse(changed));
  assert.deepEqual(f, buildForward(changed));
  // c is deleted
  const { ["c.md"]: _gone, ...deleted } = changed;
  updateLinks(r, f, "c.md", []);
  assert.deepEqual(r, buildReverse(deleted));
  assert.deepEqual(f, buildForward(deleted));
});

test("missing notes join the inner ring as ghosts after the real ones", () => {
  const nodes = layout("a.md", links, rev, { ...DEFAULT_OPTIONS, ghosts: ["zeta", "Templates/new"] , exclude: folderFilter("Templates") });
  const ghosts = nodes.filter((n) => n.ghost);
  assert.deepEqual(ghosts.map((n) => n.path), ["zeta"]);
  assert.equal(ghosts[0].depth, 1);
  assert.equal(nodes.filter((n) => n.depth === 1).length, 4);
});

test("ghosts never push real neighbours out of a full ring", () => {
  const nodes = layout("a.md", links, rev, { ...DEFAULT_OPTIONS, maxInner: 4, ghosts: ["zeta"] });
  assert.ok(!nodes.some((n) => n.ghost));
});

const chain = { "a.md": { "b.md": 1, "z.md": 1 }, "b.md": { "c.md": 1, "d.md": 1 }, "c.md": { "e.md": 1 }, "e.md": { "f.md": 1 } };
const chainRev = buildReverse(chain);
const three = (more = {}) => layout("a.md", chain, chainRev, { ...DEFAULT_OPTIONS, maxThird: 40, ...more });

test("the third ring is off by default and holds notes three links away when on", () => {
  assert.ok(!layout("a.md", chain, chainRev).some((n) => n.depth === 3));
  const third = three().filter((n) => n.depth === 3);
  assert.deepEqual(third.map((n) => [n.path, n.parent]), [["e.md", "c.md"]]);
  assert.equal(third[0].radius, DEFAULT_OPTIONS.rThird);
});

test("no note appears twice, whatever the rings", () => {
  const paths = three().map((n) => n.path);
  assert.equal(new Set(paths).size, paths.length);
});

test("arrow steps walk around a ring and along a branch", () => {
  const nodes = three();
  assert.equal(step(nodes, null, "next"), "b.md");
  assert.equal(step(nodes, "b.md", "next"), "z.md");
  assert.equal(step(nodes, "z.md", "next"), "b.md");
  assert.equal(step(nodes, "b.md", "previous"), "z.md");
  assert.equal(step(nodes, "b.md", "outward"), "c.md");
  assert.equal(step(nodes, "c.md", "outward"), "e.md");
  assert.equal(step(nodes, "e.md", "outward"), "e.md");
  assert.equal(step(nodes, "e.md", "inward"), "c.md");
  assert.equal(step(nodes, "b.md", "inward"), "b.md");
  assert.equal(step([], null, "next"), null);
});

test("isAttachment is everything but Markdown", () => {
  assert.ok(isAttachment("img/a.png") && isAttachment("board.canvas"));
  assert.ok(!isAttachment("a.md") && !isAttachment("B.MD"));
});

test("a star joins no earlier than the star it hangs on, missing notes only now", () => {
  const nodes = [...three(), { path: "Gone", depth: 1, angle: 0, radius: 1, kind: "out", ghost: true }];
  const own = { "b.md": 50, "c.md": 10, "e.md": 20, "d.md": 70, "z.md": 5 };
  const dates = joinDates(nodes, (p) => own[p]);
  assert.deepEqual(Object.fromEntries(dates), { "b.md": 50, "z.md": 5, "c.md": 50, "d.md": 70, "e.md": 50, Gone: Infinity });
});

test("day stops: one per day with something new, sorted, without the undated", () => {
  const at = (d, h) => new Date(2025, 0, d, h).getTime();
  const stops = dayStops([at(5, 9), at(2, 8), at(5, 22), Infinity]);
  assert.deepEqual(stops.map((s) => new Date(s).getDate()), [2, 5]);
  assert.ok(stops[1] >= at(5, 22));
});
