# F1 car

A 2026-style Formula 1 car lapping a made-up circuit, in real 3D: drag to spin it round, and hit X-ray to turn the bodywork to glass and see the V6, the battery, the MGU-K and the brake discs working. Watch the air go over it, the downforce on each axle, the wing flaps opening on the straights and the front brakes glowing. Then follow another car through its dirty air, tape over the brake ducts, or snap the rear wing off at 330 km/h.

**[▶ Play with it](https://dizzyfer.github.io/Anatomy/f1/)** · [light version](https://dizzyfer.github.io/Anatomy/f1/light.html) · [all figures](https://dizzyfer.github.io/Anatomy/)

![A blue and yellow F1 car on a strip of track with glowing front brakes and air streaming over it](docs/thumb.jpg)

## How it works

1. **Grip.** The tyres can only push sideways or backwards so hard, roughly in proportion to how hard they're pressed into the track.
2. **Downforce.** The wings and the floor press the car into the track with a force that grows with speed squared. In fast corners that's most of the grip.
3. **Drag.** Downforce costs drag. The 2026 cars flatten their front and rear wing flaps on the straights (Straight Mode) and close them for corners and braking (Corner Mode). DRS is gone.
4. **Power.** About 400 kW of engine and 350 kW of MGU-K. The battery can only spend what the car harvested, so on a long straight the electric push runs out (the rain light flashes when it does). Within a second of the car ahead you get Overtake Mode.
5. **Brakes.** Stopping from over 300 km/h at around 5 g. The MGU-K harvests some of it and the carbon discs take the rest, running past 1,000 °C.
6. **Dirty air.** Close behind another car the front wing gets turbulent air: less front grip, slower corners and overheating front tyres.

## What you can do

- **Wing level** from Monza (low drag) to Monaco (high downforce).
- **Active aero** on, or stuck in Corner Mode.
- **Traffic:** clean air, 1 s behind, or 0.4 s behind.
- **Break it:** tape over the brake ducts (the discs cook and fail), or snap the rear wing (it lets go at speed and the car spins at the next braking zone).
- **Gertie drives:** 680 kg of Holstein where an 82 kg driver should be. Her head sticks up through the halo in its hard hat and her front legs hang over the cockpit sides; where the rest of her went is between her and the scrutineers. The lap is worked out again with all 680 kg and her head's extra drag: about 6 s slower at medium wing, 284 km/h at the end of the main straight, and the hat leaves at 275 like it does in the wind tunnel. She gets a new one every lap.
- **X-ray** (X): bodywork and tyres go to glass. Blue means the MGU-K is spending the battery, green means it's harvesting.
- **Drag** to rotate, pinch or ctrl-scroll to zoom, double click to reset the view, and a full screen button.
- Meters for speed, downforce (against the car's weight), battery, brake disc and front tyre temperature; lap time, top speed, peak g. A track map and speed trace inset.
- Reset, Slow-mo and Demo tour.

Keyboard: X = x-ray, up/down = wing level, A = active aero, F = traffic, D = brake ducts, W = snap the rear wing, G = Gertie drives, R = reset.

## The numbers

Real: downforce and drag growing with speed squared, the 2026 rules (Straight Mode and Corner Mode active aero instead of DRS, about 400 kW of engine and 350 kW of MGU-K tapering off at high speed, Overtake Mode within a second of the car ahead, a 768 kg minimum weight with the driver on board and no fuel, of which the driver counts as at least 82 kg: 80 kg from 2019, 82 kg from 2025), carbon brakes past 1,000 °C, braking at around 5 g, dirty air, and Grosjean's 67 g impact at 192 km/h in Bahrain in 2020 (FIA).

Made up: the circuit, the car, its livery and what's where inside it, the aero, tyre, energy and power-taper numbers, the brake and tyre heat models, the failures and the crash. Gertie fitting in the cockpit at all. The extra drag of her head through the halo (we use 0.25 m² of drag area, an estimate) and the speed her hat strap lets go, which comes from the wind tunnel figure's sums, not a test. Her 680 kg is a mature Holstein (Oklahoma State University, Breeds of Livestock). The track scrolls slower than real so you can see it.

## How it's built

Mark II: drawn with a small WebGL2 renderer (`mk2/engine.mjs` in this repo: soft shadows, ambient occlusion, ink outlines, bloom, x-ray), on top of the camera and page conventions of [**Anatomy**](https://github.com/wheresryan22/anatomy) by Ryan (wheresryan22). To rebuild, copy this repo's `mk2/` folder into an Anatomy checkout, drop `src/build.mjs` in as `examples/f1/build.mjs` and run `node build.mjs` (`--light` for the light theme).
