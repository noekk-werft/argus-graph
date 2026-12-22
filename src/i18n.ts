import { getLanguage, requireApiVersion } from "obsidian";

const en = {
  openView: "Open view",
  openArgus: "Open Argus Graph",
  togglePin: "Pin or unpin the current note",
  goBack: "Go back",
  goForward: "Go forward",
  snapshot: "Save snapshot as image",
  pin: "Pin this note",
  unpin: "Unpin, follow the active note again",
  noFocus: "No note in focus",
  connections: "{n} connections",
  secondRing: "second ring",
  bothWays: "links both ways",
  linkedFromHere: "linked from here",
  linksHere: "links here",
  noConnections: "No connections yet",
  openNewTab: "Open in new tab",
  openRight: "Open to the right",
  openWindow: "Open in new window",
  copyLink: "Copy link",
  focusHere: "Move the eye here",
  linkCopied: "Link copied",
  snapshotSaved: "Snapshot saved: {path}",
  snapshotFailed: "Could not save the snapshot",
  colourBy: "Colour by",
  colourByDesc:
    "Folder gives each top-level folder its own hue. Tag uses the first tag of a note. Age runs from warm (recently changed) to cool (old).",
  folder: "Folder",
  tag: "Tag",
  age: "Age",
  innerRing: "Inner ring size",
  innerRingDesc: "Maximum number of directly linked notes shown. The most connected ones are kept.",
  outerRing: "Outer ring size",
  outerRingDesc: "Maximum number of notes two links away.",
  tilt: "Tilt with the pointer",
  tiltDesc: "The eye turns slightly towards the pointer and sways gently when idle.",
  spin: "Slow rotation",
  spinDesc:
    "The rings turn slowly. Pauses while you hover a star. Both motion options are ignored if your system asks for reduced motion.",
  exclude: "Excluded folders",
  excludeDesc: "Notes in these folders never appear in the rings, for example templates or an archive. One folder per line.",
  missing: "Show missing notes",
  missingDesc: "Links to notes that do not exist yet appear as faint, hollow stars. Clicking one creates the note.",
  missingNote: "not created yet, click to create",
  labels: "Always show names",
  labelsDesc: "Shows the names of the inner ring all the time, not only on hover.",
};

type Key = keyof typeof en;

const de: Record<Key, string> = {
  openView: "Ansicht öffnen",
  openArgus: "Argus Graph öffnen",
  togglePin: "Aktuelle Notiz anheften oder lösen",
  goBack: "Zurück",
  goForward: "Vorwärts",
  snapshot: "Bild der Ansicht speichern",
  pin: "Diese Notiz anheften",
  unpin: "Lösen, wieder der aktiven Notiz folgen",
  noFocus: "Keine Notiz im Fokus",
  connections: "{n} Verbindungen",
  secondRing: "äußerer Ring",
  bothWays: "Links in beide Richtungen",
  linkedFromHere: "von hier verlinkt",
  linksHere: "verlinkt hierher",
  noConnections: "Noch keine Verbindungen",
  openNewTab: "In neuem Tab öffnen",
  openRight: "Rechts daneben öffnen",
  openWindow: "In neuem Fenster öffnen",
  copyLink: "Link kopieren",
  focusHere: "Auge hierher richten",
  linkCopied: "Link kopiert",
  snapshotSaved: "Bild gespeichert: {path}",
  snapshotFailed: "Das Bild konnte nicht gespeichert werden",
  colourBy: "Farbe nach",
  colourByDesc:
    "Ordner gibt jedem obersten Ordner einen eigenen Farbton. Tag nimmt den ersten Tag einer Notiz. Alter reicht von warm (frisch geändert) bis kühl (alt).",
  folder: "Ordner",
  tag: "Tag",
  age: "Alter",
  innerRing: "Größe des inneren Rings",
  innerRingDesc: "Höchstzahl direkt verlinkter Notizen. Die am stärksten vernetzten bleiben.",
  outerRing: "Größe des äußeren Rings",
  outerRingDesc: "Höchstzahl der Notizen zwei Links entfernt.",
  tilt: "Neigung zum Mauszeiger",
  tiltDesc: "Das Auge neigt sich leicht zum Mauszeiger und schwankt im Leerlauf sanft.",
  spin: "Langsame Drehung",
  spinDesc:
    "Die Ringe drehen sich langsam und halten an, solange du einen Stern überfährst. Beide Bewegungen entfallen, wenn dein System reduzierte Bewegung wünscht.",
  exclude: "Ausgeblendete Ordner",
  excludeDesc: "Notizen in diesen Ordnern erscheinen nie in den Ringen, etwa Vorlagen oder ein Archiv. Ein Ordner pro Zeile.",
  missing: "Fehlende Notizen zeigen",
  missingDesc: "Links auf Notizen, die es noch nicht gibt, erscheinen als blasse, hohle Sterne. Ein Klick legt die Notiz an.",
  missingNote: "noch nicht angelegt, Klick legt sie an",
  labels: "Namen immer zeigen",
  labelsDesc: "Zeigt die Namen des inneren Rings dauerhaft, nicht nur beim Überfahren.",
};

let dict: Record<Key, string> = en;

/** Picks the interface language once at load, following Obsidian's language setting. */
export function initI18n() {
  // getLanguage exists since Obsidian 1.8.7. Older versions stay in English.
  if (!requireApiVersion("1.8.7")) return;
  dict = getLanguage().toLowerCase().startsWith("de") ? de : en;
}

export function t(key: Key, vars: Record<string, string | number> = {}): string {
  return dict[key].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
}
