# Coal mine

An underground coal section 200 m down: two roadways 400 m long through the seam, joined by cut-throughs, with a continuous miner and shuttle car at one face, a drill rig at the blast face in the other, a belt carrying the coal back to the winding shaft and a skip winding it to the surface, and the main fan on the second shaft pulling the air through it all. The rock over the roadways is cut away so you can see in. The shift runs on its own: the miner cuts and bolts, the shuttle car trams the coal to the feeder, the belt carries it to the skip, the blast face drills and fires, and a counter keeps the tonnes wound out of the shaft. The time button (or T) runs it at x1, x10 or x100. Methane comes off the faces and the coal as it is cut, the air carries it out, and it shows as a tint in the roadways wherever it passes 0.5%. Every safety control is a switch: the fan, the curtain to the faces, the methane monitor (cover its sensor or bypass it), gas drainage, stone dust, the explosive, and hazards to trigger. The gas numbers are ours, not from any real seam. When something lights the gas (picks striking sandstone, a damaged flameproof enclosure, quarry explosive at the blast face, or the Light it button, L), the explosion is computed, not drawn: a 1D gas-dynamics solver along every roadway and shaft carries the pressure wave, the flame burns the methane and the coal dust the wind lifts, and stone-dusted roadway stops it. What you see is drawn from that solver, cell by cell, every frame: flame where it burns, burnt gas glowing as it cools, the lifted dust as a dark cloud (pale where it is mostly stone dust), a ring wherever the pressure jumps, so you can watch the pressure front run ahead of the flame, and a column out of each collar as tall as the wind coming out of it. When it lights, it runs in slow motion (1/2 while the flame creeps, then 1/20 until nothing has burnt for 1.5 s, at most 8 s; O switches that off) with the camera following the flame front, then pulls back to the whole section; a drag or a zoom gives you the camera back. The readout gives the peak overpressure so far, the flame speed and the time since it lit.

## The explosion's numbers

Real: methane burns between 4.4% and 17% in air (IEC 60079-20-1) at a laminar 0.37 m/s, gives 50.0 MJ/kg, and lights by itself at 600 °C (IEC 60079-20-1); coal dust with 80% or more incombustible does not carry a flame (NIOSH). Rock dusting is specified for the dust lying on the roadway, so here each 50 m stretch's own stone dust decides whether dust burns in it, whatever the wind has blown in. Calibrated against NIOSH: a methane zone alone carries flame about 65 m at about 100 kPa. Ours, 20 m of 9.5% methane at the face, carries it 58 m at 69 kPa 30 m out. With dust at 50% incombustible everywhere, the flame runs the whole mine and up both shafts. At 80% it stops where the methane does. With 50% inbye and 80% outbye of x = 200 m, it stops at the 200 m line and the pressure still blows out of both shafts.

Ours, made up and set only to land those results (in `src/blast.js`):

| What | Value |
|---|---|
| turbulent flame speed | 0.37 m/s + 0.2 × the local wind, at most 100 × 0.37 m/s |
| coal dust laminar flame speed | 0.2 m/s |
| dust on the roadway (the page's) | 0.3 kg/m² on the whole perimeter; none in the lined shafts |
| dust lifts | once 0.5 ρ u² passes 500 Pa, the layer lifting as 20 m of air passes over it |
| coal dust burns above | 50 g/m³ of coal in the unburnt air |
| coal's combustible part | 32 MJ/kg, 2.4 kg of oxygen per kg |
| heat counted | 70% of the heat of combustion, so stoichiometric methane burns to its real 2,230 K (a gamma 1.4 gas would otherwise reach about 3,000 K) |
| heat loss to the walls | 100 W/m² K |
| flame thickness | two 2 m cells; a cell lights its neighbour once half burnt |

Not modelled: methane's lower density, the dust's own mass and heat capacity, gravity, the fan and the ventilation flow during the explosion, burning inside the junctions, detonation.

## What breaks

Damage (`src/damage.js`) reads the pressure and wind the solver worked out at each item, and every broken thing comes apart into rigid pieces that the gas then carries: drag from the local wind and density, the pressure gradient, gravity, and collisions with the floor, walls, roof, shafts and the surface (restitution 0.25, friction 0.6). Nothing squashes. Real: a dry-stacked, coated solid concrete block stopping was destroyed at a total explosion pressure of about 52 kPa (7.6 psi) in NIOSH's Lake Lynn tests (Weiss et al. 2008, *Explosion Effects on Mine Ventilation Stoppings*, NIOSH RI 9676, https://stacks.cdc.gov/view/cdc/9710). That is the total pressure of a pulse lasting some time; here it is applied as the instantaneous peak difference across the stopping (the solver's, every substep), so a stopping fails in the moment 52 kPa stands across it, and the gas goes through from then on. A 20 m methane blast with the stone dust at 85% leaves all three stoppings standing (about 40 to 45 kPa across them); a dust explosion at 50% blows out every one.

