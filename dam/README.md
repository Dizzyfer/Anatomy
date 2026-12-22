# Hydro dam

A gravity dam isn't bolted to anything. The lake pushes, the dam is heavy, and friction does the rest. Block its drains, jam its gates, shake it or stand it on clay, and when the grip runs out, follow the water down the valley to the town.

**[▶ Play with it](https://dizzyfer.github.io/Anatomy/dam/)** · [light version](https://dizzyfer.github.io/Anatomy/dam/light.html) · [all figures](https://dizzyfer.github.io/Anatomy/)

![The flood from a broken dam running into the town, with Gertie riding it on a front door](docs/thumb.jpg)

## What it shows

1. **Grip against push.** The lake pushes with half ρgH² on every metre of dam. The dam's weight, times the friction under it, pushes back. The big number on the left is one divided by the other. Below 1, it slides.
2. **The water underneath is the one to worry about.** It seeps under the dam and lifts it, and a dam that weighs less grips less. Drains near the front let that water out. Block them and the lift doubles.
3. **Heels crack.** Push hard enough and the upstream edge lifts. The lake gets into the crack at full pressure and lifts it more.
4. **What comes through the gap is worked out as water.** The lake, the gap, the valley and the town are one sheet of water on an 8 m grid. Nothing tells it when to reach the town.

## What you can change

- **Break it:** forty years of blocked drains, an ordinary flood, the gates jammed, an earthquake, a wider foot, the turbine gates shut too fast or too slow.
- **Dam:** how wide the foot is, a clay seam under the middle and how weak it is, the drains, the size of the quake.
- **Water:** the river, the spillway gates by hand or automatic, jam them, trip the power line and choose how fast the turbines shut.
- **Run:** speed, slow motion, replay, the tour, sound.

Keys: Space starts the clock, R resets, comma and full stop change the speed.

## What comes out of it

These are results, not settings:

| Run | What happens |
|---|---|
| An ordinary day | grip is 1.65 times the push on the weakest block, 1,007 MW |
| 6,000 m³/s coming down the river | the gates open, the lake stops at 98 m |
| The same flood, gates jammed | over the top in about two hours, the heels crack, three blocks go |
| Clay seam (35°), drains blocking up | slides at about year 18; three blocks go; 99,000 m³/s at the worst; the town in 19 s; 74 of 78 buildings |
| The same with a foot 114 m wide | every drain blocked and still standing |
| Sound rock, every drain blocked | still standing, at 1.15 |
| 0.3 g quake on sound rock | moves about 2 cm |
| 0.3 g quake on the seam | shears the drains, and goes once the shaking has stopped |
| Turbine gates shut in 2.5 s | 94 % over pressure, the pipe bursts |
| Turbine gates shut in 13 s | past 180 % speed, the generator comes apart |

## The numbers

**Real.** The stability sums are the standard gravity method, block by block: concrete at 2,400 kg/m³, uplift straight from lake to river with the drains taking off two thirds, full pressure in any crack, no glue assumed between dam and rock. The method and the weight it puts on uplift are in [FERC's engineering guidelines, chapter 3](https://ferc.gov/sites/default/files/2020-06/gravity-dam.pdf). Shaking adds the dam's own inertia and Westergaard's added water push, and the slip is summed while the push beats the grip. The spillway uses weir and gate flow. Power is ρgQH at 92 %. Water hammer is Michaud's rule, never more than Joukowsky's. The flood is the two-dimensional shallow-water equations (HLL, first order, Manning friction 0.04), with the bed treated so that still water stays still. The tests check that, and that a gap passes about what a broad weir would.

**From memory, not checked against a source here.** The depth times speed that knocks a house down (7 m²/s for brick, 4 for timber, moving faster than 2 m/s), and the two thirds for working drains.

**Made up.** The dam, the valley, the town and the clay. Forty years in sixteen seconds. Every block stands on its own, where real ones lean on their neighbours. Friction drops by a fifth once a block slides. How fast falling water tears out rock. What bursts a pipe (90 % over) and what wrecks a generator (180 % speed). The lake is one level. The blocks tumbling, the houses floating and the spray are drawn.

The near side of the valley is cut away so you can see in, and the water treats the cut as a wall.

Gertie is drawn six times life size and rides the water's own speed on somebody's front door. Supercow. The one made-up joke. No people are shown.

## How it's built

Drawn in real 3D with a small WebGL2 renderer (`mk2/engine.mjs` in this repo), on the camera and page conventions of [**Anatomy**](https://github.com/wheresryan22/anatomy) by Ryan (wheresryan22, MIT). The page is plain modules in `src/`: `hold.js` the statics, `valley.js` the water, `site.js` the dam and everything that happens to it, `scene.js` the models, `page.js` the rest, on the shared layout in `mk2/house.mjs` and `mk2/house-live.js`. To rebuild: `ANATOMY_KIT=<an Anatomy checkout> node -e 'import("./mk2/test/kit.mjs").then((m) => m.buildPages("dam"))'`. Tests: `node --test dam/test/*.test.mjs`.
