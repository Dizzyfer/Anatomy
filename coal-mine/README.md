# Coal mine

An underground coal section 200 m down: two roadways 400 m long through the seam, joined by cut-throughs, with a continuous miner and shuttle car at one face, a drill rig at the blast face in the other, a belt carrying the coal back to the winding shaft and a skip winding it to the surface, and the main fan on the second shaft pulling the air through it all. The rock over the roadways is cut away so you can see in. The shift runs on its own: the miner cuts and bolts, the shuttle car trams the coal to the feeder, the belt carries it to the skip, the blast face drills and fires, and a counter keeps the tonnes wound out of the shaft. The time button (or T) runs it at x1, x10 or x100. The gas and the wreck come next.

**[▶ Play with it](https://dizzyfer.github.io/Anatomy/coal-mine/)** · [light version](https://dizzyfer.github.io/Anatomy/coal-mine/light.html)

## How it's built

Mark II: drawn in real 3D with a small WebGL2 renderer (`mk2/engine.mjs` in this repo: soft shadows, ambient occlusion, ink outlines, bloom), on top of the camera and page conventions of [**Anatomy**](https://github.com/wheresryan22/anatomy) by Ryan (wheresryan22), MIT licence. Drag to rotate, pinch or ctrl-scroll to zoom, double click to reset the view. To rebuild, copy this repo's `mk2/` folder into an Anatomy checkout, drop everything in `src/` into `examples/coal-mine/` and run `node build.mjs` (`--light` for the light theme); `node coal-mine/test/build-pages.mjs` does all of that for you.
