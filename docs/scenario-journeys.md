# Scenario journeys

The three cases connect a simulated voyage to a wider measure of trade. Open **Scenarios**, choose a case, and change one setting. The previous setting stays available for comparison. **Back to globe** restores the free simulation. The separate **Close Suez** shortcut and the events under **Quick events** affect that free simulation directly.

## What changes

| Case | Intervention on day 0 | Example voyage already at sea | Measures |
| --- | --- | --- | --- |
| Suez | Close the canal for 6, 20 or 90 days | Shanghai to Rotterdam, container ship | Dutch imports cleared that day, by value across all routes, and the world container rate |
| Hormuz | Restrict traffic by 50%, 75% or 95% for the whole run | Hamad to Karachi, gas carrier | Pakistan's combined oil, gas and coal inventory relative to target, and the world price index for those fuels |
| China | Cut goods production capacity by 25% and services capacity by 15% for 15, 45 or 90 days | Guangzhou to Los Angeles–Long Beach, container ship | Goods sent from China to the US and goods due there before local queues, by value across all modes |

The daily series starts with an undisturbed day 0 and ends at day 60. A 90-day intervention continues beyond the chart. The model uses the [same assumptions and limitations](MODEL.md) as the free globe. Atlas generates the voyages from a 2023 trade baseline. It provides no live tracking or forecasts.

## How to read a comparison

- **Route** shows the sampled fleet on day 5.5 for Suez and Hormuz and day 2.5 for China. **Play voyage** isolates the shipment. The gold marker follows its orders. A blue marker follows the schedule or, when the two Suez routes differ, the labelled alternative. An arrival uses the first quarter-day at the berth.
- **Ship** follows the vessel. Click the gold marker during playback to board at the selected quarter-day. **Back to voyage** returns to the paused clock. If a change puts the vessel in port, the map shows that arrival at the selected time. A later departure by the same vessel is a different voyage.
- **Port** shows the recorded arrival. When the tanker never arrives, the day 30 view reserves a berth for its blue outline. Other vessels can still dock. The representative container moves from bay 16 to the quay. Mooring and crane movements are illustrations, independent of the economic clock.
- **Impact** initially selects the lowest local reading. With two runs it selects the largest gap for the measure when one is visible. Drag the chart or use the arrow keys on its slider. Swap the pictured run at the quay without changing the date or camera.
- The yard counts full percentage points, rounded to the nearest bay. A normal day fills 100 bays, with room for another 15 on a rebound. Highlighted differences show the extra bays in the labelled run. The tanks show the level against a fixed normal mark. The quay and tanks stand for an aggregate index. They do not measure that port's throughput or storage capacity.

For example, play the 6-day and 90-day Suez closures to day 17.5. The first shipment has docked. The other is still sailing off West Africa and docks on day 27. The widest gap in national imports occurs on day 23. In China, select the 15-day cut. The first dip in dispatches occurs on day 1 and the first visible dip in deliveries on day 20. The second line in this single run shows the other end of the trade flow. Once a second setting is selected the chart compares the same measure across both runs. The 45-day and 90-day delivery curves coincide through day 60 even though dispatches diverge.

## Reproducibility and cost

[Trial selection](../src/sim/trials.ts) picks a laden ship by class, origin, destination and remaining sailing time **before** the event. Every choice uses the same seed, 4,200 markers and loaded supply pipeline, including at low graphics quality. Marker counts are scaled estimates. The economic model moves value through all the trade flows and does not infer a country's imports from a count of rendered containers.

A [worker request](../src/sim/worker.ts) owns a separate engine. It yields between batches so newer requests can supersede it. A run retains one ocean snapshot, changes of course up to the first arrival, that berth's occupancy, and one daily sample of the relevant ports and indices. The Chinese delivery index reads the day's scheduled slot before the economy consumes it. [Voyage playback](../src/globe/sailing.ts) interpolates between route instructions without advancing the free clock.

Only the open case caches completed settings. One suggested comparison can start while the initial run is visible. Changing case or leaving cancels pending work. Cover images load when the scenario picker opens. The deck, cranes, tanks and yard reuse the main WebGL canvas.

Run `npm test` for the fleet, clocks, cargo, harbour and worker checks. For a manual check, switch settings while the first calculation is pending, replay the examples above, then leave the case from the deck or quay. Confirm that the free globe returns to its prior time, selection and playback state.
