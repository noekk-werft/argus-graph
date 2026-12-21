# Argus Graph

Ein Fokus-Graph für Obsidian in Gestalt eines Auges, gezeichnet wie ein Sternennebel. Die aktive Notiz ist die Pupille (ein schwarzes Loch mit leuchtendem Rand), ihre Links und Backlinks sind leuchtende Fasern, und die Nachbarn der Nachbarn bilden den äußeren Ring. Der Name stammt vom hundertäugigen Riesen Argus Panoptes.

![Argus Graph: Fokus-Graph als Auge](docs/preview.png)

*Alle Bilder entstehen mit generierten Testdaten, nicht mit einem echten Vault.*

![Der Fokus wechselt: Sterne gleiten an ihre neuen Plätze (Zeitlupe)](docs/glide.gif)

## Was man sieht

- **Pupille**: die Notiz im Fokus. Sie weitet sich sanft mit der Zahl ihrer Verbindungen.
- **Innerer Ring**: direkte Nachbarn, also Notizen, auf die verlinkt wird, und Notizen, die hierher verlinken. Kleine Lichtteilchen laufen in Linkrichtung über die Fasern: nach außen bei "verlinkt von hier", nach innen bei "verlinkt hierher", in beide Richtungen bei gegenseitigen Links.
- **Äußerer Ring**: Nachbarn der Nachbarn, jeweils im Winkelsektor ihres inneren Knotens.
- **Farbe**: nach dem obersten Ordner der Notiz, oder nach Alter von warm (frisch geändert) bis kühl (lange nicht angefasst). Die Sterngröße folgt der Zahl der Verbindungen.
- **Hover** zeigt Titel und Verbindungszahl. **Klick** auf einen Stern öffnet die Notiz im Hauptbereich und macht sie sofort zum neuen Zentrum. **Strg/Cmd-Klick** öffnet sie in einem neuen Tab. Es wird nie ein Graph oder ein angehefteter Tab ersetzt.
- **Spur**: unter dem Bild stehen die zuletzt besuchten Notizen als Chips, ein Klick bringt dich zurück.
- **Neigung und Drehung**: das Auge neigt sich leicht zum Mauszeiger und schwankt im Leerlauf sanft. Die Ringe drehen sich langsam, solange kein Stern überfahren wird. Beides folgt der Systemeinstellung für reduzierte Bewegung.

![Das Auge neigt sich zum Mauszeiger](docs/tilt.png)

Argus Graph folgt der aktiven Notiz automatisch, auch wenn zuletzt ein anderer Ansichtstyp wie ein Graph aktiv war. Beim Wechsel gleiten die Sterne an ihre neuen Plätze: die vorige Notiz wandert aus der Pupille in den Ring, die angeklickte in die Pupille.

## Benutzung

Befehl "Argus Graph: Open view" oder das Augen-Symbol in der linken Leiste. Die Ansicht öffnet sich in der rechten Seitenleiste.

Unter Einstellungen, Community-Plugins, Argus Graph lassen sich einstellen: Farbe nach Ordner oder Alter, Größe von innerem und äußerem Ring, Neigung und Drehung.

## Installation

Über die Community-Liste, sobald das Plugin dort steht. Bis dahin von Hand: aus dem neuesten Release [`main.js`, `manifest.json` und `styles.css`](../../releases/latest) nach `<Vault>/.obsidian/plugins/argus-graph/` kopieren und das Plugin unter Einstellungen, Community-Plugins aktivieren.

Selbst bauen:

```
npm install
npm run build
```

Für die Entwicklung lässt `npm run dev` esbuild im Watch-Modus laufen.

Tritt beim Öffnen ein Fehler auf, zeigt die Ansicht den Fehlertext an, statt leer zu bleiben. Dieselbe Meldung steht in der Entwicklerkonsole (Strg+Umschalt+I) mit dem Präfix `[Argus Graph]`.

## Aufbau

- `src/layout.ts` enthält die Layout-Logik ohne Obsidian-Abhängigkeit (Nachbarn bestimmen, Ringe belegen, Winkel verteilen).
- `src/main.ts` enthält Plugin, View und Canvas-Rendering (Nebel, Fasern, Lichtteilchen, Sterne, Pupille).
- `styles.css` enthält nur das Gerüst der Ansicht, das Bild selbst entsteht im Canvas.

Bei mehr Nachbarn als Platz bleiben im inneren Ring die am stärksten vernetzten erhalten (Standard 36 innen, 60 außen, höchstens 3 Kinder je innerem Knoten). Die Grenzen stehen in `DEFAULT_OPTIONS`.

## Stand

Version 0.2.1. Im Headless-Browser mit Testdaten und in einem echten Vault geprüft (Mitlaufen, Spur, Wechsel zwischen Notizen). Offen sind unter anderem eine Option zum Festpinnen einer Notiz, Tags als Farbquelle, ein echtes 3D und das Verhalten bei sehr großen Vaults. Die Änderungen stehen im [Changelog](CHANGELOG.md).

## Lizenz

MIT
