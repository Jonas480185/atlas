<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/wordmark-dark.png">
  <img src="docs/media/wordmark-light.png" alt="Atlas" height="64">
</picture>

### Welthandel in 3D

Atlas simuliert im Browser, wie sich gesperrte Seewege und neue Zölle auf Lieferzeiten und Preise auswirken.

[Szenarien](#szenarien) · [Modell und Technik](#modell-und-technik) · [Lokal starten](#lokal-starten)

</div>

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/globus.jpg">
  <img src="docs/media/atlas.webp" width="100%" alt="Atlas im Browser. Nach einer Blockade bei Taiwan ändern sich Schifffahrtsrouten und Wirtschaftsdaten. Weitere Aufnahmen zeigen einen Frachter auf See und den Hafen von Singapur.">
</picture>

## Szenarien

Auf dem Globus kannst du Häfen schließen, die Produktion einzelner Branchen drosseln oder eigene Handelszölle festlegen. Die neun vorbereiteten Szenarien lassen sich miteinander kombinieren.

<table>
<tr>
<td width="50%" valign="top">

**Dürre am Panamakanal**

![Die Routen rund um den Panamakanal und die Lieferzeiten im Vergleich zum Normalbetrieb](docs/media/panama.webp)

Im Modell sinkt die Kapazität des Kanals um 45 %. Die Lieferzeit von Shanghai nach New York steigt von 33 auf 35 Tage. Nach Los Angeles bleibt es bei 21 Tagen.

</td>
<td width="50%" valign="top">

**Zölle zwischen den USA und China**

![Blick über den Pazifik mit je einem Zoll auf chinesische und amerikanische Waren](docs/media/zoelle.webp)

Beide Länder erheben 60 % Zoll auf Waren aus dem jeweils anderen Land. Die Karte zeigt, wo die Produktion zurückgeht. Die Länderansicht schlüsselt die Folgen nach Branchen auf.

</td>
</tr>
</table>

Über die Zeitleiste kannst du zu einem beliebigen Tag zurückkehren und einen anderen Verlauf ausprobieren. Öffnest du etwa einen Hafen früher wieder, rechnet Atlas ab diesem Tag mit der neuen Entscheidung weiter.

## Schiffe und Häfen

<p align="center">
  <a href="docs/media/frachter.webp"><img src="docs/media/frachter.webp" width="49%" alt="Ein Containerschiff auf offener See bei tief stehender Sonne"></a>
  <a href="docs/media/rotterdam.webp"><img src="docs/media/rotterdam.webp" width="49%" alt="Containerkräne am Kai von Rotterdam und die Entwicklung der niederländischen Importe"></a>
</p>

Bei einer kurzen Sperre lohnt sich oft das Warten. Dauert sie länger, ändern auch Schiffe auf See ihren Kurs. Du kannst einen Frachter auf seinem Umweg begleiten. Im Zielhafen zeigt Atlas, wie viel Ware im ganzen Land ankommt und welche Vorräte knapp werden.

## Modell und Technik

Laut [OECD](https://doi.org/10.5281/zenodo.25008797) bezog die deutsche Autoindustrie 2023 Vorleistungen im Wert von rund [165 Millionen US-Dollar](docs/MODEL.md#the-source-matrix) aus Taiwans Computer-, Elektronik- und Optikbranche. In der Tabelle belegt das eine einzige Zelle. Von den **23,04 Millionen Zellen** enthalten **13,54 Millionen** einen positiven Lieferwert.

Die [Datenpipeline](pipeline/economy.py) fasst die Tabelle zu 92 Wirtschaftsgebieten und 14 Branchen zusammen. Mit [Handelsmengen und Hafenstatistiken](DATA.md) berechnet Atlas daraus **35.430 Warenströme zwischen 209 Häfen**. Die sechs Dateien für das Wirtschaftsmodell und das Seewegenetz sind zusammen [1,93 MB](docs/MODEL.md#what-the-browser-keeps) groß.

### Wie Umwege die Frachtrate verändern

Ein Schiff, das länger unterwegs ist, fehlt für die nächste Fahrt. Im Panama-Szenario steigt der weltweite Kapazitätsbedarf für Containertransporte um **2,8 %**. Weil kurzfristig kaum Schiffe hinzukommen, liegt die Frachtrate für neue Buchungen im Modell nach 30 Tagen **16,9 % über dem Normalwert**.

![Panama-Szenario. Der weltweite Kapazitätsbedarf für Container steigt sofort um 2,8 %. Die Frachtrate liegt nach 10 Tagen rund 12 % und nach 30 Tagen 16,9 % über dem Normalwert.](docs/media/containerfracht.svg)

<details>
<summary>Die Rechnung für den ersten Tag</summary>

Atlas multipliziert für jeden [Warenstrom](src/sim/freight.ts) die Ladungsmenge in Tonnen mit der Reisezeit in Tagen. Die Summe misst, wie viel Kapazität die Flotte braucht. Teilt man diesen Bedarf durch die verfügbare Kapazität, erhält man die relative Auslastung *u*. Im Normalbetrieb ist *u* gleich 1.

Für Containerschiffe setzt Atlas den Zielwert der Frachtrate auf *u*<sup>8,5</sup>. Der Exponent ist eine [Modellannahme](src/sim/params.ts). Am ersten Tag ergibt die [Rechnung](docs/MODEL.md#container-freight-in-the-panama-scenario) **1,02797<sup>8,5</sup> ≈ 1,264**. Die Rate schließt pro Tag ein Vierzehntel der Lücke zum Zielwert. Sie steigt also zunächst um **26,4 % ÷ 14 ≈ 1,9 %**.

Mit der Zeit fahren Schiffe schneller und die Flotte wächst. Dadurch sinkt der Zielwert. Ein [Test](tests/validation.test.ts) prüft die Grafik bei jedem Lauf gegen die 30 Tageswerte der Simulation.

</details>

### Was der Browser berechnet

- **[Routen](src/sim/router.ts)** · Für 35.430 Warenströme genügen im Normalbetrieb [397 Durchläufe](tests/network.test.ts) des Dijkstra-Algorithmus. Atlas sucht vom Zielhafen aus rückwärts. Schiffe mit demselben Ziel und Kostenprofil teilen sich das Ergebnis.
- **[Wirtschaft](src/sim/economy.ts)** · Ein Input-Output-Modell berechnet täglich, welche Waren die einzelnen Branchen benötigen. Fehlen etwa Elektronikbauteile, greifen Autohersteller auf ihre Vorräte zurück. Werden diese knapp, sinkt die Produktion.
- **[3D-Globus](src/globe/Globe.ts)** · Die Simulation läuft in einem [Web Worker](src/sim/worker.ts). Three.js bewegt bis zu 4.200 Schiffsmodelle und lädt beim Heranzoomen genauere Küstendaten. React zeigt die Werte für den gewählten Tag.

Die sichtbaren Schiffe bilden eine Stichprobe der simulierten Flotte. Die Häfen sind vereinfacht dargestellt. Wie lange Vorräte reichen und welche Umwege sich lohnen, hängt von den Modellannahmen ab. Die Ergebnisse sind keine Prognosen.

[Architektur](docs/ARCHITECTURE.md) · [Modellannahmen und historische Vergleiche](docs/MODEL.md) · [Fallstudie zum Suezkanal](docs/SUEZ.md)

## Lokal starten

Du brauchst Node.js 24 und einen Browser mit WebGL 2. Die Oberfläche ist englisch. Die aufbereiteten Daten liegen im Repository.

```bash
git clone https://github.com/Jonas480185/atlas.git
cd atlas
npm ci --ignore-scripts
npm run dev
```

Öffne die Adresse, die Vite im Terminal ausgibt. Mit `?q=low` lädt Atlas kleinere Texturen und zeigt weniger Schiffe.

<details>
<summary>Steuerung und eigene Szenarien</summary>

Unter **Scenarios** findest du die [neun Szenarien](src/ui/scenarios.ts). Ein Klick auf die Zahlen oben öffnet den weltweiten Vergleich.

| Aktion | Bedienung |
|---|---|
| Ereignis auslösen | Ein Werkzeug auf den Globus ziehen |
| Zeit zurückdrehen | Zeitleiste verschieben und **Change history from here** auswählen |
| Eigenen Befehl eingeben | `/` drücken, z. B. `cut Taiwan electronics 50% 60 days` |
| Pause | Leertaste |
| Bedienelemente ausblenden | H |
| Zurück | Esc |

</details>

<details>
<summary>Tests und Build</summary>

| Befehl | Ergebnis |
|---|---|
| `npm test` | Prüft unter anderem Routen, Wareneingänge, Zeitreise und Kamerasteuerung |
| `npm run case:suez` | Berechnet die Fallstudie und prüft Grafik, CSV und Lagerbilanz |
| `npm run backtest -- --check` | Prüft die historischen Vergleiche in der App |
| `npm run build` | Prüft die Typen und baut die Website in `dist/` |
| `npm run check:site` | Prüft den Build einschließlich Daten, Schriften und Quellenhinweisen |
| `npm run preview` | Startet den gebauten Stand lokal |

</details>

---

Ein Projekt von [Jonas Lunkwitz](https://github.com/Jonas480185). Programmierung und Tests mit Claude Code und Codex.

[MIT-Lizenz für den Code](LICENSE) · [Daten und Bildrechte](DATA.md) · [Software von Dritten](THIRD-PARTY-NOTICES.md) · [Sicherheit](SECURITY.md) · [GitHub Actions](https://github.com/Jonas480185/atlas/actions/workflows/ci.yml)
