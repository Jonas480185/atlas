<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/wordmark-dark.png">
  <img src="docs/media/wordmark-light.png" alt="Atlas" height="72">
</picture>

### Sperr eine Meerenge und sieh, was mit der Weltwirtschaft passiert.

Ein 3D-Modell des Welthandels, das komplett im Browser läuft.

[![CI](https://github.com/Jonas480185/atlas/actions/workflows/ci.yml/badge.svg)](https://github.com/Jonas480185/atlas/actions/workflows/ci.yml)
[![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-2f7d88)](LICENSE)

**[Atlas öffnen](https://jonas480185.github.io/atlas/)** · [Zum Ausprobieren](#zum-ausprobieren) · [So funktioniert es](#so-funktioniert-es) · [Wie verlässlich ist das?](#wie-verlässlich-ist-das) · [Lokal starten](#lokal-starten)

<a href="https://jonas480185.github.io/atlas/"><img src="docs/media/suez.webp" width="100%" alt="Animation: Der Suezkanal wird gesperrt, Schiffe fahren um das Kap der Guten Hoffnung, und Länder wachsen mit der Größe ihres Verlusts in die Höhe"></a>

</div>

Zieh ein Ereignis auf den Globus, und Schiffe auf See ändern ihren Kurs. Fracht wird teurer, Lager leeren sich, Fabriken drosseln, Preise steigen. Atlas rechnet das für 35.430 Warenströme, 92 Volkswirtschaften und 14 Branchen durch. Ausgangspunkt sind offene Handelsdaten.

| Singapur mit Schiffen am Kai | An Bord eines Containerschiffs |
|---|---|
| <img src="docs/harbour.webp" width="410" alt="Kräne, Containerstapel und Tanks am Kai, davor fahrende Schiffe"> | <img src="docs/ride-along.webp" width="410" alt="Ein Containerschiff auf See unter bewölktem Himmel"> |
| **Die Straße von Hormus, gesperrt** | **Drei Monate ohne Suezkanal** |
| <img src="docs/hormuz.webp" width="410" alt="Eine Barriere quer über die Meerenge, dahinter stauen sich Tanker"> | <img src="docs/suez-closed.webp" width="410" alt="Länder ragen mit der Größe ihres Verlusts in die Höhe"> |

Alle Bilder zeigen die laufende App. Kein Konto, kein Tracking, kein eigener Server: Die Seite lädt nur ihre eigenen Dateien. Die Oberfläche ist auf Englisch.

## Zum Ausprobieren

### Ein Schiff, mehrere Verläufe

Über „Follow a ship“ steigst du in den Suez-Fall ein. Unter „Scenarios“ findest du alle drei Fälle. Der freie Globus pausiert, bis du zurückkehrst.

| Fall | Was du veränderst | Was du siehst |
|---|---|---|
| Suez | 6, 20 oder 90 Tage Sperre | Wartet der Frachter aus Shanghai oder fährt er um Afrika? Wann liegt er in Rotterdam? |
| Hormus | 50, 75 oder 95 % weniger Durchfahrten | Warum fehlt der Gastanker in Karachi, obwohl andere Schiffe anlegen? Wie stark sinken Pakistans Vorräte? |
| China | 15, 45 oder 90 Tage weniger Produktionskapazität | Was ist schon auf See? Wann macht sich der Rückgang in China bei den Lieferungen in die USA bemerkbar? |

1. Wähle im Suez-Fall erst sechs, dann 90 Tage. Starte „Play voyage“ und zieh die Uhr auf Tag 17,5. Der goldene Marker zeigt den aktuellen Lauf, der blaue die andere Route. Klick auf den Frachter, um an diesem Tag an Bord zu gehen.
2. Folge dem goldenen Container mit „Inspect cargo“. Über „Port“ und „Watch unloading“ siehst du, wie ihn der Kran an Land hebt. Die Bewegung kannst du anhalten und mit dem Regler selbst steuern.
3. Unter „Impact“ kannst du 60 Tage durchspielen. „Max gap“ zeigt den größten Abstand zwischen den Läufen. Wechsle am Kai die Variante, um denselben Tag aus derselben Perspektive zu vergleichen.

Ein Stellplatz steht für ein Prozent eines normalen Tages. Die Tanks in Karachi zeigen die Brennstoffvorräte von ganz Pakistan. Die [Modellbeschreibung der Fälle](docs/scenario-journeys.md) erklärt, wie Atlas die Werte berechnet und wo die Darstellung vereinfacht.

### Frei experimentieren

1. **Suez sperren.** Klick auf „Close Suez“. Sobald die Kamera den Kanal erreicht, beginnt die 90-tägige Sperre. Findet Atlas einen passenden Frachter auf See, siehst du seinen bisherigen Kurs gestrichelt und den Umweg ums Kap in Gold.
2. **Mitfahren.** Wähle „Ride along“. Zieh zum Umschauen und zoome näher ans Deck. „Back to route“ bringt dich zum Kursvergleich desselben Schiffs zurück. Mit „Reopen“ öffnest du den Kanal vorzeitig.
3. **Den Zielhafen besuchen.** „Visit port“ springt 21 Tage vor und hält die Uhr an. Vergleiche Importe, Lager und Produktion im Zielland mit dem Normalzustand. Die Kurve zeigt, wann die wenigsten Waren ankamen. Der Besuch ist unabhängig vom Ankunftstag des Schiffs.
4. **Zurück in der Zeit.** Zieh an der Zeitleiste. Mit „Change history from here“ nimmt die Geschichte ab dort einen anderen Verlauf.
5. **Eigene Szenarien ausprobieren.** Zieh „Close a strait“ auf eine Meerenge. Am Ring bestimmst du die Stärke. Oder drück `/` und gib `close hormuz 95% 60 days`, `tariff us china 60%` oder `cut taiwan electronics 50%` ein.
6. **Einen Hafen erkunden.** Suche über `/` nach Rotterdam. Wechsle zwischen Hafentotale, Liegeplatz, Tanks und Importen. Wähle ein beladenes Containerschiff am Kai, um den Kran zu steuern.
7. **Zurücklehnen.** Unter „Scenarios“ → „Quick events“ liegen die neun Einzelereignisse und die geführte Suez-Tour. Die Tour startet die freie Simulation neu und dauert rund 70 Sekunden.

<details>
<summary>Alle Bedienelemente</summary>

| Aktion | Eingabe |
|---|---|
| Drehen, zoomen, neigen | Ziehen, scrollen, mit der rechten Maustaste ziehen |
| Ereignis setzen | Symbol auf den Globus ziehen oder erst das Symbol, dann das Ziel anklicken. Ein Zoll braucht zwei Länder: erst das Land, das ihn erhebt, dann das betroffene |
| Stärke ändern | Am Ring drehen oder die Pfeiltasten nutzen, wenn er den Fokus hat. Entf beendet das Ereignis |
| Pause | Leertaste |
| Einem beliebigen Schiff folgen | Schiff auf See anklicken und „Ride along“ wählen |
| Zwischen Route, Schiff, Hafen und Folgen wechseln | Im Szenario die Pfeiltasten ← und → nutzen |
| Befehlszeile | `/` |
| Bedienelemente für ein Bildschirmfoto ausblenden | H |
| Zurück | Esc |
| Wolken, Sonnenlicht, Ton und sechs sehenswerte Orte | „View“ |

Ereignisse lassen sich kombinieren. Ein Land wächst mit der Größe seiner Veränderung in die Höhe: Magenta steht für Verlust, Türkis für Gewinn. Ein Klick auf die Zahlen oben zeigt alle Werte.

</details>

Am besten läuft Atlas am Computer mit Grafikbeschleunigung und WebGL 2. Handys und Geräte mit wenig Speicher bekommen kleinere Texturen und auf dem freien Globus weniger Schiffe. Die drei Fälle rechnen auf allen Geräten mit derselben Flotte. Mit `?q=low` oder `?q=high` an der Adresse wählst du die Grafikqualität selbst. Im Hintergrund pausieren Kamera und Simulation. Beim Zurückwechseln läuft die Uhr nur weiter, wenn sie vorher lief.

## So funktioniert es

```mermaid
flowchart LR
  data["Offene Daten<br/>Handel, Häfen, Satellit, Relief"] -->|einmal mit Python aufbereitet| sim
  subgraph sim["Simulation im Web Worker"]
    routes["Schiffsrouten"] --> freight["Frachtraten"] --> economy["Lager, Produktion, Preise"]
  end
  sim --> globe["Globus mit three.js"]
  sim --> panels["Oberfläche mit React"]
  panels -->|deine Ereignisse| sim
```

- **Jeder Warenstrom wägt Warten gegen Umweg ab.** Bei kurzen Sperrungen entsteht ein Stau, bei langen ein Umweg. Schiffe auf See drehen dort ab, wo sie gerade sind.
- **Die Vergangenheit wird neu berechnet, nicht aufgezeichnet.** Atlas protokolliert deine Eingriffe und rechnet in festen Schritten von einem Vierteltag. So lässt sich jeder frühere Tag exakt wiederherstellen. [Ein Test prüft das.](tests/)
- **Der Planet ist echte Geometrie.** Höhen- und Tiefendaten formen Land und Meer, und das Netz wird zur Kamera hin feiner. Aus der Nähe entstehen 209 Häfen und 994 Städte aus drei Grundformen.
- **Schiffspositionen werden nicht laufend übertragen.** Der Worker meldet nur Abfahrten und Kursänderungen. Wo ein Schiff gerade ist, ergibt sich aus der Uhr.

Mehr dazu auf Englisch: [Architektur](docs/ARCHITECTURE.md) und [Modell](docs/MODEL.md) mit Gleichungen und Annahmen. Alle Konstanten des Modells stehen in [`src/sim/params.ts`](src/sim/params.ts).

## Wie verlässlich ist das?

Der Ausgangszustand beruht auf gemessenen Daten. Die Reaktion auf ein Ereignis ist ein Modell. Es zeigt Zusammenhänge und grobe Größenordnungen und ist keine Prognose.

| Vergleich | Atlas | Beobachtet |
|---|---|---|
| Rotes Meer 2024, Verkehr durch Suez, × normal | 0,53 | 0,53 (der Anteil der Umfahrer ist vorgegeben) |
| Rotes Meer 2024, Verkehr um das Kap, × normal | 1,85 | 1,81 |
| Rotes Meer 2024, höchste Containerrate, × normal | 1,62 | etwa 2 bis 3,5 |
| Suez-Havarie 2021, wartende Schiffe, Mittel aus 12 Läufen | 480 ± 47 | etwa 370 bis 420 |
| Hormus 2026, Energiepreis im 1. Monat, × normal | 1,36 | 1,45 (zum Abstimmen genutzt) |
| Hormus 2026, Energiepreis im 2. Monat, × normal | 1,43 | 1,65 |

**Grenzen**

- Atlas unterschätzt Preisspitzen. Die Folgen für die Produktion sind nicht mit beobachteten BIP-Daten abgeglichen.
- Regierungen, Zentralbanken und Wechselkurse reagieren nicht.
- Schiffe, Häfen und Kanäle sind viel größer gezeichnet als in Wirklichkeit, Berge sind überhöht. Kräne, Gebäude und Wellen sind generiert. [Was gezeichnet und was gemessen ist](docs/ARCHITECTURE.md#drawn-not-measured)
- Die Bildrate hängt von Gerät, Auflösung und Szene ab. Im lokalen Test mit Chrome auf einem Mac mit M4 lag das 95. Perzentil der Abstände zwischen Animationsaufrufen beim Einstieg bei rund 17 ms (Median aus vier Läufen, 1440 × 900 CSS-Pixel, Pixeldichte 2). Das misst den Rhythmus der Browseraufrufe und lässt keine Aussage über jedes tatsächlich angezeigte Bild zu.

## Lokal starten

Du brauchst Node.js 22.12 oder neuer. Alle Daten liegen im Repository.

```bash
git clone https://github.com/Jonas480185/atlas.git
cd atlas
npm ci
npm run dev
```

| Befehl | Zweck |
|---|---|
| `npm run build` | Prüft die Typen und schreibt eine statische Seite nach `dist/`. Sie läuft auf jedem Webserver, auch in einem Unterordner |
| `npm run preview` | Zeigt diesen Build lokal an |
| `npm test` | Testet Seewege, Simulation, Befehle, Häfen und Sicherheitsregeln |
| `npm run backtest` | Rechnet die Ereignisse aus der Tabelle oben nach |

[GitHub Actions](.github/workflows/ci.yml) prüft Pull Requests und Änderungen an `main`. Die Veröffentlichung auf GitHub Pages ist auf `main` in öffentlichen Repositories beschränkt. Wer Atlas woanders hostet, setzt beim Build `SITE_URL` auf die eigene Adresse, damit geteilte Links ein Vorschaubild zeigen.

## Sicherheit

Der Build enthält eine strenge Content Security Policy, speichert nichts im Browser und kontaktiert keinen anderen Server. Die Abhängigkeiten sind auf feste Versionen gesetzt und werden bei jedem Pull Request geprüft. Einzelheiten und der Meldeweg für Sicherheitslücken stehen in [SECURITY.md](SECURITY.md).

## Daten und Quellen

Alle Daten wurden für Atlas zusammengefasst, umgerechnet oder umgewandelt.

| Quelle | Verwendet für | Bedingungen |
|---|---|---|
| [OECD ICIO](https://www.oecd.org/en/data/datasets/inter-country-input-output-tables.html), Ausgabe 2026, Jahr 2023, über [Zenodo 25008797](https://zenodo.org/records/25008797) (L. B. Bhusal) | Wer was von wem kauft | CC BY 4.0, Bedingungen der OECD |
| [CEPII BACI](https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37) V202501, Jahr 2023 (Gaulier und Zignago, 2010) | Gehandelte Tonnen | Etalab Open Licence 2.0 |
| Source: International Monetary Fund, [PortWatch](https://portwatch.imf.org), 2019 bis November 2026 | Häfen und beobachteter Verkehr an den Meerengen | [IWF-Bedingungen für Statistikdaten](https://www.imf.org/en/about/copyright-and-terms) |
| [NASA Blue Marble](https://science.nasa.gov/earth/earth-observatory/) 2004 und [GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api), VIIRS-Mosaike von März und April 2024 | Satellitenfarben, Nahaufnahmen, Wolken | Frei mit Quellenangabe |
| [NASA Black Marble](https://science.nasa.gov/earth/earth-observatory/) 2016 | Lichter der Städte | Frei mit Quellenangabe |
| [Natural Earth](https://www.naturalearthdata.com) 1:10 Mio. und 1:50 Mio. | Küsten, Grenzen, Namen, Einwohnerzahlen der Städte | Gemeinfrei |
| [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (SRTM, GMTED, ETOPO1) | Relief und Meerestiefe | Quellenangabe |
| [Weltbank](https://data.worldbank.org) | Bevölkerung | CC BY 4.0 |

Grenzen und Namen folgen Natural Earth und sind keine Stellungnahme zu Gebietsstreitigkeiten.

## Lizenz

Der Code steht unter der [MIT-Lizenz](LICENSE). Für die Daten in `public/` gelten weiter die Bedingungen aus der Tabelle. Vor einer kommerziellen Nutzung solltest du die des IWF prüfen. [Hinweise zu Software von Dritten](THIRD-PARTY-NOTICES.md)

---

<div align="center">
Entwickelt von <a href="https://github.com/Jonas480185">Jonas Lunkwitz</a>
</div>
