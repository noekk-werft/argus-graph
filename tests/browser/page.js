import ArgusPlugin from "../../src/main.ts";
import { Menu, log, makeApp } from "obsidian";

window.start = async (links, unresolved, first, settings) => {
  const app = makeApp(links, unresolved);
  const plugin = new ArgusPlugin(app, settings);
  await plugin.onload();
  const leaf = { app };
  const view = (leaf.view = plugin.makeView(leaf));
  app.leaves = [leaf];
  app.open(first);
  await view.onOpen();
  Object.assign(window, { app, plugin, view, log, Menu });
};
