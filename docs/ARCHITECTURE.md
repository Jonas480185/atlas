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

- **Sea network.** Great-circle legs between coastal turning points, ports and surveyed channels, 1,724 nodes and 5,182 undirected links in all. Seventeen passages are gates that tag every leg crossing them.
- **Routing.** The [router](../src/sim/router.ts) runs Dijkstra's algorithm from each destination using the costs for a vessel profile. In the baseline, 35,430 cargo flows share [397 shortest-path trees](../tests/network.test.ts). Each tree gives the next leg from every reachable node. A change to transit costs invalidates the cache. For a partial closure, a second router computes the detours for the diverted share of traffic.
- **Economy.** A daily input-output model of 92 economies and 14 sectors with stocks, rationing, supplier switching, tariffs and price pass-through.
- **Fleet.** 4,200 markers (2,200 at low quality) sail modelled cargo flows, each standing for several ships. The worker announces departures, course changes and arrivals. The renderer computes positions from the clock.
- **Rendering.** Land and sea are a cube-sphere quadtree that refines towards the camera and is displaced by real height and depth data. Thirteen straits and harbours load a sharper patch on approach. Output goes through HDR bloom and tone mapping. An initial pixel budget limits the cost on high-density screens. During loading, Atlas [samples the browser's frame interval](../src/globe/frame-budget.ts) so a 30 Hz cap alone cannot drive the scene down to minimum resolution. Sustained missed frames still reduce the pixel count. Moving the view for a panel updates the projection without reallocating the drawing buffers.
- **Harbours and cities.** Close to the ground, 209 ports and 994 cities are built from three instanced shapes. Only what is near the camera is generated, and always the same way. On first approach, Atlas fetches a compressed set of local coastlines. Each 96 km window uses the finer land polygons that locate the quays. One 192 × 192 single-channel tile is on the GPU at a time. If the optional file is unavailable, the global coast still works.
- **Time travel.** The worker takes snapshots at day boundaries and whenever an intervention starts, changes or ends, including closures that expire between days at high speed. Network changes carry a version counter so a route returns to normal even when the closure ends within one frame. Review reads recorded snapshots. Branching rebuilds the day by replaying the action log on a fixed quarter-day grid. A hidden tab suspends both clocks.

## From the map to a recorded day

Dragging a tool onto the globe and choosing a target by name both call the same [intervention builder](../src/ui/interventions.ts). In a two-way tariff scenario, reapplying a missing direction leaves the existing rate alone.

The [market panel](../src/ui/Markets.tsx) and [time controls](../src/ui/Timeline.tsx) read the same recorded observations. A threshold crossing creates a dated entry in the log. During a fast run the HUD can show one movement while the log keeps the others. The [history store](../src/ui/store.ts) thins older chart samples while keeping their extremes, first crossings and any pinned trading day. [Equity and currency readings](MARKETS.md) travel with each snapshot so the comparison, industry contributions and converted invoice use the same point in time. Rewinding hides future values and messages. The time scale stays fixed while dragging across the start of an intervention.

The [day picker](../src/ui/DayClock.tsx) opens an earlier recorded day for review. The [timeline](../src/ui/Timeline.tsx) places interventions and readings on the same axis. React updates the charts on simulation snapshots. Moving the pointer over a price chart previews a reading without advancing the simulation.

The [traffic archive](../src/ui/Traffic.tsx) has its own calendar. Pinning a month updates the passage table and comparisons without moving the simulation clock. Each bar shows the first passage’s monthly mean daily transits minus the second’s. *Widest* selects the largest absolute gap within the visible date range. The difference alone cannot establish that ships switched routes.

## Following a diversion

The [worker](../src/sim/worker.ts) uses a bit mask for the passages on each undisturbed route. [Destination shares](../src/sim/destinations.ts) sum annual tonnes by receiving port once per passage. *Volume* divides that sum by all cargo through the passage. *Dependence* divides it by all inbound sea cargo at the receiving port, including routes that cross no monitored passage. Only the six leading destinations per ranking and the passage totals leave the worker. On the desktop globe, direct arcs connect the passage to the selected ranking. Ship positions follow the underlying ocean graph.

[Camera control](../src/ui/focus.ts) distinguishes a preview from a direct intervention. A preview waits for the camera before committing a closure. A tool, command or inspector action applies immediately. The close-up aligns with a tagged network segment. The inset reuses the loaded globe texture and projects nearby vessel markers. Signal colours and openings reflect the restriction. A closed terminal stops its cranes and cargo vehicles.

[Route comparison](../src/globe/detour.ts) matches the same laden voyage across the change. It checks that the original plan still crossed the passage and the revised plan avoids it. Extra days compare arrival estimates and extra kilometres compare remaining distances from the turn. One instanced mesh draws both courses. A vessel with a hold order can still be sailing towards its anchorage. If no qualifying diversion exists, the view stays on the disruption. The camera can briefly pause fast runs to keep a short-lived comparison visible. Dragging or zooming releases control.

Boarding reuses the selected track. Camera presets rotate relative to the bow. Nearby hulls and wakes fade when they would block the view. Ship detail and terminal motion are visual. The optional port visit advances the current run by 21 days and pauses at the destination, where the figures cover the [whole destination economy](MODEL.md#3-production). This horizon is independent of the vessel's ETA.

## Drawn, not measured

The position and direction of each quay come from the coastline and city size from population, but cranes, stacks, buildings, street grids, fields, waves, lightning and the northern lights are generated. The moon's place in the sky is chosen for looks. Harbours and buildings share the ships' oversized scale. A schematic dredged basin gives the berths enough water at this scale.

Mountains are exaggerated about 4 to 16 times and the sea floor 1.5 to 7 times, ships are drawn far larger than life, and the Suez and Panama canals are widened to about 5 km so that ships fit in them. The clouds are a composite of seven days in spring 2024, not live weather.

## Rebuilding the data

The baked files in `public/` come from `pipeline/`. To rebuild them you need about 1.2 GB of disk, Python 3 and `numpy pandas numba scipy shapely pillow rdata`. Run `fetch.sh` and `fetch_imagery.sh`, then `network.py`, `economy.py`, `textures.py`, `imagery.py`, `places.py` and `shorelines.py`, all from inside `pipeline/`. Each Python step was run to produce the committed files; `fetch.sh` collects the individual downloads into one script and has not been run from start to finish.
