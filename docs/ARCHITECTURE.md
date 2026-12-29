# How Atlas is built

```mermaid
flowchart LR
  subgraph once["pipeline/, Python, run once"]
    open["Open data<br/>trade, ports, satellite, relief"] --> bake["Baked files<br/>in public/"]
  end
  subgraph worker["src/sim/, Web Worker"]
    route["Routing"] --> freight["Freight rates"] --> economy["Economy"]
    route --> fleet["Voyages"]
  end
  subgraph main["src/globe/ and src/ui/, main thread"]
    scene["three.js scene"]
    ui["React panels"]
  end
  bake --> route
  economy -->|daily state| ui
  economy -->|losses and gains| scene
  fleet -->|departures and turns| scene
  ui -->|events| route
```

- **Sea network.** Great-circle legs between coastal turning points, ports and surveyed channels, 1,700 nodes in all. Seventeen passages are gates that tag every leg crossing them.
- **Routing.** Each of 35,430 cargo flows takes its cheapest route, by vessel type. When a passage shuts, waiting competes with the detour. A short blockage makes ships queue; a long one sends them round.
- **Economy.** A daily input-output model of 92 economies and 14 sectors with stocks, rationing, supplier switching, tariffs and price pass-through.
- **Fleet.** About 4,200 markers sail real flows, each standing for several ships. The worker only announces departures and course changes. Positions are a function of the clock, so no positions are streamed between threads.
- **Rendering.** About a dozen draw calls. Land and sea are a cube-sphere quadtree that refines towards the camera and is displaced by real height and depth data. Thirteen straits and harbours load a sharper patch on approach. Output goes through HDR bloom and tone mapping, and resolution drops when frames run long.
- **Harbours and cities.** Close to the ground, 209 ports and 994 cities are built from three instanced shapes. Only what is near the camera is generated, and always the same way. On first approach, Atlas fetches a compressed set of local coastlines. Each 96 km window uses the finer land polygons that locate the quays. One 192 × 192 single-channel tile is on the GPU at a time. If the optional file is unavailable, the global coast still works.
- **Time travel.** Every action is logged. The model runs on a fixed quarter-day grid, so replaying the log rebuilds any earlier day exactly; a test checks this.

## Drawn, not measured

The position and direction of each quay come from the coastline and city size from population, but cranes, stacks, buildings, street grids, fields, waves, lightning and the northern lights are generated. The moon's place in the sky is chosen for looks. Harbours and buildings share the ships' oversized scale. A schematic dredged basin gives the berths enough water at this scale.

Mountains are exaggerated about 4 to 16 times and the sea floor 1.5 to 7 times, ships are drawn far larger than life, and the Suez and Panama canals are widened to about 5 km so that ships fit in them. The clouds are a composite of seven days in spring 2024, not live weather.

## Rebuilding the data

The baked files in `public/` come from `pipeline/`. To rebuild them you need about 1.2 GB of disk, Python 3 and `numpy pandas numba scipy shapely pillow rdata`. Run `fetch.sh` and `fetch_imagery.sh`, then `network.py`, `economy.py`, `textures.py`, `imagery.py`, `places.py` and `shorelines.py`, all from inside `pipeline/`. Each Python step was run to produce the committed files; `fetch.sh` collects the individual downloads into one script and has not been run from start to finish.
