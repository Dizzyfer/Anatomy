# Grid collapse

A national grid at night on a plinth, running at 50 hertz. Set up the day, then trip power stations and watch the frequency fall at the rate the spinning machines allow. The governors fight back, the protection relays drop whole suburbs to save the rest, and, if that is not enough, the whole thing goes dark. Then watch it come back from nothing with a black start, or try to save it yourself, by hand.

The point of it: **shed a little on purpose, hours ahead, or the physics sheds a lot for you in under a second.**

**[▶ Play with it](https://dizzyfer.github.io/Anatomy/grid/)** · [light version](https://dizzyfer.github.io/Anatomy/grid/light.html)

## What you can do

The controls sit beside the scene on a computer, and in a sheet with three tabs (Break, Grid, Run) on a phone.

- **Set the day** (Grid).
  - Presets:
    - *Evening peak:* 30 GW, 35 coal units spinning, 99 GW·s of inertia.
    - *Midday:* 26 GW with 6 GW of solar and the pumps drawing 1 GW. 22 coal units, 63 GW·s.
    - *Night:* 20 GW, 20 coal units, 61 GW·s.
  - Sliders for **demand** (18 to 32 GW), **solar** (0 to 12 GW, midday only: the sun is down otherwise), **wind** (0 to 6 GW) and **import** (0 to 2 GW).
  - Moving one re-runs the dispatch. More sun means fewer coal units: at midday, 12 GW of solar leaves 13 coal units and 40 GW·s, against 31 units and 86 GW·s with none.
  - Above about 30.8 GW the units run past 92 % and the headroom left for the governors shrinks.
  - The sliders only move while all is calm. Once something has tripped they lock until Reset, because demand and sunshine do not change by gigawatts in a second.
  - **Why there is no inertia slider:** inertia is not a setting. It is what is spinning, so it comes out of the dispatch. The meter shows it.
- **Break something.**
  - One coal unit: a 722 MW rating, running at 664 MW.
  - Three units at one station together: 1,993 MW as they run, the credible multiple trip the reserves are sized against.
  - The interconnector, whatever it is importing.
  - *A cloud passes* (midday): 3 GW of solar fades over 30 s.
  - Or click a coal or nuclear unit in the scene to trip it (shift-click for the whole station). Hover over anything to read what it is.
- **Shed now:** drop 500 MW by hand in the middle of an event. It can never shed more than the event has lost. Shed more than the governors need, though, and the frequency climbs: past 50.5 Hz the page warns you, and past 51.5 Hz the generators trip.
- **Switch the load shedding relays off.** This is the sabotage switch: nothing sheds automatically.
- **Add batteries:** 500 MW in half a second below 49.8 Hz, tapering to nothing at 49.95 Hz, from a 250 MWh store.
- **Set a scheduled load shedding stage, 0 to 8,** of 1,000 MW each, ahead of time. The margin is held as spinning reserve, so the next trip finds more help waiting. Like the sliders, it locks once an event has started.
- **Black start** after a blackout. The camera follows each step:
  1. The pumped storage station's diesel will not crank, so Gertie kicks it over (see below).
  2. One pumped storage unit spins up on its own: 333 MW and 0.8 GW·s. It is the only lit thing in the country.
  3. It charges a dead line, pylon by pylon, to coal station 4. In real life this is the hard step, because an unloaded line makes reactive power and the far end's voltage climbs. This model has no voltages, so here the line simply lights up.
  4. The coal station's fans, pumps and mills start: 15, 15 and 10 MW, each one only once the island has settled from the last. The page runs this stretch four times faster. The island's low point is 49.24 Hz.
  5. A coal unit's boiler is fired and its turbine run up beside the island. A synchroscope shows its phase against the island's, and the breaker closes when the slip is under 0.1 Hz and the angle within 10°.
  6. You pick up the first town a block at a time, house by house. The next block only works once the island has settled.
     - 50 MW holds the 49 to 51 Hz band (low point 49.38 Hz).
     - 100 MW survives but dips to 48.78 Hz.
     - 300 MW is too much for 1,055 MW of machines, and the island trips.
  7. Then the rest of the country comes back in a wave, outward along the lines from the dam.
- **Save the grid:** five rounds with the automatic relays off. See below.
- **Slow motion, Replay** (everything you did since the first event, again, exactly), **the demo tour,** and **sound:** the mains hum, whose pitch follows the frequency, plus relay clunks.

The meter shows:
- the frequency on a dial (45 to 51 Hz), how far it is from 50 Hz, and how fast it is changing;
- a 60 second chart from 47.5 to 50.5 Hz, with the first stage and the trip line labelled;
- what is being made against what is being used, the inertia spinning, the fast reserve left and the biggest single loss;
- **what is covering the loss:** a bar split into load easing off, the governors, the regulating reserve, batteries and load shed. It shows why the frequency stops falling, and why it then sits low;
- the synchroscope during the black start, and how much has come back;
- 13 lamps, one for each load shedding stage (hover over one for its setting).

When a stage fires, its suburb gets a red ring and a label, and the camera comes back from the station so you can see it go dark.

## Save the grid

Five rounds, the same for everyone. The automatic load shedding relays are off. You have **Shed now** (500 MW a press, or the S key) and the batteries, once (B). After five seconds' warning comes the event; keep the grid up for 60 s and above 49.5 Hz, shedding as little as you can.

| Round | What happens | Doing nothing | Shedding early (at most four presses a second, battery at once) |
|---|---|---|---|
| 1 | One unit, at night | Kept | Kept, nothing shed |
| 2 | Two units, evening peak | Stuck at 49.29 Hz | Kept on the battery alone |
| 3 | Three units, midday | Blackout | Kept: 982 MW-minutes shed |
| 4 | A cloud at midday with 9 GW of solar, then the interconnector | Blackout | Kept: 1,708 MW-minutes |
| 5 | A whole station on a windy night | Blackout | Kept, just: low point 47.96 Hz, 3,440 MW-minutes |

The interconnector's own relay stays armed with the load shedding relays off, so in round 5 it goes too.

**Scoring.** A round you keep scores 200, plus up to 800 for how little you shed: 800 × (1 − MW-minutes shed ÷ (MW lost × 1 minute)). A blackout scores 0. Round 5 needs fast hands: two presses a second are not enough. Your best total is kept in this browser.

## The demo tour

Five cases, run on the physics, in under two minutes a loop. The words come from measured runs, and the tests check the physics still gives them.

- **A. Evening peak, one unit trips (664 MW).** Frequency falls to 49.68 Hz. The governors catch it with the fast reserve, and it settles about 0.15 Hz low while the slower reserve takes over. That reserve, 545 MW, is less than the loss, so it never quite gets back to 50 here; in real life operators start more units over the next hour (not modelled).
- **B. Evening peak, three units at one station trip together.** 1,993 MW is three times the 650 MW fast reserve.
  - Below 49.2 Hz the relays drop suburbs: stages 1 and 2, 1,200 MW in all.
  - The low point is 49.13 Hz, and the rest of the country keeps its lights.
- **C. Midday, the same three units.** With a third less inertia it falls faster.
  - The low point comes 1.5 s after the trip instead of 2.4 s.
  - Three stages go: 1,560 MW.
- **E. Midday with 12 GW of solar, the same three units.** Inertia is down to 40 GW·s with 13 coal units.
  - It bottoms out 0.95 s after the trip, at 49.00 Hz.
  - Four stages go: 2,080 MW.
- **D. Evening, the same three units, load shedding relays switched off.** Nothing sheds.
  - At 49.0 Hz the interconnector trips too.
  - At 47.5 Hz the generators give up, 12.7 s after the trip, and everything goes dark.
  - Then comes the black start, with Gertie. The tour picks up one block by hand, then runs the rest of the first town on the same physics, fast.

## The numbers

| Value | Where it comes from |
|---|---|
| 13 automatic load shedding stages, at 49.20, 49.15, 49.10, 49.05 and 49.00 Hz (2 % of load each), then 48.8, 48.7, 48.5, 48.4, 48.2, 48.1, 47.9 and 47.8 Hz (5 % each), 0.2 s delay | South African Grid Code, System Operation Code v10.1 (January 2022), Section 9.2, Table 1 |
| Interconnector trip below 49.0 Hz for 0.5 s; pumped storage pumps stopped below 49.5 Hz for 10 s; gas turbines started below 49.4 Hz for 20 s | Same table |
| Fast (instantaneous) reserve 650 MW at peak, 850 MW off-peak, fully in within 10 s | Ancillary Services Technical Requirements 2023/24 to 2027/28, 3.2.1 and Table 1 |
| Regulating reserve 545 MW, responding within 10 s, fully in within 10 minutes | Same, 3.3.1 and Table 2 |
| A coal unit of 722 MW; three of them as the credible multiple trip (2,166 MW at rating; 1,993 MW here, where they run at 92 %) | Same, 3.4.2 A |
| Black start: at least two facilities contracted; the black start supply holds 49.0 to 51.0 Hz | Grid Code 2.1.1(6); ASTR 4.1 |
| Isolated hydro governor: temporary droop R_T = [2.3 − 0.15 (Tw − 1)] Tw / T_M, reset time T_R = [5 − 0.5 (Tw − 1)] Tw | Kundur, *Power System Stability and Control* (1994), 9.1.3 |
| Inertia constants: coal 3.5 s, nuclear 4.0 s, pumped storage 2.5 s, gas 5 s; wind and solar none | ERCOT, *Inertia: Basic Concepts and Impacts on the ERCOT Grid* (2018), fleet ranges |
| Governor droop 4 % | "typically 4 or 5 %", TAMU ECEN 667 lecture on governors |
| Scheduled load shedding up to 1,000 MW per stage | The Citizen, *Load shedding stages explained* (2021) |
| About 30 GW at evening peak | The size of the South African winter peak (about 31 GW in week 24 of 2024, weekly system status report, figures marked unverified by the report) |

**Assumptions, labelled as such:**
- Load damping D = 1.5: load eases off 1.5 % for every 1 % the frequency falls. The usual textbook range is 1 to 2.
- Generators trip below 47.5 Hz or above 51.5 Hz. Real settings vary by plant. 47.5 Hz is the bottom of the band European codes make connected equipment ride through (EU 2016/1388, Annex I).
- Nuclear units give no governor response.
- Above 50.15 Hz the governors back off by at most 30 % of thermal output.
- The batteries: 500 MW in half a second below 49.8 Hz, tapering to nothing at 49.95 Hz, from 250 MWh.
- The gas turbines take 2 minutes to synchronise (only then do they add inertia) and 5 to load up.
- A passing cloud takes 3 GW over 30 s.
- A scheduled stage set ahead of time is held as spinning reserve.
- Shed now: 500 MW a press, never more than the event has lost. Load shed by hand darkens the next suburbs in the relays' order.
- The black start:
  - the island is run as one machine, governed by the hydro rule above with a water starting time Tw of 1 s and a 0.5 s gate;
  - the auxiliaries (15, 15 and 10 MW), each started once the island is within 0.2 Hz of 50 and barely changing;
  - the 2 s of boiler firing, and the synchroniser (slip from 0.3 Hz settling to 0.08 Hz);
  - the 900 MW first town and the 50, 100 and 300 MW blocks;
  - its times are compressed.
- The five Save the grid rounds and their scoring.

**Made up:** this country, its stations and towns and where they are; the dispatch (every unit at 92 % of its rating); how the suburbs are split between the stages; the 1,000 MW interconnector.

## The model

One frequency for the whole grid. Every unit sees the same frequency, which is how the textbook frequency model works. There are no power flows, no voltages and no line overloads, so the grid cannot split in two here, as real grids sometimes do.

The swing equation, in MW and MW·s:

    (2 H_sys / f0) df/dt = P_made - P_used,    H_sys = sum of H x MVA over the machines spinning

- **Steps:** it runs in fixed 5 ms steps.
- **Governors:** outside 49.85 to 50.15 Hz they move towards their 4 % droop line through a first-order lag, which gets 95 % of the way in 10 s. They are capped at the fast reserve.
- **Regulating reserve:** brings the frequency back to 50 Hz over minutes.
- **Relays:** each one acts once it has seen its setting for its time.
- **Black start island:** the same equation on one or two machines. The pumped storage unit leads it isochronous, with the temporary droop and reset a hydro unit is given to run on its own, so it brings the island back to 50 Hz without ringing.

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
  - `challenge.js` holds the five Save the grid rounds.
- **The page:**
  - `layout.js` and `models.js` are the country.
  - `hud.js` is the meter.
  - `sound.js` is the hum.
  - `gertie.js` and `gertie-tread.js` are Gertie.
  - `restore.js` says what the black start lights and in what order, `picking.js` what is under the pointer, and `page.js` puts it all on the page.
- **Tests:** `test/` holds the node tests (physics, relays, island, tour cases, the challenge) and the page tests (Chrome, from disk, with a stepped clock): layout at desktop, phone and landscape sizes, the controls, the meter, a black start that must change the scene at every step, and the challenge. `node grid/test/measure.mjs` prints what the physics does in each tour case.

A toy, not a simulator: it is for seeing how a grid holds its frequency, not for studying a real one.
