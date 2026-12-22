// A small stand-in for the parts of Obsidian that Argus Graph uses, so the real plugin can run in a plain browser.
const P = HTMLElement.prototype;
const make = (tag, o = {}) => {
  const e = document.createElement(tag);
  if (o.cls) e.className = o.cls;
  if (o.text) e.textContent = o.text;
  for (const [k, v] of Object.entries(o.attr ?? {})) e.setAttribute(k, v);
  return e;
};
globalThis.createEl = make;
P.createEl = function (tag, o) { return this.appendChild(make(tag, o)); };
P.createDiv = function (o) { return this.createEl("div", o); };
P.empty = function () { this.replaceChildren(); };
P.addClass = function (...c) { this.classList.add(...c); };
P.hasClass = function (c) { return this.classList.contains(c); };
P.removeClass = function (...c) { this.classList.remove(...c); };
P.toggleClass = function (c, on) { this.classList.toggle(c, on); };
P.setText = function (t) { this.textContent = t; };
P.setAttr = function (k, v) { this.setAttribute(k, v); };
P.isShown = function () { return this.offsetParent !== null; };
Object.defineProperty(P, "win", { get() { return window; } });
window.moment = () => ({ format: () => "2026-01-01 120000" });

class Events {
  handlers = {};
  on(name, fn) { (this.handlers[name] ??= []).push(fn); return { name, fn }; }
  trigger(name, ...a) { log.push([name, ...a.filter((x) => typeof x === "string")]); for (const f of this.handlers[name] ?? []) f(...a); }
}
export const log = [];
export class TFile {
  constructor(path) { this.path = path; this.extension = path.split(".").pop(); this.stat = { ctime: Date.now(), mtime: Date.now() }; }
}
class Component { register() {} registerEvent() {} }
export class ItemView extends Component {
  constructor(leaf) {
    super();
    this.leaf = leaf; this.app = leaf.app;
    this.containerEl = document.getElementById("view");
    this.contentEl = this.containerEl.createDiv();
  }
  getState() { return {}; }
  async setState() {}
}
export class FileView {}
export class Plugin extends Component {
  constructor(app, data) { super(); this.app = app; this.data = data; this.commands = {}; }
  async loadData() { return this.data; }
  async saveData(d) { this.data = JSON.parse(JSON.stringify(d)); }
  registerView(type, make) { this.makeView = make; }
  addRibbonIcon() {}
  addCommand(c) { this.commands[c.id] = c; }
  registerHoverLinkSource() {}
  addSettingTab(t) { this.tab = t; }
}
export class PluginSettingTab { constructor(app) { this.app = app; this.containerEl = document.createElement("div"); } }
export class Setting {}
export class Menu {
  items = [];
  addItem(fn) {
    const i = { setTitle: (t) => ((i.title = t), i), setIcon: () => i, onClick: (f) => ((i.run = f), i) };
    fn(i); this.items.push(i); return this;
  }
  addSeparator() { return this; }
  showAtMouseEvent() { Menu.last = this; }
}
export class Notice { constructor(t) { log.push(["notice", t]); } }
export const Keymap = { isModEvent: (e) => (e.ctrlKey || e.metaKey ? "tab" : false) };
export const setIcon = (el, name) => {
  el.setAttribute("data-icon", name);
  el.textContent = { "arrow-left": "←", "arrow-right": "→", pin: "⚲", camera: "◉", orbit: "◎", history: "◷", play: "▶", pause: "‖" }[name] ?? "•";
};
export const getAllTags = (c) => c.tags ?? null;
export const getLanguage = () => new URLSearchParams(location.search).get("lang") ?? "en";

export function makeApp(links, unresolved = {}) {
  const paths = new Set([...Object.keys(links), ...Object.values(links).flatMap(Object.keys)]);
  const files = new Map([...paths].map((p) => [p, new TFile(p)]));
  const app = {};
  const editor = { app, view: new FileView() };
  const open = (f) => { editor.view.file = f; app.workspace.trigger("file-open", f); };
  editor.openFile = async (f) => { document.getElementById("editor").focus(); open(f); };
  app.vault = Object.assign(new Events(), {
    getAbstractFileByPath: (p) => files.get(p) ?? null,
    createBinary: async (p, d) => { log.push(["createBinary", p, d.byteLength]); },
    rename: (from, to) => {
      const f = files.get(from);
      files.delete(from); f.path = to; files.set(to, f);
      for (const m of [links, ...Object.values(links)]) if (from in m) { m[to] = m[from]; delete m[from]; }
      app.vault.trigger("rename", f, from);
    },
  });
  app.metadataCache = Object.assign(new Events(), { resolvedLinks: links, unresolvedLinks: unresolved, getFileCache: () => ({}) });
  app.workspace = Object.assign(new Events(), {
    getMostRecentLeaf: () => editor,
    getActiveFile: () => editor.view.file ?? null,
    getLeaf: (how) => { log.push(["getLeaf", how]); return editor; },
    getLeavesOfType: () => app.leaves ?? [],
    iterateRootLeaves: () => {},
    setActiveLeaf: () => {},
    requestSaveLayout: () => {},
    openLinkText: async (t) => { log.push(["openLinkText", t]); },
  });
  app.fileManager = { generateMarkdownLink: (f) => `[[${f.path}]]`, getAvailablePathForAttachment: async (n) => n };
  app.open = (p) => open(files.get(p));
  return app;
}
