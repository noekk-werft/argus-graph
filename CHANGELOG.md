# Changelog

## 0.2.5

- **Settings search:** on Obsidian 1.13 and later the settings are declared with the new settings API, so they show up in Obsidian's settings search. Older versions keep the classic settings page (ARG-033).
- On older versions the slider value now appears next to the setting name instead of in a tooltip.
- The directory's review reports no warnings any more.

## 0.2.4

- **Touch:** tapping a star on a phone or tablet now selects it and shows its name, a second tap opens it. Before, a tap did nothing (ARG-005, ARG-006).
- **Pin a note:** the pin button next to the caption, or the command "Pin or unpin the current note", keeps the eye on one note while you read elsewhere. Clicking a star still moves the pinned eye (ARG-010).
- **Page preview:** hold Ctrl/Cmd while moving onto a star to see Obsidian's hover preview (ARG-011).
- **Excluded folders:** a new setting hides folders such as templates or an archive from the rings (ARG-021).
- **Pop-out windows:** the animation and sharpness now follow the window the view is in (ARG-031).
- **Quality:** CI runs build, lint and tests on every pull request and before each release, and the layout logic has unit tests (`npm test`) (ARG-003, ARG-004).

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
