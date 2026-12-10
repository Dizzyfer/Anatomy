# Grid collapse

A national grid at night on a plinth, running at 50 hertz. Trip power stations and watch the frequency fall at the rate the spinning machines allow. The governors fight back, the protection relays drop whole suburbs to save the rest, and, if that is not enough, the whole thing goes dark. Then bring it back from nothing with a black start.

The point of it: **shed a little on purpose, hours ahead, or the physics sheds a lot for you in under a second.**

**[▶ Play with it](https://dizzyfer.github.io/Anatomy/grid/)** · [light version](https://dizzyfer.github.io/Anatomy/grid/light.html)

## What you can do

- **Pick the scene.**
  - *Evening peak:* 30 GW of demand and 35 coal units spinning.
  - *Midday:* 26 GW, with 6 GW of solar and the pumped storage scheme pumping, so only 22 coal units are spinning. That means about a third less inertia.
- **Trip something.**
  - One 722 MW coal unit.
  - Three units at one station together: 2,166 MW, the credible multiple trip the reserves are sized against.
  - The interconnector, which is importing 1,000 MW.
- **Switch the load shedding relays off.** This is the sabotage switch: nothing sheds automatically.
- **Add batteries:** 500 MW delivered in half a second, whenever the frequency falls below 49.8 Hz.
- **Set a scheduled load shedding stage, 0 to 8,** up to 1,000 MW per stage.
  - Set it ahead of time and the margin is held as spinning reserve, so the next trip finds more help waiting.
  - Set it in the middle of an event and it is a manual load shed: demand drops at once.
- **Black start** after a blackout.
  - One pumped storage unit starts on its own and energises a line to a coal station.
  - It carries that station's auxiliaries, and a coal unit is relit and synchronised.
  - Then you pick up the first town a block at a time: 100, 200 or 400 MW.
  - 400 MW at once is more than a two-machine island can take, and it trips.
- **Slow motion, Replay** (the last event again, exactly), **the demo tour,** and **sound:** the mains hum, whose pitch follows the frequency, plus relay clunks.

The meter shows:
- the frequency, on a dial and a 60 second chart, with the load shedding settings marked;
- how fast it is changing;
- what is being made against what is being used;
- how much inertia is spinning;
- 13 lamps, one for each load shedding stage.

## The demo tour

Four cases, run on the physics. The words come from measured runs, and the tests check the physics still gives them.

- **A. Evening peak, one 722 MW unit trips.** Frequency falls to 49.68 Hz. The governors catch it with the fast reserve, and it settles just under 50.
- **B. Evening peak, three units at one station trip together.** 2,166 MW is more than three times the 650 MW fast reserve.
  - Below 49.2 Hz the relays drop suburbs: stages 1 and 2, 1,200 MW in all.
  - The low point is 49.13 Hz, and the rest of the country keeps its lights.
- **C. Midday, the same three units.** With a third less inertia it falls faster.
  - The low point comes 1.5 s after the trip instead of 2.4 s.
  - Three stages go: 1,560 MW.
- **D. Evening, the same three units, load shedding relays switched off.** Nothing sheds.
  - At 49.0 Hz the interconnector trips too.
  - At 47.5 Hz the generators give up, 12.7 s after the trip, and everything goes dark.
  - Then comes the black start, with Gertie.

## The numbers

| Value | Where it comes from |
|---|---|
| 13 automatic load shedding stages, at 49.20, 49.15, 49.10, 49.05 and 49.00 Hz (2 % of load each), then 48.8, 48.7, 48.5, 48.4, 48.2, 48.1, 47.9 and 47.8 Hz (5 % each), 0.2 s delay | South African Grid Code, System Operation Code v10.1 (January 2022), Section 9.2, Table 1 |
| Interconnector trip below 49.0 Hz for 0.5 s; pumped storage pumps stopped below 49.5 Hz for 10 s; gas turbines started below 49.4 Hz for 20 s | Same table |
| Fast (instantaneous) reserve 650 MW at peak, 850 MW off-peak, fully in within 10 s | Ancillary Services Technical Requirements 2023/24 to 2027/28, 3.2.1 and Table 1 |
| Regulating reserve 545 MW, responding within 10 s, fully in within 10 minutes | Same, 3.3.1 and Table 2 |
| A coal unit of 722 MW; three of them (2,166 MW) as the credible multiple trip | Same, 3.4.2 A |
| Black start: at least two facilities contracted; the black start supply holds 49.0 to 51.0 Hz | Grid Code 2.1.1(6); ASTR 4.1 |
| Inertia constants: coal 3.5 s, nuclear 4.0 s, pumped storage 2.5 s, gas 5 s; wind and solar none | ERCOT, *Inertia: Basic Concepts and Impacts on the ERCOT Grid* (2018), fleet ranges |
| Governor droop 4 % | "typically 4 or 5 %", TAMU ECEN 667 lecture on governors |
| Scheduled load shedding up to 1,000 MW per stage | The Citizen, *Load shedding stages explained* (2021) |
| About 30 GW at evening peak | The size of the South African winter peak (about 31 GW in week 24 of 2024, weekly system status report, figures marked unverified by the report) |

**Assumptions, labelled as such:**
- Load damping D = 1.5: load eases off 1.5 % for every 1 % the frequency falls. The usual textbook range is 1 to 2.
- Generators trip below 47.5 Hz or above 51.5 Hz. Real settings vary by plant. 47.5 Hz is the bottom of the band European codes make connected equipment ride through (EU 2016/1388, Annex I).
- Nuclear units give no governor response.
- Above 50.15 Hz the governors back off by at most 30 % of thermal output.
- The batteries: 500 MW, delivered in half a second.
- The gas turbines take 5 minutes to load up.
- A scheduled stage set ahead of time is held as spinning reserve.
- The black start: the 40 MW of auxiliaries, the 900 MW first town, and the block sizes. Its times are compressed.

**Made up:** this country, its stations and towns and where they are; the dispatch (every unit at 92 % of its rating); how the suburbs are split between the stages; the 1,000 MW interconnector.

## The model

One frequency for the whole grid. Every unit sees the same frequency, which is how the textbook frequency model works. There are no power flows, no voltages and no line overloads, so the grid cannot split in two here, as real grids sometimes do.

The swing equation, in MW and MW·s:

    (2 H_sys / f0) df/dt = P_made - P_used,    H_sys = sum of H x MVA over the machines spinning

- **Steps:** it runs in fixed 5 ms steps.
- **Governors:** outside 49.85 to 50.15 Hz they move towards their 4 % droop line through a first-order lag, which gets 95 % of the way in 10 s. They are capped at the fast reserve.
- **Regulating reserve:** brings the frequency back to 50 Hz over minutes.
- **Relays:** each one acts once it has seen its setting for its time.
- **Black start island:** the same equation on one or two machines. The pumped storage unit runs isochronous (droop plus reset), so it brings the island back to 50 Hz.

## Gertie

She stands by the pumped storage station in her hard hat and vest. When the grid goes dark, her hat goes. It always does.

In the black start, the diesel that should turn the first unit over will not crank, so she runs a treadmill generator and gives it the kick. **Supercow. The one made-up joke.** Everything after the kick is the island's physics.

## How it's built

Plain-script modules in `src/`, put together by `src/build.mjs` into one page per theme. It is drawn with the Mark II engine (`mk2/`), on top of [Anatomy](https://github.com/wheresryan22/anatomy) by Ryan (MIT).

- **Physics:**
  - `fleet.js` holds the numbers and the dispatch.
  - `grid.js` is the swing equation and the governors.
  - `relays.js` is the protection.
  - `island.js` is the black start.
  - `tour.js` holds the measured tour cases.
- **The page:**
  - `layout.js` and `models.js` are the country.
  - `hud.js` is the meter.
  - `sound.js` is the hum.
  - `gertie.js` and `gertie-tread.js` are Gertie.
- **Tests:** `test/` holds the node tests (physics, relays, island, tour cases) and the page tests (Chrome, from disk, with a stepped clock). `node grid/test/measure.mjs` prints what the physics does in each tour case.

A toy, not a simulator: it is for seeing how a grid holds its frequency, not for studying a real one.
