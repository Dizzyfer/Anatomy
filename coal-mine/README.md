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

**[▶ Play with it](https://dizzyfer.github.io/Anatomy/coal-mine/)** · [light version](https://dizzyfer.github.io/Anatomy/coal-mine/light.html)

## How it's built

Mark II: drawn in real 3D with a small WebGL2 renderer (`mk2/engine.mjs` in this repo: soft shadows, ambient occlusion, ink outlines, bloom), on top of the camera and page conventions of [**Anatomy**](https://github.com/wheresryan22/anatomy) by Ryan (wheresryan22), MIT licence. Drag to rotate, pinch or ctrl-scroll to zoom, double click to reset the view. To rebuild, copy this repo's `mk2/` folder into an Anatomy checkout, drop everything in `src/` into `examples/coal-mine/` and run `node build.mjs` (`--light` for the light theme); `node coal-mine/test/build-pages.mjs` does all of that for you.
