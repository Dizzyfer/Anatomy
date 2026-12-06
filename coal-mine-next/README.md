# Coal mine

A coal mine 200 m down, cut open one area at a time: the surface, the shafts, pit bottom, the belt road and the face.

Staged at `coal-mine-next/` while it is built; it replaces `coal-mine/` (Fig 38) when it is done.

## How it works

1. **Two shafts.** Fresh air goes down the winding shaft (the downcast, which also carries the skip). A fan on the other shaft (the upcast) pulls the used air back up.
2. **Two roadways.** The intake carries the fresh air 400 m in to the face and is also the belt road. The return runs beside it, behind 25 m coal pillars, back to the fan shaft.
3. **Cut-throughs** join them every 76 m. Stoppings close all but the last one, so the air has to go all the way to the face before it can cross to the return.
4. **The face** is at the end of a short heading past the last cut-through, ventilated by a brattice line.

The rock is cut away at roof level, so you look down into the roadways. The shafts are cut in half.

## What you can do

- **View:** Surface, Shaft, Pit bottom, Haulage, Face. Each one has its own camera, close enough that a 10 m machine fills a good part of the picture.
- **Run:** Reset, Slow-mo, Demo tour (on by default; any button but Slow-mo stops it; off if you prefer reduced motion).
- **Switches:** to come.

Keyboard: 1 to 5 pick the area, X = x-ray, R = reset the view, S = slow-mo, T = demo tour.

## The numbers

Real: the shape of a bord and pillar mine (two shafts, intake and return side by side, pillars and cut-throughs, stoppings, a brattice to the face, stone-dusted roadways). Roadways of about 5.5 m by 3.2 m and shafts of about 6 m across are typical sizes.

Made up: this mine. Its depth (200 m), its lengths (400 m to the face, cut-throughs every 76 m, 25 m pillars) and where everything is.

Not checked yet: everything still to come (ventilation, gas, the explosion, the damage).

Tuned: nothing yet. The cameras (per area: target, span in metres, yaw, pitch) are in `src/layout.js`.

## The model

`src/layout.js` lays the mine out as a network for the gas dynamics: nodes (collars, junctions, the face), segments (two shafts, the intake in five lengths plus the heading, the return in five lengths, five cut-throughs) and cells (1 m in the roadways, 2 m in the shafts). Each cell has its gross area A0 (17.6 m² in a roadway, 28.3 m² in a shaft) and a blockage share for whatever stands in it. Every cell belongs to one of the five areas.

## How it's built

Mark II: drawn in real 3D with a small WebGL2 renderer (`mk2/engine.mjs` in this repo), on top of the camera and page conventions of [**Anatomy**](https://github.com/wheresryan22/anatomy) by Ryan (wheresryan22), MIT. To rebuild, copy this repo's `mk2/` folder into an Anatomy checkout and run `node coal-mine-next/test/build-pages.mjs` (it copies `src/` into the checkout's `examples/coal-mine-next/`, builds both themes there and copies `index.html` and `light.html` back). Tests: `node --test coal-mine-next/test/*.test.mjs`.

Explosions like this have killed many thousands of people working underground in coal mines.
