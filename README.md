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

Die neuen Zölle von 60 % gelten nur zwischen den USA und China. Nach 30 Tagen stellen im Modell auch Fabriken in Vietnam weniger Elektronik her.

</td>
</tr>
</table>

Was ändert sich, wenn China seinen Zoll nach zehn Tagen wieder aufhebt? Auf der Zeitleiste kannst du zu diesem Tag zurückkehren. Atlas stellt die damaligen Schiffspositionen und Lagerbestände wieder her und rechnet mit deiner neuen Entscheidung weiter.

## Schiffe und Häfen

Welcher Hafen erhält die meiste Fracht über eine Meerenge? Und welcher ist am stärksten auf sie angewiesen? Auf dem [Globus](docs/media/analyse.webp) kannst du zwischen beiden Ranglisten wechseln. Daneben zeigt Atlas, wie sich der Schiffsverkehr auf 28 Seewegen seit 2019 entwickelt hat.

<p align="center">
  <a href="docs/media/frachter.webp"><img src="docs/media/frachter.webp" width="49%" alt="Ein Containerschiff auf offener See bei tief stehender Sonne"></a>
  <a href="docs/media/rotterdam.webp"><img src="docs/media/rotterdam.webp" width="49%" alt="Containerkräne am Kai von Rotterdam und die Entwicklung der niederländischen Importe"></a>
</p>

Wird eine Meerenge gesperrt, warten manche Schiffe vor der Einfahrt. Andere ändern mitten auf See ihren Kurs. Atlas legt für denselben Frachter beide Routen übereinander und berechnet ab dem Wendepunkt, wie viele Kilometer und Tage der Umweg kostet. Am Zielhafen zeigt die Simulation, welche Vorräte im Land knapp werden.

<details>
<summary>Wie Atlas bis zu 4.200 Schiffe bewegt</summary>

Für jede der 17 Passagen berechnet Atlas aus den [Frachtströmen](src/sim/destinations.ts) zwei Ranglisten. *Volume* zeigt, wohin die meiste Fracht durch die Passage geht. *Dependence* zeigt, welche Häfen den größten Teil ihrer Seefracht über diese Passage beziehen. Auf dem Globus verbinden Bögen die Passage mit den sechs führenden Häfen der gewählten Rangliste. Die Schiffe selbst folgen dem Seewegenetz.

Die Simulation läuft in einem [Web Worker](src/sim/worker.ts). Er meldet der 3D-Ansicht Abfahrten, Kurswechsel und Ankünfte. Dazwischen berechnet der [Renderer](src/globe/vessels.ts) die Position jedes Schiffs aus seiner Route und der Simulationszeit.

Auf der Weltkarte nutzt Three.js für alle Schiffsmarker dieselbe Geometrie (Instancing). Beim Heranzoomen erscheinen die [3D-Modelle der Schiffe](src/globe/hulls.ts) und [feinere Küstenlinien](src/globe/harbours.ts). Die sichtbaren Schiffe bilden eine Stichprobe der Flotte. Häfen und Gebäude sind vereinfacht dargestellt.

</details>

## Modell und Technik

Zwei Containerschiffe steuern Rotterdam an. Eines legt gerade in Shanghai ab, das andere passiert schon Gibraltar. Weil die [Routensuche](src/sim/router.ts) am Zielhafen beginnt, reicht für beide ein Durchlauf des Dijkstra-Algorithmus. Im Normalbetrieb genügen so [397 Suchläufe](tests/network.test.ts) für 35.430 Warenströme zwischen 209 Häfen.

### Wie Umwege die Frachtrate verändern

Die Lieferzeit von Shanghai nach Los Angeles bleibt im Panama-Szenario bei 21 Tagen. Warum wird Containerfracht weltweit trotzdem teurer?

