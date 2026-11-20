# LED floodlight heatsink on a wall

A little interactive toy about why the same LED floodlight runs cool one way up and cooks the other, and what a well-meant spray guard does to it. A 100 W fitting is bolted to a test wall with its fins facing the wall. You choose which way the fins run, how far it stands off the wall and which sides get covered.

**[▶ Play with it](https://dizzyfer.github.io/Anatomy/led-heatsink/)** · [light version](https://dizzyfer.github.io/Anatomy/led-heatsink/light.html)

## What you can do

- **Turn the fitting 90°** (tap it): vertical fins are 24 chimneys, horizontal fins are 24 shelves across the way the hot air wants to go.
- **Slide the wall gap** from hard against the wall to 50 mm clear.
- **Fit spray guards** over the top, the bottom and the sides of the fin pack, in any combination. A top guard alone is survivable if the sides are open and there is a gap behind. Add the side guards and it isn't.
- **Change the ambient** from 20 to 55 °C.
- **Watch the air**: tracer dots ride a live airflow solve of the side section, and the small thermal picture shows the same slice. Vertical fins pull a stream up the channels. Horizontal fins leave the air between them standing still, with only a draught in the gap behind.
- **X-ray** cuts the fitting and the wall in half and colours the metal by temperature.
- **Cook it**: box the fins in on a hot day and the junction goes past its limit. The LEDs drop out, and you get to fit a new board.

Keyboard: O = turn 90°, left/right = wall gap, up/down = ambient, T/B/S = top, bottom and side guards, Space = skip ahead, X = x-ray.

## The numbers

Real: the temperatures. The heat carried off the fins in each arrangement comes from separate airflow simulations of this exact fitting (OpenFOAM, laminar buoyant flow), checked against the standard relations for a vertical channel (Bar-Cohen and Rohsenow) and a vertical plate (Churchill and Chu). Radiation, the glass front and the 3 kg of aluminium are added as a simple thermal network. Each verdict is tagged as simulated or scaled from runs that were.

![Simulated airflow past the back of the fitting](docs/airflow.png)

Made up: the moving air on screen is a coarse live solve, right about where the air goes and where it stalls but rough on speed. The 125 °C junction limit, the 13 K from heatsink to junction and the life rule of thumb (halves every 10 K over 85 °C) are placeholders for a real LED's datasheet, and the metal's clock runs 400 times fast. The fitting is a generic one: 240 mm square, 24 fins 40 mm high on a 10 mm pitch, 65 W of heat. It's a toy, so check a real fitting with thermocouples.

## How it's built

Mark II: drawn in real 3D with a small WebGL2 renderer (`mk2/engine.mjs` in this repo: soft shadows, ambient occlusion, ink outlines, bloom, x-ray), on top of the camera and page conventions of [**Anatomy**](https://github.com/wheresryan22/anatomy) by Ryan (wheresryan22). Drag to rotate, pinch or ctrl-scroll to zoom, double click to reset the view. To rebuild, copy this repo's `mk2/` folder into an Anatomy checkout, drop `src/build.mjs` in as `examples/led-heatsink/build.mjs` and run `node build.mjs` (`--light` for the light theme).
