# Argus Graph

Ein Fokus-Graph für Obsidian in Gestalt eines Auges, gezeichnet wie ein Sternennebel. Die aktive Notiz ist die Pupille (ein schwarzes Loch mit leuchtendem Rand), ihre Links und Backlinks sind leuchtende Fasern, und die Nachbarn der Nachbarn bilden den äußeren Ring. Der Name stammt vom hundertäugigen Riesen Argus Panoptes.

![Vorschau mit Testdaten](docs/preview.png)

*Vorschau mit generierten Testdaten, nicht mit einem echten Vault.*

## Was man sieht

- **Pupille**: die Notiz im Fokus. Sie weitet sich sanft mit der Zahl ihrer Verbindungen.
- **Innerer Ring**: direkte Nachbarn, also Notizen, auf die verlinkt wird, und Notizen, die hierher verlinken. Kleine Lichtteilchen laufen in Linkrichtung über die Fasern: nach außen bei "verlinkt von hier", nach innen bei "verlinkt hierher", in beide Richtungen bei gegenseitigen Links.
- **Äußerer Ring**: Nachbarn der Nachbarn, jeweils im Winkelsektor ihres inneren Knotens.
- **Farbe**: ergibt sich aus dem obersten Ordner der Notiz. Notizen aus demselben Ordner liegen nebeneinander. Die Sterngröße folgt der Zahl der Verbindungen.
- **Hover** zeigt Titel und Verbindungszahl, **Klick** öffnet die Notiz, **Strg/Cmd-Klick** öffnet sie in einem neuen Tab.

Argus Graph folgt der aktiven Notiz automatisch. Ein Wechsel auf die Ansicht selbst ändert den Fokus nicht, damit man Sterne anklicken kann, ohne dass das Bild springt. Beim Fokuswechsel wandern die Sterne von der Pupille nach außen.

## Benutzung

Befehl "Open Argus Graph" oder das Augen-Symbol in der linken Leiste. Die Ansicht öffnet sich in der rechten Seitenleiste.

## Installation (manuell)

```
npm install
npm run build
```

Danach `main.js`, `manifest.json` und `styles.css` nach `<Vault>/.obsidian/plugins/argus-graph/` kopieren und das Plugin unter Einstellungen, Community-Plugins aktivieren. Für die Entwicklung lässt `npm run dev` esbuild im Watch-Modus laufen.

Tritt beim Öffnen ein Fehler auf, zeigt die Ansicht den Fehlertext an, statt leer zu bleiben. Dieselbe Meldung steht in der Entwicklerkonsole (Strg+Umschalt+I) mit dem Präfix `[Argus Graph]`.

## Aufbau

- `src/layout.ts` enthält die Layout-Logik ohne Obsidian-Abhängigkeit (Nachbarn bestimmen, Ringe belegen, Winkel verteilen).
- `src/main.ts` enthält Plugin, View und Canvas-Rendering (Nebel, Fasern, Lichtteilchen, Sterne, Pupille).
- `styles.css` enthält nur das Gerüst der Ansicht, das Bild selbst entsteht im Canvas.

Bei mehr Nachbarn als Platz bleiben im inneren Ring die am stärksten vernetzten erhalten (Standard 36 innen, 60 außen, höchstens 3 Kinder je innerem Knoten). Die Grenzen stehen in `DEFAULT_OPTIONS`.

## Stand

Version 0.1.0, Prototyp. Gebaut und mit Testdaten in einem Headless-Browser geprüft, in einem echten Vault noch nicht lange erprobt. Offen sind unter anderem Einstellungen (Ringgrößen, Farbschema), eine Option zum Festpinnen einer Notiz, Tags als Farbquelle, ein echtes 3D und das Verhalten bei sehr großen Vaults.

## Lizenz

MIT
