# Changelog

## 0.2.3

- Argus Graph is now in the Obsidian community plugin directory. The README explains how to install it from there.
- Release files (`main.js`, `manifest.json`, `styles.css`) come with GitHub build provenance attestations.

## 0.2.2

Fixes from the community directory's automated review:

- Requires Obsidian 1.7.2 or later. The view uses `revealLeaf` as it works since that version.
- The command ID is now `open-view`. If you had a hotkey on "Open view", set it again.

## 0.2.1

Ready for the community directory, following Obsidian's lint rules (`eslint-plugin-obsidianmd`, `npm run lint`):

- The plugin no longer closes its view when it is disabled, so after an update the view stays where you moved it.
- The command is now called "Open view". Obsidian puts "Argus Graph:" in front of it.
- The build uses Node's own module list instead of the `builtin-modules` package.
- README, changelog and code comments are in English.

## 0.2.0

- The view now reliably follows the active note. It reads the most recently used editor view, listens to `file-open`, `active-leaf-change` and `layout-change`, and also checks about three times a second in case an event is missed.
- Clicking a star opens the note in the main area and makes it the new centre at once. Ctrl/Cmd-click opens a new tab. A graph or pinned view is never replaced.
- Stars glide to their new places when the focus changes. The previous note moves out of the pupil into the ring, and the clicked star moves into the pupil.
- Gentle tilt towards the pointer with a slight sway when idle, distant stars as parallax, and a slow rotation of the rings (paused while hovering a star). Both follow `prefers-reduced-motion`.
- Trail of recently visited notes as clickable chips.
- Hint for notes without connections.
- Settings: colour by folder or age, size of inner and outer ring, tilt and rotation on or off.
- Plugin ID and name: `argus-graph`, "Argus Graph". English description for the community directory.

## 0.1.0

First prototype. A focus graph shaped like an eye: the pupil as a black hole, links and backlinks as glowing fibres with light particles flowing in link direction, a second ring with neighbours of neighbours, colour by folder, hover and click to open. If something fails, the view shows the error text.
