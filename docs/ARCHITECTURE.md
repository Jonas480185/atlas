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
- **Fleet.** 4,200 markers (2,200 at low quality) sail modelled cargo flows, each standing for several ships. The worker announces departures, course changes and arrivals. The renderer computes positions from the clock.
- **Rendering.** Land and sea are a cube-sphere quadtree that refines towards the camera and is displaced by real height and depth data. Thirteen straits and harbours load a sharper patch on approach. Output goes through HDR bloom and tone mapping. An initial pixel budget limits the cost on high-density screens. Resolution adapts to the frame interval. Moving the view for a panel updates the projection without reallocating the drawing buffers.
- **Harbours and cities.** Close to the ground, 209 ports and 994 cities are built from three instanced shapes. Only what is near the camera is generated, and always the same way. On first approach, Atlas fetches a compressed set of local coastlines. Each 96 km window uses the finer land polygons that locate the quays. One 192 × 192 single-channel tile is on the GPU at a time. If the optional file is unavailable, the global coast still works.
- **Time travel.** The worker takes snapshots at day boundaries even when a fast frame crosses several days. Network changes carry a version counter so a route returns to normal even when the closure ends within one frame. Review reads recorded snapshots. Branching rebuilds the day by replaying the action log on a fixed quarter-day grid. A hidden tab suspends both clocks.

## Comparing scenarios

The three [scenario journeys](scenario-journeys.md) pause the free globe. Each setting creates an isolated worker simulation with 4,200 markers at either quality level. It records a single fleet snapshot, the selected voyage's changes of course, sampled berths and 61 daily readings. The map, deck and quay all reuse the globe's renderer. A separate playback clock holds a quarter-day while the user is aboard.

## Following a diversion

The optional Suez shortcut keeps the current run. On reaching the canal it issues the same event as the 90-day scenario. [The comparison](../src/globe/detour.ts) matches the same laden voyage across the change, checks the old route for Suez and the new one for the Cape and measures the change in estimated arrival time. A single instanced mesh draws the two courses. If no voyage qualifies, Atlas shows a lane or canal reading instead.

Boarding reuses that ship's track. A single detailed container ship model is built on demand and reused. Nearby hulls and wakes fade if they would block the camera. The fleet model is unchanged. The optional port visit advances the current run by 21 days and pauses at the destination, where the figures cover the [whole destination economy](MODEL.md#3-production).

## Drawn, not measured

The position and direction of each quay come from the coastline and city size from population, but cranes, stacks, buildings, street grids, fields, waves, lightning and the northern lights are generated. The moon's place in the sky is chosen for looks. Harbours and buildings share the ships' oversized scale. A schematic dredged basin gives the berths enough water at this scale.

Mountains are exaggerated about 4 to 16 times and the sea floor 1.5 to 7 times, ships are drawn far larger than life, and the Suez and Panama canals are widened to about 5 km so that ships fit in them. The clouds are a composite of seven days in spring 2024, not live weather.

## Rebuilding the data

The baked files in `public/` come from `pipeline/`. To rebuild them you need about 1.2 GB of disk, Python 3 and `numpy pandas numba scipy shapely pillow rdata`. Run `fetch.sh` and `fetch_imagery.sh`, then `network.py`, `economy.py`, `textures.py`, `imagery.py`, `places.py` and `shorelines.py`, all from inside `pipeline/`. Each Python step was run to produce the committed files; `fetch.sh` collects the individual downloads into one script and has not been run from start to finish.
