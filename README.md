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

- **[Handelsdaten](pipeline/economy.py)** · Atlas bildet 35.430 Warenströme zwischen 209 Häfen ab. Grundlage sind Handelsdaten von 2023 für 92 Länder und Ländergruppen sowie 14 Branchen.
- **[Routen](src/sim/router.ts)** · Atlas berechnet die Wege vom Zielhafen aus rückwärts. Schiffe mit demselben Ziel und Kostenprofil können dieselbe Berechnung nutzen.
- **[Wirtschaft](src/sim/economy.ts)** · Ein Input-Output-Modell bildet die Abhängigkeiten zwischen Branchen ab. Fehlen etwa Elektronikbauteile, können Fahrzeughersteller zunächst ihre Vorräte nutzen. Gehen diese zur Neige, sinkt die Produktion.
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