Auf dem Weg nach New York sind die Schiffe im Schnitt zwei Tage länger unterwegs. Sie fehlen für die nächste Fahrt. Weil viele Routen betroffen sind, steigt der weltweite Bedarf an Transportkapazität schneller, als die Flotte wachsen kann.

![Panama-Szenario. Der weltweite Kapazitätsbedarf für Container steigt sofort um 2,8 %. Die Frachtrate liegt nach 10 Tagen rund 12 % und nach 30 Tagen 16,9 % über dem Normalwert.](docs/media/containerfracht.svg)

<details>
<summary>Die Rechnung hinter der Kurve</summary>

Im Panama-Szenario steigt der weltweite Kapazitätsbedarf für Container um 2,8 %. Nach 30 Tagen liegt die Frachtrate für neue Buchungen 16,9 % über dem Normalwert.

Für jeden [Warenstrom](src/sim/freight.ts) multipliziert Atlas die Ladung in Tonnen mit der Reisezeit in Tagen. Die Summe misst den Kapazitätsbedarf. Teilt man ihn durch die verfügbare Kapazität, erhält man die relative Auslastung *u*. Im Normalbetrieb ist *u* gleich 1.

Für Containerschiffe setzt Atlas den Zielwert der Frachtrate auf *u*<sup>8,5</sup>. Der Exponent ist eine [Modellannahme](src/sim/params.ts). Am ersten Tag ergibt die [Rechnung](docs/MODEL.md#container-freight-in-the-panama-scenario) **1,02797<sup>8,5</sup> ≈ 1,264**. Die Rate schließt täglich ein Vierzehntel der Lücke. Sie steigt am ersten Tag also um **26,4 % ÷ 14 ≈ 1,9 %**.

Wenn Schiffe schneller fahren und die Flotte wächst, sinkt der Zielwert wieder. Ein [Test](tests/validation.test.ts) spielt die 30 Tage nach und vergleicht die daraus erzeugte Grafik mit der Kurve oben.

</details>

### Was an Land passiert

Verspäten sich Elektronikbauteile, können Autohersteller zunächst auf ihre Vorräte zurückgreifen. Werden die Teile knapp, sinkt die Produktion. Welche Branchen voneinander abhängen, leitet das [Input-Output-Modell](src/sim/economy.ts) aus [rund 13,5 Millionen Einträgen](docs/MODEL.md#the-source-matrix) in der OECD-Tabelle für 2023 ab.

<details>
<summary>Woher die Handelsdaten kommen</summary>

In der [OECD-Tabelle für 2023](https://doi.org/10.5281/zenodo.25008797) stehen die Lieferanten in den Zeilen und die Abnehmer in den Spalten. Beide Achsen umfassen 96 Wirtschaftsgebiete mit jeweils 50 Branchen. Von 23,04 Millionen Zellen enthalten 13,54 Millionen einen positiven Lieferwert.

In der Zeile für Taiwans Computer-, Elektronik- und Optikbranche und der Spalte für den deutschen Automobilbau stehen zum Beispiel rund 165 Millionen US-Dollar.

Die [Datenpipeline](pipeline/economy.py) fasst die Tabelle zu 92 Wirtschaftsgebieten und 14 Branchen zusammen. [Handelsmengen und Hafenstatistiken](DATA.md) bestimmen, wie viel Fracht über welchen Hafen läuft. Die sechs Dateien für das Wirtschaftsmodell und das Seewegenetz sind zusammen [1,93 MB](docs/MODEL.md#what-the-browser-keeps) groß.

</details>

[Drei historische Vergleiche](docs/MODEL.md#5-historical-comparisons) zeigen, wie nah die Simulation bei Schiffsverkehr, Warteschlangen und Preisen an den beobachteten Werten liegt. Die Szenarien sind keine Prognosen.

[Architektur](docs/ARCHITECTURE.md) · [Modellannahmen](docs/MODEL.md) · [Fallstudie zum Suezkanal](docs/SUEZ.md)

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
