import { getLanguage } from "obsidian";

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
  connection: "1 connection",
  secondRing: "second ring",
  thirdRing: "third ring",
  attachment: "attachment",
  canvasLabel: "Argus Graph. Arrow keys move between notes, Enter opens, Backspace goes back.",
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
  thirdRingSize: "Third ring size",
  thirdRingSizeDesc: "Maximum number of notes three links away, shown as faint stars. 0 turns the third ring off.",
  attachments: "Show attachments",
  attachmentsDesc: "Linked images, PDFs, canvases and other files appear as small diamonds.",
  view3d: "3D view",
  view3dDesc: "The rings become orbits in real depth. Drag the empty space to turn them, or use Shift with the arrow keys.",
  toggle3d: "Switch 3D view on or off",
  timeTravel: "Travel through time",
  timeSlider: "Date shown in the eye",
  play: "Play how the eye grew",
  pause: "Pause",
  now: "Now",
  tilt: "Tilt with the pointer",
  tiltDesc: "The eye turns slightly towards the pointer and sways gently when idle. In 3D it only sways.",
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
  connection: "1 Verbindung",
  secondRing: "äußerer Ring",
  thirdRing: "dritter Ring",
  attachment: "Anhang",
  canvasLabel: "Argus Graph. Pfeiltasten wechseln zwischen Notizen, Eingabe öffnet, Rücktaste geht zurück.",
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
  thirdRingSize: "Größe des dritten Rings",
  thirdRingSizeDesc: "Höchstzahl der Notizen drei Links entfernt, als schwache Sterne. 0 schaltet den dritten Ring aus.",
  attachments: "Anhänge zeigen",
  attachmentsDesc: "Verlinkte Bilder, PDFs, Canvases und andere Dateien erscheinen als kleine Rauten.",
  view3d: "3D-Ansicht",
  view3dDesc: "Die Ringe werden zu Umlaufbahnen mit echter Tiefe. Zum Drehen in den freien Raum greifen und ziehen, oder Umschalt mit den Pfeiltasten.",
  toggle3d: "3D-Ansicht ein- oder ausschalten",
  timeTravel: "Zeitreise",
  timeSlider: "Im Auge gezeigtes Datum",
  play: "Abspielen, wie das Auge gewachsen ist",
  pause: "Anhalten",
  now: "Jetzt",
  tilt: "Neigung zum Mauszeiger",
  tiltDesc: "Das Auge neigt sich leicht zum Mauszeiger und schwankt im Leerlauf sanft. In 3D schwankt es nur.",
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

/** A date in the interface language, such as 3 Mar 2025. */
export function day(time: number): string {
  return new Date(time).toLocaleDateString(dict === de ? "de" : "en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** Picks the interface language once at load, following Obsidian's language setting. */
export function initI18n() {
  dict = getLanguage().toLowerCase().startsWith("de") ? de : en;
}

export function t(key: Key, vars: Record<string, string | number> = {}): string {
  return dict[key].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
}
