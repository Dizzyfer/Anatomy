# Coal mine

An underground coal section 200 m down that runs on its own. Coal is cut, blasted, carried out on the belt and wound up the shaft, and a counter keeps the tonnes. Every safety control is a switch. Turn enough of them off and the methane builds until something lights it. Then the pressure wave and the flame are worked out along every roadway and shaft: the coal dust carries the flame, or the stone dust stops it, and what breaks follows the pressure. No real mine, seam or explosion is modelled or named, and nobody is drawn. Explosions like this have killed many thousands of people working underground in coal mines.

**[▶ Play with it](https://dizzyfer.github.io/Anatomy/coal-mine/)** · [light version](https://dizzyfer.github.io/Anatomy/coal-mine/light.html)

![A cutaway of two underground coal roadways joined by cut-throughs, flame running along both of them and a dark cloud of lifted dust ahead of it](docs/thumb.jpg)

## What you can do

- **Watch the shift.** Two roadways 400 m long run through the seam, joined by cut-throughs, with the rock over them cut away so you can see in. A continuous miner cuts and bolts at one face, and a shuttle car trams the coal to the feeder. A drill rig drills and fires the other face. The belt carries the coal back to the winding shaft, where a skip winds it to the surface. The main fan on the second shaft pulls the air through it all. **Time** (or T) runs it at x1, x10 or x100. **Reset** (or R) gives you a fresh mine and a new shift, with the switches as you left them.
- **Look at** the whole section, the faces, pit bottom or the surface. Drag to turn it, pinch or ctrl-scroll to zoom, double click to go back to the whole section.
- **Switch the safety controls off.** The switches are the main fan (full, half or off), the curtain to the faces, the methane monitor (working, sensor covered or bypassed), gas drainage, stone dust (two sliders, outbye and inbye of 200 m, with 80% marked) and the explosive (permitted or quarry). Methane comes off the faces and the coal as it is cut, and the air carries it out. It shows as a tint wherever it passes 0.5%: pale blue while too lean to burn, amber in the band that burns, violet when too rich.
- **Make trouble.** You can hit a gas pocket, cut into sandstone, or run the miner with a damaged flameproof enclosure. Any of them lights the gas if the gas is in range when it gets there. The **Light it** button (L) lights whatever is where you are looking, or the miner face.
- **Watch it go.** When it lights, it runs in slow motion with the camera following the flame front, then pulls back to the whole section. The readout gives the peak overpressure so far, the flame speed and the time since it lit. Slow motion runs at 1/2 while the flame creeps, then 1/20 until nothing has burnt for 1.5 s of explosion time, for at most 8 s. A full coal dust explosion therefore takes about 2.3 minutes of real time in slow motion. The **Slow motion** button (O) switches it off. A drag or a zoom gives you the camera back.
- **Gertie** rides the belt out and waits at the bottom of the winding shaft. The solver decides what happens to her. The **Cow launch tube** (C) gives her the wind to fly.

## The explosion

It is computed, not drawn. A 1D gas-dynamics solver runs along every roadway, cut-through and shaft (`src/blast.js`, 2 m cells). It carries the pressure wave. The flame burns the methane and the coal dust the wind lifts off the roadway, and stone-dusted roadway stops it. What you see comes from that solver, cell by cell, every frame:

- flame where it burns;
- burnt gas glowing as it cools;
- the lifted dust as a dark cloud, pale where it is mostly stone dust;
- a faint ring wherever the pressure jumps, so you can watch the pressure front run ahead of the flame;
- a column out of each collar as tall as the wind coming out of it.

Real, with sources:
- Methane burns between 4.4% and 17% in air (IEC 60079-20-1 data, NSW TestSafe). It burns at a laminar 0.37 m/s, gives 50.0 MJ/kg and lights by itself at 600 °C (IEC 60079-20-1).
- NSW treats 1.25% methane in the general body of air as a hazardous zone. Our monitor trips there and lets the miner go again below 1.0% (that reset is our setting).
- Coal dust with 80% or more incombustible does not carry a flame (NIOSH). Rock dusting is specified for the dust lying on the roadway. So here each 50 m stretch's own stone dust decides whether dust burns in it, whatever the wind has blown in.
- A methane ignition zone alone carries flame about 65 m at about 100 kPa (NIOSH).
- Coal in the seam is about 1.35 t/m³ (USGS uses 1.32 for bituminous coal), so a 1 m cut is about 23 t. Continuous miners cut and load at up to about 40 t/min (Mining Monthly).
- Roadways are 5.2 m wide and 3.3 m high. That is in the range of Australian development roadways, about 4.8 to 5.4 m wide and about 3 m high (Mining Monthly).
- A permitted explosive does not light gas, which is what it is tested for.

What our solver gives on the page, where the stoppings give way at 52 kPa (the set-ups of `coal-mine/test/burn.test.mjs`, run for 8 s at 2 ms steps with the damage model attached, as the page has it):

| Run | Result |
|---|---|
| 20 m of 9.5% methane at the face, no dust | Flame 58 m; 69 kPa 30 m out (NIOSH: about 65 m and 100 kPa). All three stoppings stand, with 40 to 45 kPa across them. 42 kPa at the fan collar under the shut door, and 22 to 23 kPa at both shaft bottoms. |
| Same, coal dust at 50% incombustible everywhere | Flame through the whole mine and up both shafts; 220 kPa at most. All three stoppings go, the first 1.5 s after it lights. The winding shaft bottom sees 150 kPa and the fan shaft bottom 123 kPa. The fan collar sees 77 kPa and the winding collar 53 kPa. |
| Dust at 80% everywhere | Flame stops where the methane does (58 m). The stoppings stand. |
| 50% inbye of x = 200 m, 80% outbye | Flame stops at the 200 m line. The stoppings still go, and pressure blows out of both shafts: 77 kPa at the fan collar, 14 kPa at the winding collar. |

`burn.test.mjs` itself runs the solver without the damage model, so there the stoppings hold shut whatever the pressure. With the stoppings held shut, the dust run gives 233 kPa at most, 127 kPa at the winding shaft bottom, 138 kPa at the fan shaft bottom, 85 kPa at the fan collar and 29 kPa at the winding collar, and the mixed run 85 kPa and 15 kPa at the collars. The methane-only and 80% runs are the same either way, as nothing breaks.

Made up, and tuned only to land the NIOSH results above (in `src/blast.js`):

| What | Value |
|---|---|
| turbulent flame speed | 0.37 m/s + 0.2 × the local wind, at most 100 × 0.37 m/s |
| coal dust laminar flame speed | 0.2 m/s |
| dust lifts | once 0.5 ρ u² passes 500 Pa, the layer lifting as 20 m of air passes over it |
| coal dust burns above | 50 g/m³ of coal in the unburnt air |
| heat counted | 70% of the heat of combustion, so stoichiometric methane burns to its real 2,230 K (a gamma 1.4 gas would otherwise reach about 3,000 K) |
| heat loss to the walls | 100 W/m² K |

Made up, not tuned:

| What | Value |
|---|---|
| dust on the roadway | 0.3 kg/m² on the whole perimeter; none in the lined shafts |
| coal's combustible part | 32 MJ/kg, 2.4 kg of oxygen per kg |
| flame thickness | two 2 m cells; a cell lights its neighbour once half burnt |
| the shift | the miner cutting at 20 t/min and bolting 6 minutes a metre, 12 t shuttle and skip loads, a 3 m/s belt, 10 m/s winding, the blast face's 30-minute cycle and 1.5 m pull |
| the air | the fan's curve, the roadways' friction, the stoppings' leaks, the curtain sending 30% of the cut-through's air to each face |
| the gas | 0.02 m³/s off each face all the time, 0.9 m³ for every tonne cut, drainage taking 70% of that, 20 m³ off the blast face after each shot, a little off every metre of rib, a 200 m³ pocket at 4 m³/s, the monitor's 60 s hold after a trip. Set so the monitor holds with everything switched on and trips again and again with the drainage off; not from any real seam |
| explosion doors open | 5 kPa at the fan collar |
| the explosion is over | once nowhere is more than 1 kPa from atmospheric or has wind over 2 m/s, for 2 s; then the field is set back to still air |
| a quarry shot | throws up the roadway dust within 6 m of it |
| the monitor's response time | 0.25 s: gas that jumps into range faster than that still reaches the damaged enclosure before the power is cut |
| slow motion | 1/2 while the flame front is under 5 m/s, then 1/20; off once nothing has burnt for 1.5 s, or 8 s after it lit |

Not modelled: methane's lower density, the dust's own mass and heat capacity (so 80% is a hard line), gravity in the gas, the fan and the ventilation flow during the explosion, burning inside the junctions, detonation.

## What breaks

Damage (`src/damage.js`) reads the pressure and wind the solver worked out at each item. Every broken thing comes apart into rigid pieces that the gas then carries. The pieces feel drag from the local wind and density, the pressure gradient and gravity. They collide with the floor, walls, roof, shafts and the surface (restitution 0.25, friction 0.6). Nothing squashes.

Real: NIOSH's Lake Lynn tests destroyed a dry-stacked, coated solid concrete block stopping at a total explosion pressure of about 52 kPa, 7.6 psi (Weiss et al. 2008, *Explosion Effects on Mine Ventilation Stoppings*, NIOSH RI 9676, https://stacks.cdc.gov/view/cdc/9710). That is the total pressure of a pulse lasting some time. Here it is applied as the instantaneous peak difference across the stopping, at every solver substep. So a stopping fails the moment 52 kPa stands across it, and the gas goes through from then on.

The 20 m methane blast with the stone dust at 85% leaves all three stoppings standing, with 40 to 45 kPa across them. A dust explosion at 50% blows out every one.

Made up:

| What | Value |
|---|---|
| brattice tears | 0.5 ρ u² over 1 kPa |
| belt and its structure thrown | 0.5 ρ u² over 10 kPa, in 12 m sections |
| rollers lift out | once the belt over them has gone and 0.5 ρ u² passes 3 kPa |
| machines | Slide when the push on them beats friction 0.6 × their weight: the pressure difference across them times their frontal area, plus drag (Cd 1.0 at the speed through the gap round them). Worked out every solver substep. 60 t miner, 25 t shuttle car, 20 t drill rig. They count as "shoved" once they have slid 50 mm. In the dead-end headings they move only millimetres (about 4 mm at most in the dust run), so they never count as shoved. |
| explosion door lid | 6 mm plate on a frame, 55 kg/m², 4.7 t (its weight equals 1.6 kPa under it). It is held down until the doors open at 5 kPa, then lifted by the collar's static plus dynamic pressure. The solver and the lid are one door: the gas leaves the fan collar through sin(angle) of its area, at least 5%, and all of it past upright. So a shut lid holds the pressure up until it lifts. |
| fan blown off its plinth | 7 kPa at the fan shaft collar, above the 5 kPa that opens the doors. **Tuned:** chosen after seeing runs made with an earlier door that opened at once. With the door now holding the pressure until it lifts, the collar sees 42 kPa in the gas-only blast and 77 kPa with dust, so the fan goes in every run that opens the doors. Its three pieces are kicked off by the collar pressure on the fan's 21 m² for 0.1 s. |
| stopping blocks | kicked off by the pressure across the stopping as it gives way, for 5 ms |
| the air the pieces feel | out of a collar, a jet spreading 1 m for every 15 m it rises and slowing as it spreads; at a pit bottom, a blend of the roadway's wind and the shaft's, half the shaft's at the floor and all of it at the roof; in the winding shaft's sump, 30% of the shaft's bottom cell |
| skip disturbed | 0.5 ρ u² over 1 kPa; 10 t, Cd 1.0 × 3.6 m² |
| pieces | concrete 2000 kg/m³ in 0.3 m leaves; belt 20 kg/m; frame 35 kg/m; idler set 45 kg; brattice 0.5 kg/m²; at most 600 pieces (the whole mine is 557) |

Drawn, not worked out: broken blockwork is drawn darker than the standing wall so the pieces read against the stone-dusted floor.

## Gertie

Gertie, the block cow, rides the belt out during the shift and waits beside the bottom of the winding shaft. When it lights, a copy of the explosion solver is taken and runs on ahead (`src/gertie-fate.js`), a few milliseconds of it each frame: first to the moment its own pressure front reaches pit bottom, then on from there with her in it. With slow motion on it has her answer long before the explosion on screen gets to pit bottom, and she acts on it when the front arrives. If it has not answered in time, the explosion on screen is held behind the copy at every time speed. The hold is her run to the door at her fastest plus 0.1 s, 0.48 s in all, and never past the moment the copy's wind first lifts her. So her fate is always known before the live solver gets there, and she never stands in the flame waiting for it.

Light it again while the copy is still working and a fresh copy is taken from the explosion as it is then. Light it again after her fate is known, and the copy never saw that flame: if it comes within 60 m of pit bottom while she is standing there, she runs for the refuge chamber.

Her fate is whatever the copy finds:
- **Refuge:** the flame reaches her first, so she runs into the refuge chamber.
- **Fly:** a wind up the winding shaft carries her out of the collar unburnt.
- **Knocked:** anything else knocks her about at the bottom. Being lifted part way up the shaft and dropped back counts as knocked.

She then moves by the live solver's own wind: drag and gravity in the shaft's cells. Out of the collar she flies in the collar's jet and a surface breeze, under the parachute from Fig 37. It is a 2.4 m canopy with her face on it, far too small for a cow. Whatever happens, she loses the hat.

What the solver says:
These are the page's own runs: the curtain down for 25 minutes of the shift, then lit at the miner face.
- **Full dust run** (stone dust 50% everywhere): the flame reaches her spot 1.4 s after the pressure front, so she goes to the refuge chamber.
- **80% or more stone dust outbye** (50% inbye): the flame stops at the 200 m line and never reaches her. It is the first 50 m from the shafts that decides, as the shafts carry no dust of their own. The wind at the shaft bottom peaks at about 105 m/s of compressed air and stays over 70 m/s for about a second. The hot, thin burnt gas gets there about 3 s after the front. It lifts her about 2.5 m and drops her: knocked.
- **Every run we tried with the gas this mine makes:** she never reaches the collar.
- **Only by hand:** a pocket of air at 10 times atmospheric pressure over the whole section gets her out, at 106 m/s. Nothing is tuned to change that.

The **cow launch tube** (button, or C) fires that hand-set charge: air at 1,000 kPa over the whole section, far beyond anything the gas in this mine can make. It is there so Gertie can fly. Her fate still comes from the same look-ahead, with the same mass, drag and rules. On a freshly loaded mine it gives "fly", out of the collar at about 106 m/s and down at about 46 m/s.

Real: a mature Holstein is about 680 kg (Oklahoma State University, Breeds of Livestock).

Made up:

| What | Value |
|---|---|
| her drag | Cd × A 1.6 m² (a blocky cow tumbling, about 1.5 m² at Cd about 1.05); she hovers in about 83 m/s of air at 1.2 kg/m³ |
| the canopy | 2.4 m across, Cd 0.8 on its area, opens over 0.6 s at the top of her climb; she still comes down at about 46 m/s |
| she counts as at the flame | when the shaft cell she is in burns, or, at the bottom, the intake cells within 8 m of the shaft |
| the front has arrived | 2 kPa at the shaft's bottom cell |
| the look-ahead stops | When she is out or caught. Or 2 s after she has come to rest, with the wind under half what lifts her and the flame no longer coming (nothing burning, or no further for 2 s). At most 30 s ahead. |
| knocked over | the wind along the roadway pushing her (0.5 ρ u² × 1.6 m²) past a third of her weight, or being dropped back down the shaft |
| getting up | once she could stand in the wind for 2 s and the air at her and at the shaft bottom is under 400 K |
| hat | taken by 20 m/s of wind at her |
| surface breeze | 6.7 m/s |
| walking out | once nothing has burnt within 60 m of pit bottom for 2 s and the air there is under 400 K, and not before the time the look-ahead had the flame reaching her |
| her run to the refuge chamber | 22.7 m: along the walkway, over the belt, along the cuddy and in at the door. **Tuned:** she is a supercow, so her pace is whatever gets her in by 80% of the time the flame takes to reach her. That is at least a trot (4.5 m/s) and at most 60 m/s, only so she cannot cross the pit bottom in a frame. In the full dust run she runs at about 20 m/s and is in 0.36 s before the flame. |
| a new flame after her fate | one lit again within 60 m of pit bottom sends her to the refuge chamber at 60 m/s |
| the look-ahead's share of a frame | 6 ms asked for until the copy's front reaches pit bottom, then 12 ms (and 12 ms while it holds the explosion back), and 25 ms while the explosion on screen is stopped for it. One solver step can run over: the worst slices measured were 25 to 27 ms, and 40 ms with the processor slowed four times, in Chrome with software rendering on a 2-core cloud machine. The copy waits at most 60 s for its front to reach pit bottom. |
| the explosion held for her | Timed on frames at 60 a second from the moment it lights, on that machine. With slow motion on, 2 to 5 frames are held at the start while the copy gets her run's worth ahead, and none after; her fate is known before the front reaches pit bottom. With slow motion off at x1, about 4 frames. With the processor slowed four times, a rough stand-in for a phone, about 9 frames (0.3 s) at the start with slow motion on. With it off, the full dust run holds about 30 frames (about 1 s), and the outbye stone dust run about 165 frames (about 4.5 s), because the copy has to run 9 s ahead before it can call her knocked. |

Drawn, not worked out: her tumble and her slide from her spot into the shaft's free side as she rises, getting up, the canopy settling over her. While the look-ahead is still running she stands where she is.

## Not checked against anything real

- Every "made up" value above.
- That a stopping's strength under a short peak equals its strength under NIOSH's longer pulses.
- How far stopping blocks, belt and rollers are thrown in a real explosion, and the drag of tumbling pieces.
- How far real machines are shoved.
- How real explosion doors open and close.
- The fan's strength, and the skip's response to the shaft wind.
- Whether a real cow, or anything that size, is lifted by a shaft's blast wind as a single drag coefficient says.
- The copy that decides her fate is taken when it lights and stepped 5 ms at a time, while the explosion on screen is stepped by the frame, so the two differ a little. The fate has agreed in every run we tried, but how high a marginal wind lifts her can differ: 2.5 m in the copy and 2.5 to 4 m on screen in the outbye stone dust run.
- The 1D solver's wind at the shaft bottom.
- The solver gives a slightly different explosion when it is stepped at 100 ms instead of 2 ms. The machines' few millimetres of slide follow that, though the push on them agrees within 10%.
- How it runs on a real phone. It has only been timed in Chrome's software renderer (see below).

## How it's built

Mark II: drawn in real 3D with a small WebGL2 renderer (`mk2/engine.mjs` in this repo: soft shadows, ambient occlusion, ink outlines, bloom). It is built on the camera and page conventions of [**Anatomy**](https://github.com/wheresryan22/anatomy) by Ryan (wheresryan22), MIT licence.

The physics is in small plain files in `src/` (`net.js` the roadways, `vent.js` the air and gas, `ops.js` the shift, `blast.js` the explosion, `damage.js` what breaks, `gertie-fate.js` Gertie). The page pastes them in as they are, and the tests in `test/` load the same files in Node.

To rebuild:
1. Copy this repo's `mk2/` folder into an Anatomy checkout.
2. Drop everything in `src/` into `examples/coal-mine/`.
3. Run `node build.mjs` (`--light` for the light theme).

`node coal-mine/test/build-pages.mjs` does all of that for you, and `node --test coal-mine/test/*.test.mjs` runs the tests.

For filming, the page keeps `window.__fig`. `__fig.set({ look, az, el, zoom, at })` aims the camera. `__fig.S` is the page state. `__fig.marks()` lists the explosion's events, each with its explosion time and the real time since it lit:
- lit;
- first stopping down;
- doors open;
- fan blown off;
- flame at pit bottom and at each shaft;
- the pressure front at pit bottom;
- Gertie's fate decided (when she acts on it, as the front reaches pit bottom), then in the refuge chamber, knocked over, out of the collar, canopy opens or landed, or ran from a new flame;
- flame out.

Frame time: timed at phone width (390 × 844 at 2x) with a full dust explosion running at x1, in Chrome's software renderer on a 2-core cloud machine. The page's own work each frame took 18 ms (median) and 57 ms (worst 1%). Most of the frame time there was the software renderer drawing the pixels, which a phone's GPU does instead. A phone's CPU is slower than this one, so expect the explosion to run at a lower frame rate than the quiet shift.
