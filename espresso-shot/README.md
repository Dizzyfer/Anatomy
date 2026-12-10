# Espresso shot

Fig 40. A heat-exchanger espresso machine with an E61 group, modelled in Blender and live in the browser, and the physics of what happens inside it: the pump, the boiler, the heat exchanger and, above all, the puck. Pull a shot, change the grind, tamp it crooked, swap the shower screen, basket or portafilter, then start breaking things a real machine won't let you break. Gertie supplies the milk.

**[▶ Play with it](https://dizzyfer.github.io/Anatomy/espresso-shot/)** · [light version](https://dizzyfer.github.io/Anatomy/espresso-shot/light.html)

The older toy, [Fig 29: Espresso machine](../espresso/), is still there.

## What you can do

- **Pull a shot:** five seconds of pre-infusion, then 9 bar until 36 g are in the cup. The meter shows the pressure at the puck and in the boiler, the water and group temperatures, the flow, time, cup weight, strength (TDS), how much of the coffee dissolved (extraction) and the taste call. Or work the lever yourself: down, half (pre-infuse), up.
- **Change the coffee:** grind 150 to 700 µm, dose 14 to 22 g, a crooked tamp up to 4 mm, grounds spread properly or dumped in with clumps.
- **Change the parts:** vibration or rotary pump; stock, precision or bent shower screen; spouted or bottomless portafilter; 18 g, 20 g, stock or pressurised basket; the over-pressure valve and pressure switch settings.
- **The puck, cut through:** a slice of the bed coloured by water pressure, flow speed or how much has dissolved. A channel shows as a fast stripe.
- **Break it:** run the tank dry, jam the pressure switch, plug the safety valve, bridge the element's safety thermostat, jam the over-pressure valve, jam the group's relief valve and take the portafilter off (a sneeze), or let scale build up for years.
- **Cutaway** takes the casing off: water moving in the pipes, the boiler's water and bubbles, the element glowing when it runs dry.
- **The tour** runs five cases on load: dialled in, too coarse, too fine, a crooked tamp in the bottomless holder, and the boiler with three safety layers defeated. Press anything to take over.

## The numbers

**Real** (sourced or from standard physics):

- Water and steam properties from IAPWS-IF97 (saturation pressure and temperature exactly; enthalpies and densities from its tables every 10 °C).
- A vibration pump's flow falling with pressure (about 650 ml/min at 0 bar to nothing at 15 bar), from a common pump's published curve. The rotary pump holds 9 bar with its own bypass.
- The E61 group: the lever half up opens the inlet with the pump off; full pressure only arrives once the group's small expansion chamber has filled (kaffeemacher's E61 article).
- The puck: Darcy flow through a 2D slice of the bed with a Kozeny-Carman permeability, the bed squashing under the water's drag so flow stops rising above about 5 bar (Waszkiewicz et al. 2025); solubles in a fast pool and a slow pool after Cameron et al. 2020, the slow one diffusing out of the grains; the first drops about 25 % strong. Channels come from the instability where extraction opens a path that then takes more water (Lee, Smith and Arshad 2023); grounds swelling when wet (Mo et al. 2023).
- The taste call is the usual rule of thumb: under 18 % extracted reads sour, 18 to 22 % balanced, over 22 % bitter.
- The boiler: a pressure switch holding 1.0 to 1.3 bar, a safety valve at 1.8 bar and a 165 °C manual-reset safety thermostat on the element (common parts). The energy of a burst is the superheated water flashing to steam, from the steam tables. The milk heats by steam condensing in it.

**Fitted** (tuned so the model matches published behaviour): the permeability scale (a dialled shot takes 28 s), the extraction rates (it extracts 19.7 %), the bed's stiffness, the heat exchanger's heat transfer (the group idles at 94 °C and the first water after a long idle is too hot, so you flush).

**Made up** (labelled, a toy's choices): the 10 bar the boiler bursts at (about four times a guessed design pressure), the gicleur and over-pressure valve flows, how fast jets dig into the puck, how much of what dissolves becomes pore space, scale blocking half the screen after two years, the steam wand's flow, the share of the burst energy that throws the panels, how the steam looks. Gertie supplying the milk is the one made-up joke: Supercow. Shots run in real time; the boiler's clock runs 20 times fast while it's being sabotaged, and the page says so.

Not checked: real taste, crema, temperature profiling, a dual-boiler machine. A toy, not a design tool.

## How it's built

The machine is modelled in Blender by the Python scripts in `blender/` (run in order by `run.py`), baked with ambient occlusion, exported as a Draco-compressed glTF and lit in three.js by the studio it was rendered in (`assets/studio.hdr`). three.js r169 is in `vendor/` (MIT). The physics are plain scripts in `src/`, tested with `node --test test/`. Page conventions from [**Anatomy**](https://github.com/wheresryan22/anatomy) by Ryan (wheresryan22, MIT). To rebuild the page, copy `src/` into an Anatomy checkout with this repo's `mk2/` as `examples/espresso-shot/` and run `node build.mjs` (`--light` for the light theme).

## Sources

- [IAPWS-IF97, the industrial formulation for water and steam](http://www.iapws.org/relguide/IF97-Rev.html)
- [Cameron et al. 2020, Systematically improving espresso: insights from mathematical modeling and experiment, Matter](https://www.osti.gov/pages/servlets/purl/1973594)
- [Waszkiewicz et al. 2025, Under pressure: poroelastic regulation of flow in espresso brewing](https://arxiv.org/abs/2512.21528)
- [Lee, Smith and Arshad 2023, Uneven extraction in coffee brewing](https://arxiv.org/abs/2206.12373)
- [Mo et al. 2023, Modelling swelling effects in real espresso extraction](https://arxiv.org/abs/2305.03911)
- [kaffeemacher, the E61 brew group](https://kaffeemacher.ch/en/blogs/kaffeewissen/faema-e61-bruehgruppe)
