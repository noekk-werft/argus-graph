# Changelog

## 0.7.1

- The author link points to the renamed GitHub account noekk-werft. No change in behavior.

## 0.7.0

- **Time travel:** the clock button opens a slider that shows the eye as it was on an earlier day, and a play button that lets it grow from the oldest note to now. Stars keep their places, so you see where a topic started and what joined later. Works in 3D too, also available as a command (ARG-043).
- Obsidian does not record when a link was made. Time travel therefore shows today's links between the notes that existed on that day, using the earlier of a note's created and modified dates.
- **Narrow sidebars:** the caption gets its own line above the buttons, so long titles stay readable.

## 0.6.0

- **3D view:** the new orbit button turns the rings into inclined orbits with real depth. Near stars are larger and brighter, the front half passes in front of the pupil and the back half disappears behind it. Drag the empty space to turn the eye, or use Shift with the arrow keys. Off by default, also available as a command and a setting (ARG-040).
- **Faster:** deleting many notes at once updates the eye once instead of once per note (100 notes in a 4,839-note vault: 8 ms instead of about 870 ms), and drawing takes less time per frame (ARG-034).

## 0.5.0

- **Keyboard:** click the eye or tab to it, then use the arrow keys: left and right walk around a ring, up goes outwards and down back in. Enter opens the star, Backspace goes back, Escape clears the selection. Screen readers announce the caption (ARG-012).
- **Attachments and canvases:** linked images, PDFs, canvases and other files now appear as small diamonds, so you can tell them from notes. A setting hides them (ARG-023).
- **Third ring:** an optional, faint ring for notes three links away. Off by default, set its size in the settings (ARG-024).
- **Fixed:** renaming the note in focus no longer leaves its old name in the trail, and a selected star stays selected when links change elsewhere.
- Back and forward buttons look greyed out when there is nowhere to go, and a single link reads "1 connection".
- **Quality:** the plugin now also runs in a real browser on every pull request, against a small stand-in for Obsidian (`npm run test:browser`).

## 0.4.1

- Requires Obsidian 1.8.7 or later, so the interface language can be read the documented way. The community directory's review rejected 0.4.0 for using that API behind a version check.

## 0.4.0

- **Missing notes:** links to notes that do not exist yet appear as faint, hollow stars with a dashed fibre. Clicking one creates the note, like an unresolved link in the editor. Can be turned off (ARG-022).
- **Always show names:** an optional setting labels the whole inner ring, not only the hovered star (ARG-025).
- **Faster on big vaults:** when you edit a note, only that note's links are re-indexed instead of the whole vault (ARG-030).
- **Touch tilt:** dragging a finger over the eye tilts it, like the mouse does (ARG-032).

## 0.3.0

- **Back and forward:** arrow buttons next to the caption and two commands walk your path through the eye like a browser history (ARG-013).
- **Remembers where you were:** the trail and a pinned note survive a restart of Obsidian (ARG-014).
- **Context menu:** right-click a star to move the eye there, open it in a new tab, to the right or in a new window, or copy a link. Obsidian's own file actions, such as reveal in file explorer, appear too (ARG-015).
- **Drag a star into a note** to insert a link to it (ARG-016).
- **Colour by tag:** a third colour source next to folder and age, using the first tag of a note (ARG-020).
- **Sharp on every screen:** the eye redraws when the window moves to a monitor with a different pixel density (ARG-035).
- **Snapshot:** the camera button or the command "Save snapshot as image" saves the current eye as a PNG in your attachment folder (ARG-041).
- **German interface:** labels, commands, menus and settings follow Obsidian's language setting (English and German, Obsidian 1.8.7 or later) (ARG-042).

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