Ours, made up:

| What | Value |
|---|---|
| brattice tears | 0.5 ρ u² over 1 kPa |
| belt and its structure thrown | 0.5 ρ u² over 10 kPa, in 12 m sections |
| rollers lift out | once the belt over them has gone and 0.5 ρ u² passes 3 kPa |
| machines | slide when the pressure difference across them times their frontal area, plus drag (Cd 1.0 at the speed through the gap round them), beats friction 0.6 × their weight, worked out every solver substep; 60 t miner, 25 t shuttle car, 20 t drill rig. "Shoved" once they have slid 50 mm. In the dead-end headings they move only millimetres, so they never count as shoved |
| explosion door lid | 6 mm plate on a frame, 55 kg/m², 4.7 t (its weight equals 1.6 kPa under it); held down until the doors open at 5 kPa, then lifted by the collar's static plus dynamic pressure, as far as the tilted lid still covers the shaft. The solver and the lid are one door: the gas leaves the fan collar through sin(angle) of its area (at least 5%, all of it past upright), so a shut lid holds the pressure up until it lifts |
| fan blown off its plinth | 7 kPa at the fan shaft collar. Chosen after seeing runs made with an instant door: the gas-only blast brought 5.4 kPa to the fan collar and the page's full dust run 9.8 kPa, and our first guess of 10 kPa missed the page run; 7 kPa is above the 5 kPa that opens the doors. With the door now holding the pressure until it lifts, the collar sees 19 to 77 kPa and the fan goes in every run that opens the doors |
| skip disturbed | 0.5 ρ u² over 1 kPa; 10 t, Cd 1.0 × 3.6 m² |
| pieces | concrete 2000 kg/m³ in 0.3 m chunks; belt 20 kg/m; frame 35 kg/m; idler set 45 kg; brattice 0.5 kg/m²; at most 600 pieces (the whole mine is 557) |

Not checked against anything real: every "ours" value above; that a stopping's strength under a short peak equals its strength under NIOSH's longer pulses; how far stopping blocks, belt and rollers are thrown in a real explosion; the drag of tumbling pieces; how far real machines are shoved; how real explosion doors open and close; the fan's strength; the skip's response to the shaft wind. The solver itself gives a slightly different explosion when it is stepped at 100 ms instead of 2 ms, and the machines' few millimetres of slide follow that (the push on them agrees within 10%).

## Gertie

