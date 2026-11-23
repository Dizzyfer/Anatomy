# Drying box

A little interactive toy about drying meat in a box: biltong, jerky, droewors, same race. Water has to leave the surface, and the water in the middle has to get to the surface first. Get the air wrong one way and it goes mouldy, get it wrong the other way and the outside turns to leather round a raw middle. No engineering value. Don't cure meat off it.

**[▶ Play with it](https://dizzyfer.github.io/Anatomy/drying-box/)** · [light version](https://dizzyfer.github.io/Anatomy/drying-box/light.html)

## What you can do

- **Set up the box:** fan speed, how far the vents are open, the lamp (0 to 250 W), how thick the meat is cut (10 to 40 mm) and how humid the room is. Then **Hang a fresh batch** and watch the weight come off. A day passes every six seconds, **Fast** is six times that.
- **Watch the air:** tracer streaks come in through the vents, rise past the meat and leave through the fan, amber where the air is dry and blue where it has picked up water. The small panel is a humidity map of a slice through the box.
- **X-ray** cuts the box and every strip in half, so you can see the skin going dark while the middle is still red and wet.
- **Ruin it on purpose:**
  - Fan off and vents nearly shut on a muggy day: the wet air just sits there and the meat grows fur.
  - Big lamp, dry room, thick cut: the outside dries to a skin in a day, the middle can't get out, and it goes off behind it. That's case hardening.
  - Cut it 40 mm thick on good settings: the outside looks perfect and the middle is still raw when its time runs out.
  - Shut the vents and turn the lamp right up: that's an oven.
  - Leave the fly net off.
- **Or do it properly** and take it down when the weight-lost meter reaches the green band. Leave it hanging and it dries into sticks. The old way works too: no fan, a 50 W lamp and open vents, just slower.

Keyboard: left/right = fan, up/down = vents, L = lamp, T = thickness, H = room humidity, N = fly net, S = fast, Space = fresh batch, X = x-ray.

## The numbers

Real: the race itself. Surface water leaves at a rate set by how dry, how warm and how fast the passing air is, and the middle follows by slow creep, so thick cuts take far longer. A published study dried biltong (pieces about 1.9 cm thick) at 22 to 25 °C and 55 % relative humidity with a fan for up to 8 days and lost up to 60 % of the weight (Karolenko et al., 2020), and the default settings here land in that neighbourhood. The FAO's notes on preserving meat without refrigeration give the usual growth limits (water activity 0.91 for ordinary bacteria, 0.88 for yeasts, 0.80 for moulds), say the same thing about water having to migrate out from the middle, warn that slow drying lets the meat spoil, and put biltong strips at 1 to 2 cm thick.

Made up: every coefficient. How fast water moves through the meat, how much a dried skin blocks it, how long mould and spoilage take to win, and the flies. Case hardening is in here the way people who dry meat describe it, not from a measured source. Real biltong is salted and soaked in vinegar first, which buys far more time than this meat gets. The moving air is a coarse live solve of one slice through the box (fan push, lamp heat rising, water picked up off the meat), with its heat and humidity hurried along so they keep up with days passing in seconds. Right behaviour, rough numbers.

Sources: [Karolenko, Bhusal, Nelson and Muriana, "Processing of Biltong (Dried Beef) to Achieve USDA-FSIS 5-log Reduction of Salmonella without a Heat Lethality Step", Microorganisms 8(5):791, 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7285303) · [FAO, "Meat and meat products in human nutrition", section "Methods of meat preservation without refrigeration"](https://www.fao.org/4/t0562e/T0562E04.htm)

## How it's built

Mark II: drawn in real 3D with a small WebGL2 renderer (`mk2/engine.mjs` in this repo: soft shadows, ambient occlusion, ink outlines, bloom, x-ray), on top of the camera and page conventions of [**Anatomy**](https://github.com/wheresryan22/anatomy) by Ryan (wheresryan22). Drag to rotate, pinch or ctrl-scroll to zoom, double click to reset the view. To rebuild, copy this repo's `mk2/` folder into an Anatomy checkout, drop `src/build.mjs` in as `examples/drying-box/build.mjs` and run `node build.mjs` (`--light` for the light theme).
