# Grain dust explosion

There is nearly always enough dust inside a bucket elevator to explode. One explosion in there is a bad day. The one that flattens the plant is the second, and its fuel is whatever is lying on the floors. Set how much that is, then let a bearing run hot.

**[▶ Play with it](https://dizzyfer.github.io/Anatomy/silo/)** · [light version](https://dizzyfer.github.io/Anatomy/silo/light.html) · [all figures](https://dizzyfer.github.io/Anatomy/)

![A grain terminal cut open with fire running up the headhouse and along the gallery, cladding in the air and Gertie leaving the roof](docs/thumb.jpg)

## What it shows

1. **The first one is small.** A dry bearing at the top of the elevator lights the dust inside it. The casing splits.
2. **The wind gets there before the flame.** The burst pushes air through the pit, the headhouse and the gallery, and the air picks up the dust.
3. **The flame arrives in rooms that are ready for it.** The panel shows it: grams of dust in each cubic metre of air, part by part, against the least that will burn.
4. **A thin layer is a lot of dust.** 0.8 mm over the gallery's floor and ledges is about 170 g for every cubic metre of air in it. 60 is enough.

## What you can change

- **Light it:** 2 mm of dust, floors swept, a sensor on the bearing, vents and valves, only one floor swept, 0.8 mm, or somebody welding on a silo while it fills.
- **Dust:** how thick, what kind (limestone is there for a reason), how much hangs in the silos, and which parts have been swept.
- **Guards:** a temperature sensor, explosion vents on the elevator, fast isolation valves, and where it lights.
- **Run:** speed, slow motion, replay, the tour, sound.

Keys: Space lets it run hot, R resets, comma and full stop change the speed.

## What comes out of it

These are results, not settings:

| Run (corn dust) | What happens |
|---|---|
| 0.2 mm on the floors | the elevator, and nothing else |
| 0.4 and 0.6 mm | the elevator, a flash in the pit, no walls lost |
| 0.8 mm | 8 of the 10 parts that can lose their walls lose them |
| 2 mm | all 10, in about a second and a half |
| 5 mm, with vents or with valves | the elevator, and nothing else |
| 2 mm, headhouse swept, the rest not | goes down through the pit and tunnel and up through the silos: 8 of 10 |
| 2 mm, pit and tunnel swept, the rest not | the elevator, and nothing else |
| 2 mm of flour | slower, 4 of 10 |
| Sensor on the bearing | stops the belt at 80 °C, about ten minutes before the dust would have lit |

## The numbers

**Real.** Gas goes through every opening as compressible orifice flow and carries its heat, dust and flame along. Fuel only burns if the dust and the air for it are both there. Each dust's burning speed is set from its Kst, and the tests put each one through a model of the standard one cubic metre explosion test, where it has to come back with that Kst (within 12 %) and 7 to 10 bar. The leanest cloud that burns is 60 g/m³ for corn and sugar and 100 for flour.

**Rules of thumb it can be held against.** NFPA 654 treats about 0.8 mm (1/32 in) of dust over more than 5 % of the floor as an explosion hazard, and the US grain handling rule ([29 CFR 1910.272](https://www.law.cornell.edu/cfr/text/29/1910.272)) puts a limit of 3.2 mm (1/8 in) on its priority areas. Here the walls start to go between 0.6 and 0.8 mm. How easily the wind lifts a layer is a guess, though, and moving that guess around a good way moves the answer up to about 1 mm. It says those rules are in the right place. It doesn't prove them.

**Typical values, not checked against a source here.** Kst of 130, 90 and 150 bar m/s for corn, flour and sugar, their layer ignition temperatures, and 550 kg/m³ for settled dust.

**Made up.** The plant. The wind that lifts a layer (12 m/s) and how fast it comes up. How much extra stirring speeds the flame. Each room is one well-mixed box, so there are no shock waves and no detonation. A flame crosses an opening once the room behind it is a quarter burnt. What each wall can take. The bearing's heating curve. Valves that shut in 60 ms. The fire, the smoke and the panels in the air are drawn from the pressures.

Gertie on the gallery roof: Supercow. The one made-up joke. No people are shown.

## How it's built

Drawn in real 3D with a small WebGL2 renderer (`mk2/engine.mjs` in this repo), on the camera and page conventions of [**Anatomy**](https://github.com/wheresryan22/anatomy) by Ryan (wheresryan22, MIT). The page is plain modules in `src/`: `blast.js` the rooms, the dust and the flame, `scene.js` the models, `page.js` the rest, on the shared layout in `mk2/house.mjs` and `mk2/house-live.js`. To rebuild: `ANATOMY_KIT=<an Anatomy checkout> node -e 'import("./mk2/test/kit.mjs").then((m) => m.buildPages("silo"))'`. Tests: `node --test silo/test/*.test.mjs`.
