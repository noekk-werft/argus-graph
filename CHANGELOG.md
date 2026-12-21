# Changelog

## 0.2.1

Vorbereitung für die Community-Liste, nach Obsidians Lint-Regeln (`eslint-plugin-obsidianmd`, `npm run lint`):

- Beim Deaktivieren schließt das Plugin die Ansicht nicht mehr selbst. So bleibt sie nach einem Update dort, wo du sie hingezogen hast.
- Der Befehl heißt jetzt "Open view". Obsidian setzt "Argus Graph:" davor.
- Animation über `window.requestAnimationFrame`, damit sie auch in ausgelagerten Fenstern läuft.
- Build ohne das Paket `builtin-modules`, stattdessen Node selbst.

## 0.2.0

- Die Ansicht folgt jetzt zuverlässig der aktiven Notiz. Sie liest die zuletzt benutzte Editor-Ansicht aus, hört auf `file-open`, `active-leaf-change` und `layout-change` und gleicht zusätzlich etwa dreimal pro Sekunde ab, falls ein Ereignis ausbleibt.
- Klick auf einen Stern öffnet die Notiz im Hauptbereich und macht sie sofort zum neuen Zentrum. Strg/Cmd+Klick öffnet einen neuen Tab. Es wird nie ein Graph oder eine angeheftete Ansicht ersetzt.
- Sterne gleiten beim Wechsel an ihre neuen Plätze. Die vorige Notiz wandert aus der Pupille in den Ring, der angeklickte Stern in die Pupille.
- Sanfte Neigung zum Mauszeiger mit leichtem Schwanken im Leerlauf, ferne Sterne als Parallaxe, langsame Drehung der Ringe (pausiert beim Überfahren eines Sterns). Beides folgt `prefers-reduced-motion`.
- Spur der zuletzt besuchten Notizen als anklickbare Chips.
- Hinweis bei Notizen ohne Verbindungen.
- Einstellungen: Farbe nach Ordner oder Alter, Größe von innerem und äußerem Ring, Neigung und Drehung ein oder aus.
- Plugin-ID und Name: `argus-graph`, "Argus Graph". Beschreibung auf Englisch für die Community-Liste.

## 0.1.0

Erster Prototyp. Fokus-Graph als Auge: Pupille als schwarzes Loch, Links und Backlinks als leuchtende Fasern mit Lichtteilchen in Linkrichtung, zweiter Ring mit den Nachbarn der Nachbarn, Farbe nach Ordner, Hover und Klick zum Öffnen. Bei einem Fehler zeigt die Ansicht den Fehlertext an.
