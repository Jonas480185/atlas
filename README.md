# Atlas

A live 3D model of world trade. Turn the globe, close a strait, and watch ships reroute, deliveries slow down and economies respond.

![Shipping lanes and ships across the Indian Ocean, with night falling over Asia](docs/globe.webp)

| Singapore, with ships alongside | Riding along with a container ship |
|---|---|
| ![Cranes, container stacks and tanks on the quay, ships passing](docs/harbour.webp) | ![A container ship at sea under a cloudy sky](docs/ride-along.webp) |

| The Suez Canal closed | The Strait of Hormuz, shut |
|---|---|
| ![Countries rise with the size of their loss](docs/suez-closed.webp) | ![A barrier across the strait with tankers queueing behind it](docs/hormuz.webp) |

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

- **Drag an event onto the globe.** Take a token from the left edge and drop it on a strait, port or country. Clicking the token and then the target works too. A tariff needs two countries: who raises it, then who it hits.
- **Turn the ring** that appears at the event to change its strength. Arrow keys work when it has focus, Delete ends the event. Events combine.
- **Pick a scenario**, or start **the story of Suez**, a guided sequence of about 70 seconds whose figures come from the running model.
- **Go back in time** by dragging along the timeline. Ships, colours and figures return to that day. "Change history from here" drops what came after and runs on.
- **Ride along** with a ship: click one, then "Ride along". Time slows down while you are aboard.
- **Type a command**; press `/` to start. Examples: `close hormuz 95% 60 days`, `close shanghai 2 weeks`, `tariff us china 60%`, `embargo india china`, `cut taiwan electronics 50%`, `go rotterdam`.
- **Read the result** in the figures along the top (click them for the full set), the running list of consequences, and the countries. A country rises with the size of its change: magenta for a loss, teal for a gain.
- Drag to turn, scroll to zoom towards the pointer, right-drag to tilt, space to pause, Escape to go back. "View" holds clouds, sunlight, sound (off at the start) and six places worth a visit. H hides the controls, for screenshots.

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
- **Rendering.** About a dozen draw calls. Land and sea are a cube-sphere quadtree that refines towards the camera and is displaced by real height and depth data. Thirteen straits and harbours load a sharper patch on approach. Output goes through HDR bloom and tone mapping, and resolution drops when frames run long.
- **Harbours and cities.** Close to the ground, 209 ports and 994 cities are built from three instanced shapes. Only what is near the camera is generated, and always the same way.
- **Time travel.** Every action is logged. The model runs on a fixed quarter-day grid, so replaying the log rebuilds any earlier day exactly; a test checks this.

What is drawn, not measured: the position and direction of each quay come from the coastline and city size from population, but cranes, stacks, buildings, street grids, fields, waves, lightning and the northern lights are generated. The moon's place in the sky is chosen for looks. Harbours and buildings share the ships' oversized scale.

What is not to scale: mountains are exaggerated about 4 to 16 times and the sea floor 1.5 to 7 times, ships are drawn far larger than life, and the Suez and Panama canals are widened to about 5 km so that ships fit in them. The clouds are a composite of seven days in spring 2024, not live weather.

The equations, assumptions and known weaknesses are in [docs/MODEL.md](docs/MODEL.md). Every behavioural constant is in [`src/sim/params.ts`](src/sim/params.ts), and the app shows the main ones under "How it works".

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

Atlas understates price spikes, and output effects have not been checked against observed GDP.

## Put it online

`npm run build` makes a static site. Set `SITE_URL` when building, for example `SITE_URL=https://example.com/atlas/ npm run build`, so that shared links show the preview image.

## Data

| Source | Used for | Terms |
|---|---|---|
| [OECD ICIO](https://www.oecd.org/en/data/datasets/inter-country-input-output-tables.html), 2026 edition, year 2023, via [Zenodo 25008797](https://zenodo.org/records/25008797) (L. B. Bhusal) | Who buys what from whom | CC BY 4.0; OECD terms |
| [CEPII BACI](https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37) V202501, year 2023 | Tonnes traded | Etalab open licence |
| [IMF PortWatch](https://portwatch.imf.org), 2019 to November 2026 | Ports and observed passage traffic | IMF terms |
| [NASA Blue Marble](https://science.nasa.gov/earth/earth-observatory/) 2004 and [GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api) VIIRS mosaics, March and April 2024 | Satellite colour, close-ups, clouds | Free with credit |
| [Natural Earth](https://www.naturalearthdata.com) 1:10m and 1:50m | Coasts, borders, names, city populations | Public domain |
| [NASA Black Marble](https://science.nasa.gov/earth/earth-observatory/) 2016 | City lights | Free with credit |
| [Mapzen terrain tiles](https://registry.opendata.aws/terrain-tiles/) (SRTM, GMTED, ETOPO1) | Relief and sea depth | Attribution |
| [World Bank](https://data.worldbank.org) | Population | CC BY 4.0 |

Borders and names follow Natural Earth and imply no position on any dispute.

The baked files in `public/` come from `pipeline/`. To rebuild them you need about 1.2 GB of disk, Python 3 and `numpy pandas numba scipy shapely pillow rdata`. Run `fetch.sh` and `fetch_imagery.sh`, then `network.py`, `economy.py`, `textures.py`, `imagery.py` and `places.py`, all from inside `pipeline/`. Each Python step was run to produce the committed files; `fetch.sh` collects the individual downloads into one script and has not been run from start to finish.
