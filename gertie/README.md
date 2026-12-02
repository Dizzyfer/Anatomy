# Meet Gertie

Every figure here that drops, launches, floods or blows something over needs someone standing where it lands. That is Dame Gertrude Brisket-Kilolitre III, Gertie for short, Chief Safety Officer of GBKL. Her initials spell G, B, kL. She is a Holstein built out of blocks, in a hard hat and a hi-vis vest, she never panics, and she comes down from everything looking mildly inconvenienced. Her hat never survives. She always does.

**[▶ Play with it](https://dizzyfer.github.io/Anatomy/gertie/)** · [light version](https://dizzyfer.github.io/Anatomy/gertie/light.html)

## What you can do

- **Look at:** step round her. The whole cow, the hard hat, the vest, the ear tag, each flank, the tail, and how big she is.
- **Pose:** standing, lying down, braced with her legs wide, and the spherical cow that physicists assume when a real one is too much work. These are the poses she takes up in the [wind tunnel](../wind-tunnel/).
- **Test the hat:** something lands on it: a block of castle wall, a lump of iceberg, an anvil, a spanner. The hat is flattened, she blinks, and a new one is lowered into place. The count of hats lost is kept in your browser and shared with the wind tunnel.

Keyboard: left and right = step round the things to look at, Space or T = test the hat, G = change her pose.

## Her look, which is the same in every figure

- **Breed:** Holstein, black and white.
- **Build:** square blocks with the edges planed off. No curves anywhere, except when she is the spherical cow.
- **Markings:** Africa on her right flank (with Madagascar), Australia on her left (with Tasmania), each cut into 2 cm squares and standing a little proud of her hide. One white square marks Johannesburg, another Perth. A black saddle over her rump, a black patch on her back, and one black leg: the back left.
- **Head:** black with a white blaze, a pink nose, a flat mouth, eyelids half down, no horns.
- **Ear tag:** yellow, in her left ear, reading GBKL 003.
- **Kit:** white hard hat with a chin strap; orange hi-vis vest with two reflective strips and CSO on both sides.
- **Tail:** long and square, with a black tuft.

The model lives in `src/gertie.js` and is used unchanged by any figure she appears in: one function gives the parts to draw for a pose, another gives the same shape as a solid, which is what the wind tunnel puts in its airflow.

## The numbers

Real:

- A mature Holstein weighs about 1,500 lb (680 kg) and stands 58 in (1.47 m) at the shoulder: Oklahoma State University, [Breeds of Livestock: Holstein cattle](https://breeds.okstate.edu/cattle/holstein-cattle.html).
- The outlines of Africa and Australia: Natural Earth 1:50m (public domain), through the world-atlas package, simplified to about 170 points each (`src/mk_patches.js` makes them), then turned into squares by `src/gertie.js`: a square is land if most of it is.

Made up: Gertie, her title, her tag number and everything that lands on her. Her length (about 2.4 m nose to rump), her width and where her legs go are ours, drawn to look right at that height, not measurements of a real animal. Blocks are roomy: hers come to about 1.25 cubic metres, which at 680 kg would make her not much more than half as dense as water, where a real cow is close to it. Her hat is drawn to fit a head half a metre wide, so it is a good deal bigger than a real one.

Not checked: the model has been looked at in a headless browser in both themes and at phone width, not on a real phone.

## How it's built

Mark II: drawn in real 3D with a small WebGL2 renderer (`mk2/engine.mjs` in this repo: soft shadows, ambient occlusion, ink outlines, bloom, x-ray), on top of the camera and page conventions of [**Anatomy**](https://github.com/wheresryan22/anatomy) by Ryan (wheresryan22). Drag to rotate, pinch or ctrl-scroll to zoom, double click to reset the view. To rebuild, copy this repo's `mk2/` folder into an Anatomy checkout, drop `src/build.mjs` in as `examples/gertie/build.mjs` and run `node build.mjs` (`--light` for the light theme).
