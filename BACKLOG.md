# Backlog

Ideas and open work for Argus Graph. IDs stay fixed once given, even when an item is done or dropped. Size: S = an evening, M = a few evenings, L = a larger project.

## Before 1.0

| ID | Item | Size |
|---|---|---|
| ARG-001 | **Daily-use check.** A few days in a real vault: click on a star, trail, following the active note, no errors in the console. | S |
| ARG-002 | **Themes and narrow sidebar.** Check light and dark theme and a narrow right sidebar. Caption and trail chips must stay readable. | S |
| ARG-003 | **CI for pull requests.** Run `npm run build` and `npm run lint` on every PR, so problems show up before the directory's review does. | S |
| ARG-004 | **Tests for the layout.** Unit tests for `src/layout.ts` (ring limits, angle order, sectors, empty note). It has no Obsidian dependency, so this is cheap. | S |

## Navigation

| ID | Item | Size |
|---|---|---|
| ARG-010 | **Pin a note.** Keep the eye on one note while you browse elsewhere. A pin button next to the caption, plus a command. | S |
| ARG-011 | **Hover preview.** Ctrl/Cmd-hover over a star shows Obsidian's page preview, like links in the editor. | S |
| ARG-012 | **Keyboard navigation.** Arrow keys move between stars, Enter opens, Backspace goes back along the trail. Also helps screen-reader users. | M |
| ARG-013 | **Back and forward.** Two small buttons or commands that walk the trail, independent of Obsidian's own history. | S |

## What the eye shows

| ID | Item | Size |
|---|---|---|
| ARG-020 | **Colour by tag.** A third colour source next to folder and age, using the first tag of a note. | S |
| ARG-021 | **Exclude folders and tags.** Hide templates, daily notes or an archive from the rings. | S |
| ARG-022 | **Unresolved links.** Links to notes that do not exist yet as faint, hollow stars. Click creates the note. | M |
| ARG-023 | **Attachments and canvases.** Optionally show linked images, PDFs and canvases as their own kind of star. | M |
| ARG-024 | **Depth setting.** Choose between one ring and two, and later a third, faint ring. | M |

## Performance and platform

| ID | Item | Size |
|---|---|---|
| ARG-030 | **Incremental backlink index.** The index is rebuilt in full on every metadata change. Update only the changed note. Matters from about 5,000 notes. | M |
| ARG-031 | **Pop-out windows.** Draw with the view's own window, so the animation also runs when the view is moved into a separate window. | S |
| ARG-032 | **Touch on mobile.** Tilt follows a finger drag, tap opens, long press shows the title. | M |
| ARG-033 | **Settings search.** Adopt the declarative settings API (`getSettingDefinitions`) once `minAppVersion` can move to 1.13. Clears the last directory warning. | S |

## Later

| ID | Item | Size |
|---|---|---|
| ARG-040 | **True 3D.** Rings as tilted orbits in real depth, still without a 3D library. | L |
| ARG-041 | **Snapshot.** Save the current eye as a PNG, for notes or sharing. | S |
| ARG-042 | **German interface.** Follow Obsidian's language setting for all labels and settings. | S |
| ARG-043 | **Time travel.** A slider that shows the neighbourhood as it looked by modification date. | L |
