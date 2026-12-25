# Argus Graph

**Your notes, seen through an eye.** Argus Graph is a focus graph for Obsidian that puts the note you are working on at the centre of a living, star-filled eye. Its links and backlinks glow as fibres around the pupil, light flows along them in link direction, and the neighbours of your neighbours form a second ring further out. Click a star and the whole eye glides to its new focus.

The name comes from Argus Panoptes, the hundred-eyed giant who never missed a thing.

![Argus Graph: a focus graph shaped like an eye](docs/preview.png)

*All images use generated test data, not a real vault.*

![Changing focus: stars glide to their new places (slow motion)](docs/glide.gif)

## Why Argus Graph

Obsidian's global graph shows everything at once, which quickly turns into a hairball. The local graph shows the right notes but lays them out differently every time, so you never build a sense of place. Argus Graph does one thing and does it beautifully: it shows the neighbourhood of the note you are in, laid out the same calm way every time.

- **Context at a glance.** Direct links sit in the inner ring, two-step links in the outer ring, grouped by folder. You see where a note belongs before you have read a word of it.
- **Direction you can see.** Light particles flow outwards for links from this note, inwards for backlinks, and both ways for mutual links. No arrows, no legend needed.
- **Navigation that feels like moving, not jumping.** Click a star and it travels into the pupil while the previous note drifts out into the ring. You always know where you came from, and a trail of recent notes takes you back with one click.
- **Always in sync.** The eye follows whatever note is active, even when the last thing you touched was a graph or another sidebar. Clicking a star never replaces a graph or a pinned tab.
- **Made to be looked at.** A nebula backdrop, glowing stars sized by how connected a note is, a gentle tilt towards your pointer and a slow rotation. It respects your system's reduced-motion setting.
- **Light and private.** Plain canvas, no 3D library, no network access, no data stored beyond your plugin settings.

## What you see

- **Pupil**: the note in focus. It widens gently with the number of connections.
- **Inner ring**: direct neighbours, meaning notes this note links to and notes that link here.
- **Outer ring**: neighbours of neighbours, each within the angular sector of its inner node. Set its size to 0 for a single ring.
- **Third ring**: optional and off by default, a faint ring for notes three links away.
- **Attachments**: linked images, PDFs, canvases and other files show as small diamonds.
- **Missing notes**: links to notes that do not exist yet show as faint, hollow stars. Click one to create the note.
- **Colour**: by top-level folder, by the first tag of a note, or by age from warm (recently edited) to cool (untouched for a long time). Star size follows the number of connections.
- **Hover** shows the title and connection count, **Ctrl/Cmd-hover** shows Obsidian's page preview. **Click** a star to open the note in the main area and make it the new centre. **Ctrl/Cmd-click** opens it in a new tab. On a phone or tablet, the first tap shows the name and the second tap opens the note.
- **3D view**: the orbit button turns the rings into inclined orbits with real depth. Drag the empty space to turn them, or use Shift with the arrow keys.
- **Time travel**: the clock button opens a slider that shows the eye as it was on an earlier day, and plays how it grew. It uses note dates with today's links, because Obsidian does not record when a link was made.
- **Pin**: the pin button next to the caption keeps the eye on one note while you read elsewhere. The trail and the pin survive a restart.
- **Back and forward**: the arrows next to the caption walk your path like a browser history.
- **Keyboard**: with the eye focused, left and right walk around a ring, up and down move outwards and inwards, Enter opens, Backspace goes back, Escape clears the selection.
- **Right-click** a star for more ways to open it, to copy a link, or for Obsidian's own file actions. **Drag** a star into a note to insert a link.
- **Snapshot**: the camera button saves the current eye as a PNG in your attachment folder.
- **Trail**: recently visited notes appear as chips below the eye. One click takes you back.
- **Tilt and rotation**: the eye leans slightly towards the pointer and sways gently when idle. The rings turn slowly while no star is hovered.

![The eye tilts towards the pointer](docs/tilt.png)

![3D view: the rings as inclined orbits around the pupil](docs/3d.png)

## Usage

Run the command "Argus Graph: Open view" or click the eye icon in the left ribbon. The view opens in the right sidebar.

In Settings, Community plugins, Argus Graph you can choose colour by folder, tag or age, set the size of each ring, turn 3D, tilt and rotation on or off, exclude folders such as templates or an archive, show or hide missing notes and attachments, and show the names of the inner ring all the time. Commands exist for pin, back, forward, 3D, time travel and snapshot. The interface follows Obsidian's language setting (English or German). Requires Obsidian 1.8.7 or later.

## Installation

In Obsidian, open Settings, Community plugins, Browse, search for "Argus Graph", then install and enable it.

To install by hand instead, copy [`main.js`, `manifest.json` and `styles.css`](../../releases/latest) from the latest release to `<vault>/.obsidian/plugins/argus-graph/` and enable the plugin in Settings, Community plugins. The release files carry GitHub build attestations, so you can check they were built from this repository with `gh attestation verify main.js --repo noekk-werft/argus-graph`.

Build it yourself:

```
npm install
npm run build
```

`npm run dev` runs esbuild in watch mode, `npm run lint` checks the code against Obsidian's plugin rules, `npm test` runs the layout tests (Node 22.6 or later), and `npm run test:browser` runs the plugin in Chrome against a small stand-in for Obsidian. `npm run perf` measures it on a generated vault.

If something goes wrong when the view opens, it shows the error text instead of staying blank. The same message appears in the developer console (Ctrl+Shift+I) with the prefix `[Argus Graph]`.

## How it is built

- `src/layout.ts` holds the layout logic with no Obsidian dependency (finding neighbours, filling the rings, spreading the angles).
- `src/main.ts` holds the plugin, the view and the canvas rendering (nebula, fibres, light particles, stars, pupil).
- `styles.css` only styles the frame of the view. The picture itself is drawn on the canvas.

When there are more neighbours than room, the inner ring keeps the most connected ones (by default 36 inside, 60 outside, at most 3 children per inner node). The limits live in `DEFAULT_OPTIONS`.

## Status

Version 0.7.1. Every change runs through browser tests with generated data; earlier versions were also checked in real vaults (following the active note, the trail, switching between notes). Planned work is in the [backlog](BACKLOG.md). See the [changelog](CHANGELOG.md) for what changed.

## License

MIT