Gertie, the block cow, rides the belt out during the shift and waits beside the bottom of the winding shaft. When the pressure front reaches pit bottom, a copy of the explosion solver runs on ahead with her in it (`src/gertie-fate.js`), a few milliseconds of it each frame. Until it answers, the explosion on screen is held behind the copy at every time speed (by her run to the door at her fastest plus 0.1 s, 0.48 s, and never past the moment the copy's wind first lifts her), so her fate is always known before the live solver gets there and she never stands in the flame waiting for it. Her fate is whatever the copy finds: the flame reaching her first sends her into the refuge chamber; a wind up the winding shaft that carries her out of the collar unburnt sends her flying; anything else knocks her about at the bottom (lifted part way up the shaft and dropped back counts as knocked). She then moves by the live solver's own wind: drag and gravity in the shaft's cells. Out of the collar she flies in the collar's jet and a surface breeze, under the parachute from Fig 37, a 2.4 m canopy with her face on it, far too small for a cow. Whatever happens, she loses the hat.

What the solver says: a full dust run (stone dust 50% everywhere) brings the flame to pit bottom 1.2 s after the pressure, so she goes to the refuge chamber. With 80% or more stone dust outbye (the first 50 m from the shafts decides, as the shafts carry no dust of their own), the flame never reaches her and the wind at the shaft bottom, about 90 m/s of compressed air for 2 s and then hot, thin burnt gas, lifts her at most a few tens of metres before dropping her: knocked. In every run we tried with the gas this mine makes, she never reaches the collar. Only a pocket of air at 10 times atmospheric pressure over the whole section, set by hand, gets her out (at 106 m/s). Nothing is tuned to change that.

The cow launch tube (button, or C) fires that hand-set charge: air at 1,000 kPa over the whole section, far beyond anything the gas in this mine can make. It is there so Gertie can fly. Her fate still comes from the same look-ahead, with the same mass, drag and rules; on a freshly loaded mine it gives "fly" (out of the collar at about 106 m/s). The wreck and reset work as for any other blast.

Real: a mature Holstein is about 680 kg (Oklahoma State University, Breeds of Livestock).

Ours, made up:

| What | Value |
|---|---|
| her drag | Cd × A 1.6 m² (a blocky cow tumbling, about 1.5 m² at Cd about 1.05); she hovers in about 83 m/s of air at 1.2 kg/m³ |
| the canopy | 2.4 m across, Cd 0.8 on its area, opens over 0.6 s at the top of her climb; she still comes down at about 46 m/s |
| she counts as at the flame | when the shaft cell she is in burns, or, at the bottom, the intake cells within 8 m of the shaft |
| the front has arrived | 2 kPa at the shaft's bottom cell |
| the look-ahead stops | when she is out or caught, or 2 s after she has come to rest with the wind under half what lifts her and the flame no longer coming (nothing burning, or no further for 2 s); at most 30 s ahead |
| knocked over | the wind along the roadway pushing her (0.5 ρ u² × 1.6 m²) past a third of her weight, or being dropped back down the shaft; up again once she could stand in it for 2 s and the air at her is under 400 K |
| hat | taken by 20 m/s of wind at her |
| the look-ahead's share of a frame | 6 ms asked for (12 ms while it is holding the explosion back); one solver step can run over, and the worst slice measured was 30 ms (Chrome, software rendering, a desktop CPU) |
| surface breeze | 6.7 m/s |
| walking out | once nothing has burnt within 60 m of pit bottom for 2 s and the air there is under 400 K |
| her run to the refuge chamber | 22.7 m: along the walkway, over the belt, along the cuddy and in at the door. Made up: she is a supercow, so her pace is whatever gets her in by 80% of the time the flame takes to reach her, at least a trot (4.5 m/s) and at most 60 m/s (only so she cannot cross the pit bottom in a frame) |

Her run: in the full dust run the flame reaches her 1.24 s after the pressure front. With slow motion on, the answer comes almost at once and she runs at about 23 m/s; with it off, the hold keeps her answer at least 0.48 s ahead of the flame, so she never needs more than 60 m/s.

Drawn, not worked out: her tumble and her slide from her spot into the shaft's free side as she rises, getting up, the canopy settling over her. While the look-ahead is still running she stands where she is.

Not checked against anything real: every value above; whether a real cow (or anything that size) is lifted by a shaft's blast wind as a single drag coefficient says; the 1D solver's wind at the shaft bottom.

**[▶ Play with it](https://dizzyfer.github.io/Anatomy/coal-mine/)** · [light version](https://dizzyfer.github.io/Anatomy/coal-mine/light.html)

## How it's built

Mark II: drawn in real 3D with a small WebGL2 renderer (`mk2/engine.mjs` in this repo: soft shadows, ambient occlusion, ink outlines, bloom), on top of the camera and page conventions of [**Anatomy**](https://github.com/wheresryan22/anatomy) by Ryan (wheresryan22), MIT licence. Drag to rotate, pinch or ctrl-scroll to zoom, double click to reset the view. To rebuild, copy this repo's `mk2/` folder into an Anatomy checkout, drop everything in `src/` into `examples/coal-mine/` and run `node build.mjs` (`--light` for the light theme); `node coal-mine/test/build-pages.mjs` does all of that for you.
