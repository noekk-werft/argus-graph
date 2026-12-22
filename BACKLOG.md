# Backlog

Ideas and open work for Argus Graph. IDs stay fixed once given, even when an item is done or dropped. Size: S = an evening, M = a few evenings, L = a larger project.

## Before 1.0

| ID | Item | Size |
|---|---|---|
| ARG-001 | **Daily-use check.** A few days in a real vault: click on a star, trail, following the active note, no errors in the console. | S |
| ARG-002 | **Themes and narrow sidebar.** Check light and dark theme and a narrow right sidebar. Caption and trail chips must stay readable. | S |
| ARG-003 | ~~**CI for pull requests.**~~ Done in 0.2.4. Run `npm run build` and `npm run lint` on every PR and before each release, so problems show up before the directory's review does. | S |
| ARG-004 | ~~**Tests for the layout.**~~ Done in 0.2.4. Unit tests for `src/layout.ts` (ring limits, angle order, sectors, empty note). It has no Obsidian dependency, so this is cheap. | S |
| ARG-005 | ~~**Bug: tapping a star on mobile.**~~ Done in 0.2.4. A click only opens the star under the pointer, and that is only known from `pointermove`. A tap usually sends no move first, so nothing opens. Hit-test on the click position instead. | S |
| ARG-006 | ~~**Names on touch devices.**~~ Done in 0.2.4. Titles only appear on hover, so phones and tablets never show them. Show the title on tap or long press. | S |
| ARG-007 | **Long names in the trail.** A long note name in a trail chip is cut off at both ends. It should start at the beginning and end with an ellipsis. | S |
| ARG-008 | **Tooltip over the caption.** Hovering the eye shows its screen-reader label as a tooltip, which covers the caption and the buttons. Keep the label for screen readers without the tooltip. | S |

## Navigation

| ID | Item | Size |
|---|---|---|
| ARG-010 | ~~**Pin a note.**~~ Done in 0.2.4. Keep the eye on one note while you browse elsewhere. A pin button next to the caption, plus a command. | S |
| ARG-011 | ~~**Hover preview.**~~ Done in 0.2.4. Ctrl/Cmd-hover over a star shows Obsidian's page preview, like links in the editor. | S |
| ARG-012 | ~~**Keyboard navigation.**~~ Done in 0.5.0. Arrow keys move between stars, Enter opens, Backspace goes back along the trail. Also helps screen-reader users. | M |
| ARG-013 | ~~**Back and forward.**~~ Done in 0.3.0. Two small buttons or commands that walk the trail, independent of Obsidian's own history. | S |
| ARG-014 | ~~**Remember focus and trail.**~~ Done in 0.3.0. Keep the pinned note and the trail across restarts. | S |
| ARG-015 | ~~**Context menu.**~~ Done in 0.3.0. Right-click on a star: open to the right, open in a new window, reveal in file explorer, copy link. | S |
| ARG-016 | ~~**Drag a star into a note.**~~ Done in 0.3.0. Dropping a star into the editor inserts a link to it. | S |

## What the eye shows

| ID | Item | Size |
|---|---|---|
| ARG-020 | ~~**Colour by tag.**~~ Done in 0.3.0. A third colour source next to folder and age, using the first tag of a note. | S |
| ARG-021 | ~~**Exclude folders and tags.**~~ Done in 0.2.4. Hide templates, daily notes or an archive from the rings. | S |
| ARG-022 | ~~**Unresolved links.**~~ Done in 0.4.0. Links to notes that do not exist yet as faint, hollow stars. Click creates the note. | M |
| ARG-023 | ~~**Attachments and canvases.**~~ Done in 0.5.0. Optionally show linked images, PDFs and canvases as their own kind of star. | M |
| ARG-024 | ~~**Third ring.**~~ Done in 0.5.0. A faint third ring further out. A single ring already works by setting the outer ring size to 0. | M |
| ARG-025 | ~~**Permanent labels.**~~ Done in 0.4.0. Optionally show the names of inner-ring stars all the time, not only on hover. | M |

## Performance and platform

| ID | Item | Size |
|---|---|---|
| ARG-030 | ~~**Incremental backlink index.**~~ Done in 0.4.0. The index is rebuilt in full on every metadata change. Update only the changed note. Matters from about 5,000 notes. | M |
| ARG-031 | ~~**Pop-out windows.**~~ Done in 0.2.4. Draw with the view's own window, so the animation also runs when the view is moved into a separate window. | S |
| ARG-032 | ~~**Touch on mobile.**~~ Done in 0.4.0. Tilt follows a finger drag, tap opens, long press shows the title. | M |
| ARG-033 | ~~**Settings search.**~~ Done in 0.2.5, with the classic settings page kept as a fallback for older versions. | S |
| ARG-034 | ~~**Measure performance.**~~ Done in 0.6.0 with `npm run perf` on a generated vault of 4,839 notes: full index 5 ms, one edited note 4 ms, 100 deleted notes 8 ms (before: about 870 ms). | S |
| ARG-035 | ~~**Moving between monitors.**~~ Done in 0.3.0. Redraw sharply when the window moves to a screen with a different pixel density. | S |

## Later

| ID | Item | Size |
|---|---|---|
| ARG-040 | ~~**True 3D.**~~ Done in 0.6.0. Rings as tilted orbits in real depth, still without a 3D library. | L |
| ARG-041 | ~~**Snapshot.**~~ Done in 0.3.0. Save the current eye as a PNG, for notes or sharing. | S |
| ARG-042 | ~~**German interface.**~~ Done in 0.3.0. Follow Obsidian's language setting for all labels and settings. | S |
| ARG-043 | ~~**Time travel.**~~ Done in 0.7.0. A slider that shows the neighbourhood as it was on an earlier day, by creation or modification date, whichever is earlier. | L |
