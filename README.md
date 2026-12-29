<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/wordmark-dark.png">
  <img src="docs/media/wordmark-light.png" alt="Atlas" height="66">
</picture>

### 11,6 Tage länger von Shanghai nach Rotterdam

Der Suezkanal schließt. In dieser Simulation weicht ein Frachter um das Kap der Guten Hoffnung aus.

**[Die Fahrt nachspielen](#die-fahrt-nachspielen)** · [Suez-Fallstudie](docs/SUEZ.md) · [Lokal starten](#lokal-starten) · [Technik](#technik)

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/route.webp">
  <img src="docs/media/suez.webp" width="100%" alt="Ausschnitte aus Atlas. Die Karte zeigt die Route durch Suez und den Umweg um Afrika. Die Kamera folgt dem Frachter auf See und fliegt schließlich in den Hafen von Rotterdam.">
</picture>

</div>

Atlas simuliert den Welthandel auf einem 3D-Globus im Browser. Du kannst einen Kanal sperren, ein Schiff begleiten und im Zielland sehen, wie sich Lieferungen, Lagerbestände und Produktion verändern. Die Schiffe stehen für modellierte Warenströme auf Basis von Handelsdaten aus dem Jahr 2023.

## Die Fahrt nachspielen

1. **Close Suez** sperrt den Kanal für 90 Tage. Die gestrichelte Linie zeigt den bisherigen Kurs eines Frachters, die goldene seinen Umweg. Welches Schiff du siehst, hängt vom Zeitpunkt der Sperre ab.
2. **Ride along** bringt dich an Bord. Drehe die Kamera mit der Maus und zoome ans Deck. Mit **Back to route** kehrst du zum Kursvergleich zurück.
3. **Visit port** springt 21 Tage vor. Am Ziel siehst du die Werte des ganzen Landes. Der Zeitsprung ist fest und kann vom Ankunftstag des Schiffs abweichen.

| [Auf See](docs/media/frachter.webp) | [Im Hafen von Rotterdam](docs/media/rotterdam.webp) |
|---|---|
| ![Der Frachter auf dem Weg um Afrika](docs/media/frachter.webp) | ![Die Tagesimporte haben sich erholt, der Elektronikbestand liegt noch unter dem Normalwert](docs/media/rotterdam.webp) |

In der Aufnahme liegen die niederländischen Warenimporte an Tag 30 um **16,0 %** unter dem Normalwert. An Tag 46 liegen sie schon wieder leicht darüber. In den Elektroniklagern fehlen zu diesem Zeitpunkt noch **4,5 %** des üblichen Bestands.

<details>
<summary>Freie Simulation, Zeitreise und Tastatur</summary>

Zieh **Close a strait** auf eine Meerenge. Am Ring stellst du die Stärke der Sperre ein. Kombiniere mehrere Ereignisse oder öffne den Kanal mit **Reopen** vorzeitig. Unter **Scenarios** findest du weitere Versuche und eine geführte Tour.

| Aktion | Bedienung |
|---|---|
| Drehen, zoomen, neigen | Ziehen, scrollen, mit der rechten Maustaste ziehen |
| An einem früheren Tag neu entscheiden | Zeitleiste zurückziehen, **Change history from here** |
| Befehl eingeben | `/` drücken, z. B. `close hormuz 95% 60 days` oder `cut taiwan electronics 50%` |
| Pause | Leertaste |
| Bedienung für ein Bildschirmfoto ausblenden | H |
| Zurück | Esc |

| Singapur | Straße von Hormus |
|---|---|
| ![Schiffe am Kai in Singapur](docs/harbour.webp) | ![Tanker vor der gesperrten Meerenge](docs/hormuz.webp) |

</details>

## Was kommt tatsächlich an?

Ein Container zählt beim Versand schon zum Handel. Erst nach der Fahrt und der Abfertigung steht er dem Empfänger zur Verfügung.

Die [Fallstudie](docs/SUEZ.md) vergleicht drei Modellläufe mit derselben Startflotte. Bei 90 Tagen Sperre liegt der weltweite Warenversand an Tag 27 fast auf Normalniveau. Der Wert der an diesem Tag abgefertigten Warenimporte liegt **10,49 % darunter**. Über alle 120 Tage beträgt der Rückgang im Mittel **1,10 %**.

[![Die Wareneingänge sinken verzögert, während der Versand fast konstant bleibt. An Tag 27 stehen 89,51 beim Eingang einem Versand von 99,93 gegenüber.](docs/suez.svg)](docs/SUEZ.md)

[Versuch nachrechnen](docs/SUEZ.md#nachrechnen) · [360 Tageswerte als CSV](docs/suez.csv) · [Test der Lagerbilanz](tests/engine.test.ts)

## Warum ich den Globus behalten habe

Ich studiere Wirtschaftsinformatik an der Universität Münster. An der ersten Version gefielen mir die animierten Schiffe. Beim Zuschauen war mir aber oft unklar, was sich durch eine Sperre am Zielhafen ändert. Eine zweite Version zeigte vor allem Infotafeln. Dabei ging genau das verloren, was mich am Globus interessiert hat. Ich wollte selbst eingreifen und einem Schiff bis zum Hafen folgen.

Nach mehreren Entwürfen habe ich mich für die Suez-Fahrt auf dem Globus entschieden. Claude Code und Codex haben die Programmierung und die automatisierten Tests übernommen. Ein konkretes Beispiel aus der Entwicklung ist die [Korrektur der Anzeige für ankommende Waren](docs/SUEZ.md#wie-sich-ein-fehler-in-der-anzeige-erkennen-ließ). Sie zeigte anfangs den Versand an.

## Technik

- **[Datenaufbereitung in Python](pipeline/economy.py)** fasst den Handel in 92 Ländern und Ländergruppen sowie 14 Branchen zusammen. Daraus entstehen 35.430 Warenströme zwischen Häfen.
- **[Routenwahl](src/sim/router.ts)** vergleicht Wartezeit und Umweg. Schiffe mit demselben Ziel und Kostenprofil teilen sich die berechneten Wege.
- **[Simulation](src/sim/worker.ts)** läuft in einem Web Worker. Für eine neue Entscheidung in der Vergangenheit spielt er bisherige Eingriffe in Vierteltagsschritten nach.
- **[3D-Ansicht](src/globe/Globe.ts)** berechnet die Positionen der Schiffe aus Kurs und Uhrzeit. Three.js verfeinert das Gelände in Kameranähe. React zeigt die Werte für den gewählten Tag.

Atlas zeigt mögliche Wirkungszusammenhänge. Die Schiffsdaten sind simuliert, die Häfen vereinfacht, viele Modellparameter geschätzt. Beim Vergleich mit historischen Schiffszählungen überschätzt Atlas beispielsweise den Verkehrsanstieg am Kap. Die Ergebnisse eignen sich nicht als Wirtschaftsprognose.

[Architektur](docs/ARCHITECTURE.md) · [Modell und historische Vergleiche](docs/MODEL.md) · [Modellparameter](src/sim/params.ts)

## Lokal starten

Du brauchst Node.js 24 und einen Browser mit WebGL 2. Die Oberfläche ist englisch. Alle Modelldaten liegen im Repository.

```bash
git clone https://github.com/Jonas480185/atlas.git
cd atlas
npm ci --ignore-scripts
npm run dev
```

Öffne die Adresse, die Vite im Terminal ausgibt. Mit `?q=low` lädt Atlas kleinere Texturen und zeigt weniger Schiffe. Die Simulation pausiert im Hintergrund.

| Befehl | Ergebnis |
|---|---|
| `npm test` | Prüft unter anderem Routen, Wareneingänge, Zeitreise und Kamerasteuerung |
| `npm run case:suez` | Berechnet die Fallstudie und prüft Grafik, CSV und Lagerbilanz |
| `npm run backtest -- --check` | Vergleicht die historischen Rechnungen mit den in der App gezeigten Werten |
| `npm run build` | Prüft die Typen und baut die statische Website in `dist/` |
| `npm run check:site` | Prüft den fertigen Build einschließlich Daten, Schriften und Quellenhinweisen |
| `npm run preview` | Startet den gebauten Stand lokal |

## Daten und Quellen

Die wichtigsten Grundlagen sind OECD ICIO, CEPII BACI und IMF PortWatch. Kartendaten und Bilder stammen unter anderem von Natural Earth und der NASA. Die App lädt die aufbereiteten Dateien vom eigenen Host und braucht kein Konto.

[Quellen, Bearbeitung und Nutzungsbedingungen](DATA.md) · [MIT-Lizenz für den Code](LICENSE) · [Software von Dritten](THIRD-PARTY-NOTICES.md) · [Sicherheit](SECURITY.md) · [Build und Tests auf GitHub](https://github.com/Jonas480185/atlas/actions/workflows/ci.yml)
