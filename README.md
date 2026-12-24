# Atlas

A live 3D model of world trade. Turn the globe, close a strait, and watch ships reroute, deliveries slow down and economies respond.

![The Suez Canal closed for 32 days: traffic moves to the Cape of Good Hope](docs/suez-closed.webp)

## Run it

You need Node 22.12 or newer and a browser with WebGL 2. All data is in the repository, so nothing is downloaded at run time.

```bash
npm install
```

```bash
npm run dev
```

Then open the address it prints. `npm run build` writes a static site to `dist/`, which any web server can host, including from a subfolder.

| Command | What it does |
|---|---|
| `npm test` | Runs the network, simulation and command tests |
| `npm run backtest` | Replays real disruptions and updates the comparison shown in the app |
| `npm run typecheck` | Checks types only |

Add `?q=low` to the address for smaller textures and a smaller fleet, or `?q=high` to force full quality. Phones and low-memory devices get the low setting on their own.

## Use it

- **Trigger an event** from the list, or pick a strait, port or country on the globe and act on it there. Events combine, and you can change their strength and length while they run.
- **Type a command**; press `/` to start. Examples: `close hormuz 95% 60 days`, `close shanghai 2 weeks`, `tariff us china 60%`, `embargo india china`, `cut taiwan electronics 50%`, `go rotterdam`.
- **Read the result** in the world panel, the delivery times, the list of what followed, and the country colours (output, prices or stocks).
- **Select a country** to see its trade arcs, the passages it depends on, and its industries. **Select a passage** to compare it with real ship counts since 2019.
- Drag to turn, scroll to zoom, right-drag to tilt, space to pause, Escape to go back.

## How it works

```
pipeline/ (Python, run once)      src/sim/ (Web Worker)              src/globe/, src/ui/ (main thread)
open data  ─►  baked binaries ─►  routing ─► freight ─► economy  ─►  three.js scene, React panels
                                     └──────► fleet (voyages) ────►  ship positions from the clock
```

- **Sea network.** Great-circle legs between coastal turning points, ports and surveyed channels, 1,700 nodes in all. Seventeen passages are gates that tag every leg crossing them.
- **Routing.** Each of 35,430 cargo flows takes its cheapest route, by vessel type. When a passage shuts, waiting competes with the detour. A short blockage makes ships queue; a long one sends them round.
- **Economy.** A daily input-output model of 92 economies and 14 sectors with stocks, rationing, supplier switching, tariffs and price pass-through.
- **Fleet.** About 4,200 markers sail real flows, each standing for several ships. The worker only announces departures and course changes. Positions are a function of the clock, so no positions are streamed between threads.
- **Rendering.** Six draw calls. The globe is one shader with sea depth, relief, city lights and country colours. Resolution drops when frames run long.

The equations, assumptions and known weaknesses are in [docs/MODEL.md](docs/MODEL.md). Every behavioural constant is in [`src/sim/params.ts`](src/sim/params.ts), and the app shows the main ones under "How it works".

## How far to trust it

The baseline is measured. The response to an event is a model: read it for mechanisms and rough size, not as a forecast.

| Check | Atlas | Observed |
|---|---|---|
| Red Sea 2024, Suez traffic, × normal | 0.53 | 0.53 (the share diverting is an input) |
| Red Sea 2024, Cape traffic, × normal | 1.85 | 1.81 |
| Red Sea 2024, peak container rate, × normal | 1.62 | about 2 to 3.5 |
| Suez grounding 2021, ships queued | 410 | about 370 to 420 |
| Hormuz 2026, energy price month 1, × normal | 1.36 | 1.45 (used for tuning) |
| Hormuz 2026, energy price month 2, × normal | 1.43 | 1.65 |

Atlas understates price spikes, and output effects have not been checked against observed GDP.

## Data

| Source | Used for | Terms |
|---|---|---|
| [OECD ICIO](https://www.oecd.org/en/data/datasets/inter-country-input-output-tables.html), 2026 edition, year 2023, via [Zenodo 25008797](https://zenodo.org/records/25008797) (L. B. Bhusal) | Who buys what from whom | CC BY 4.0; OECD terms |
| [CEPII BACI](https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37) V202501, year 2023 | Tonnes traded | Etalab open licence |
| [IMF PortWatch](https://portwatch.imf.org), 2019 to November 2026 | Ports and observed passage traffic | IMF terms |
| [Natural Earth](https://www.naturalearthdata.com) 1:50m | Coasts, borders, names | Public domain |
| [NASA Black Marble](https://science.nasa.gov/earth/earth-observatory/) 2016 | City lights | Free with credit |
| [Mapzen terrain tiles](https://registry.opendata.aws/terrain-tiles/) (SRTM, GMTED, ETOPO1) | Relief and sea depth | Attribution |
| [World Bank](https://data.worldbank.org) | Population | CC BY 4.0 |

Borders and names follow Natural Earth and imply no position on any dispute.

The baked files in `public/` come from `pipeline/`. To rebuild them you need about 1.2 GB of disk, Python 3 and `numpy pandas numba scipy shapely pillow rdata`. Run `fetch.sh`, then `network.py`, `economy.py` and `textures.py`, all from inside `pipeline/`. Each Python step was run to produce the committed files; `fetch.sh` collects the individual downloads into one script and has not been run from start to finish.
