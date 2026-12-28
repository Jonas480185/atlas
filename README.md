<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/wordmark-dark.png">
  <img src="docs/media/wordmark-light.png" alt="Atlas" height="72">
</picture>

### Close a strait. Watch the world economy react.

A 3D model of world trade that runs entirely in your browser.

[![CI](https://github.com/Jonas480185/atlas/actions/workflows/ci.yml/badge.svg)](https://github.com/Jonas480185/atlas/actions/workflows/ci.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-2f7d88)](LICENSE)

**[Open Atlas](https://jonas480185.github.io/atlas/)** · [Try this first](#try-this-first) · [How it works](#how-it-works) · [How far to trust it](#how-far-to-trust-it) · [Run it locally](#run-it-locally)

<a href="https://jonas480185.github.io/atlas/"><img src="docs/media/suez.webp" width="100%" alt="Animation: the Suez Canal is closed, ships turn round the Cape of Good Hope and countries rise with the size of their loss"></a>

</div>

Drop an event on the globe and ships at sea change course. Freight gets dearer, stocks run down, factories slow, prices move. Atlas follows this through 35,430 cargo flows, 92 economies and 14 industries. The starting point is open trade data.

| Singapore, with ships alongside | Aboard a container ship |
|---|---|
| <img src="docs/harbour.webp" width="410" alt="Cranes, container stacks and tanks on the quay, ships passing"> | <img src="docs/ride-along.webp" width="410" alt="A container ship at sea under a cloudy sky"> |
| **The Strait of Hormuz, shut** | **Three months without Suez** |
| <img src="docs/hormuz.webp" width="410" alt="A barrier across the strait with tankers queueing behind it"> | <img src="docs/suez-closed.webp" width="410" alt="Countries rise with the size of their loss"> |

All pictures show the running app. No account, no tracking, no server: the page loads its own files and nothing else.

## Try this first

1. **Close Suez.** Drag "Close a strait" onto the canal, then turn the ring to choose how much of the traffic stops.
2. **Ride along.** Click a ship and choose "Ride along".
3. **Go back in time.** Drag along the timeline. "Change history from here" lets you take another path.
4. **Type it.** Press `/` and enter `close hormuz 95% 60 days`, `tariff us china 60%` or `cut taiwan electronics 50%`.
5. **Sit back.** Under "Scenarios", the story of Suez explains itself in about 70 seconds.

<details>
<summary>All controls</summary>

| Action | Input |
|---|---|
| Turn, zoom, tilt | Drag, scroll, right-drag |
| Place an event | Drag a token onto the globe, or click the token and then the target. A tariff needs two countries: who raises it, then who it hits |
| Change its strength | Turn the ring, or use the arrow keys when it has focus. Delete ends the event |
| Pause | Space |
| Command line | `/` |
| Hide the controls for a screenshot | H |
| Go back | Escape |
| Clouds, sunlight, sound, six places worth a visit | "View" |

Events combine. A country rises with the size of its change: magenta for a loss, teal for a gain. Click the figures along the top for the full set.

</details>

Works best on a computer with graphics acceleration and WebGL 2. Phones and low-memory devices get smaller textures and fewer ships. Add `?q=low` or `?q=high` to the address to choose yourself.

## How it works

```mermaid
flowchart LR
  data["Open data<br/>trade, ports, satellite, relief"] -->|prepared once in Python| sim
  subgraph sim["Simulation, in a Web Worker"]
    routes["Ship routes"] --> freight["Freight rates"] --> economy["Stocks, output, prices"]
  end
  sim --> globe["Globe in three.js"]
  sim --> panels["Panels in React"]
  panels -->|your events| sim
```

- **Every cargo flow weighs waiting against going round.** Short closures make a queue, long ones a detour. Ships already at sea turn off from where they are.
- **The past is replayed, not recorded.** Actions are logged and the model runs on a fixed quarter-day grid, so any earlier day can be rebuilt exactly. [A test checks this.](tests/)
- **The planet is real geometry.** Land and sea are displaced by height and depth data and refine towards the camera. Close up, 209 ports and 994 cities are built from three shapes.
- **Nothing is streamed.** The worker announces departures and course changes. Each ship's position follows from the clock.

More in [Architecture](docs/ARCHITECTURE.md) and [The model](docs/MODEL.md), with every equation and assumption. All constants sit in [`src/sim/params.ts`](src/sim/params.ts).

## How far to trust it

The baseline is measured. The response to an event is a model: read it for mechanisms and rough size, not as a forecast.

| Check | Atlas | Observed |
|---|---|---|
| Red Sea 2024, Suez traffic, × normal | 0.53 | 0.53 (the share diverting is an input) |
| Red Sea 2024, Cape traffic, × normal | 1.85 | 1.81 |
| Red Sea 2024, peak container rate, × normal | 1.62 | about 2 to 3.5 |
| Suez grounding 2021, ships queued, mean of 12 runs | 480 ± 47 | about 370 to 420 |
| Hormuz 2026, energy price month 1, × normal | 1.36 | 1.45 (used for tuning) |
| Hormuz 2026, energy price month 2, × normal | 1.43 | 1.65 |

**Limits**

- Atlas understates price spikes, and output effects have not been checked against observed GDP.
- Governments, central banks and exchange rates do not react.
- Ships, harbours and canals are drawn far larger than life, and mountains are exaggerated. Cranes, buildings and waves are generated. [What is drawn and what is measured](docs/ARCHITECTURE.md#drawn-not-measured)
- Frame rate has only been measured with software rendering, not on a range of graphics cards.

## Run it locally

You need Node 22.12 or newer. All data is in the repository.

```bash
git clone https://github.com/Jonas480185/atlas.git
cd atlas
npm ci
npm run dev
```

| Command | What it does |
|---|---|
| `npm run build` | Checks types and writes a static site to `dist/`, which any web server can host, also from a subfolder |
| `npm run preview` | Serves that build locally |
| `npm test` | Tests the sea network, the simulation, commands, harbours and the security rules |
| `npm run backtest` | Replays the real disruptions above |

Every change to `main` is tested, built and published by [GitHub Actions](.github/workflows/ci.yml). To host a copy elsewhere, set `SITE_URL` to its address when building, so that shared links show a preview image.

## Security

The build ships a strict Content Security Policy, stores nothing in the browser and contacts no other host. Dependencies are locked and audited on every pull request. Details and how to report a problem: [SECURITY.md](SECURITY.md).

## Data and credits

All sources were aggregated, resampled or converted for Atlas.

| Source | Used for | Terms |
|---|---|---|
| [OECD ICIO](https://www.oecd.org/en/data/datasets/inter-country-input-output-tables.html), 2026 edition, year 2023, via [Zenodo 25008797](https://zenodo.org/records/25008797) (L. B. Bhusal) | Who buys what from whom | CC BY 4.0; OECD terms |
| [CEPII BACI](https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37) V202501, year 2023 (Gaulier and Zignago, 2010) | Tonnes traded | Etalab Open Licence 2.0 |
| Source: International Monetary Fund, [PortWatch](https://portwatch.imf.org), 2019 to November 2026 | Ports and observed passage traffic | [IMF terms for statistical data](https://www.imf.org/en/about/copyright-and-terms) |
| [NASA Blue Marble](https://science.nasa.gov/earth/earth-observatory/) 2004 and [GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api) VIIRS mosaics, March and April 2024 | Satellite colour, close-ups, clouds | Free with credit |
| [NASA Black Marble](https://science.nasa.gov/earth/earth-observatory/) 2016 | City lights | Free with credit |
| [Natural Earth](https://www.naturalearthdata.com) 1:10m and 1:50m | Coasts, borders, names, city populations | Public domain |
| [Mapzen terrain tiles](https://registry.opendata.aws/terrain-tiles/) (SRTM, GMTED, ETOPO1) | Relief and sea depth | Attribution |
| [World Bank](https://data.worldbank.org) | Population | CC BY 4.0 |

Borders and names follow Natural Earth and imply no position on any dispute. The code is under the [MIT licence](LICENSE). The data in `public/` stays under the terms above, so check the IMF terms before any commercial use. [Third-party software](THIRD-PARTY-NOTICES.md)

---

<div align="center">
Built by <a href="https://github.com/Jonas480185">Jonas Lunkwitz</a>
</div>
