# Nuclear reactor

26 April 1986, 01:23, in a model of the core that isn't told how it ends. Neutrons, xenon, steam and rods, slice by slice from the bottom of the core to the top. Play the real night through, then change one thing at a time and see which one saves it. There's a modern PWR to do the same things to.

**[▶ Play with it](https://dizzyfer.github.io/Anatomy/reactor/)** · [light version](https://dizzyfer.github.io/Anatomy/reactor/light.html) · [all figures](https://dizzyfer.github.io/Anatomy/)

![Unit 4 cut open, the core glowing hardest at the bottom, with a panel showing where the rods and the neutrons are](docs/thumb.jpg)

## What it shows

1. **The day before is what sets it up.** Power was held at half for most of a day. Xenon-135 built up and soaked up neutrons, so to keep running at low power almost every control rod had to come out. The chart on the left is that story: the margin of rods left in, against the three values in the log.
2. **The rods had graphite on their tips.** Under each absorber hung 4.5 m of graphite, and with a rod right out there was 1.25 m of water under that. Water soaks up neutrons and graphite doesn't. Push every rod in at once and the first thing that happens at the bottom of the core is that water leaves.
3. **Steam makes it worse.** In this reactor the water mostly soaks up neutrons, so boiling it away speeds the reaction up. At low power, with the water nearly boiling already, a little more heat makes a lot more steam.
4. **So the button that shuts it down started it.** In the model power passes 530 MW about three seconds after AZ-5, and the fuel is too hot to hold together about six and a half seconds after it.

## What you can change

- **Night:** the real one on its own, or start the test and press AZ-5 yourself. Better rods, better core, nobody presses the button, the test as it was planned, full power, or a PWR.
- **Fixes:** the changes made to every RBMK afterwards, one at a time or together.
- **Drive:** hold any power, move the rods, trip every pump, or (PWR) take away all the cooling and wait.
- **Run:** speed, slow motion, replay, the tour, sound.

Keys: Space starts the test, R resets, comma and full stop change the speed.

## What comes out of it

These are results, not settings:

| Run | What happens |
|---|---|
| The real night | 200 MW until the button, about 640 MW three seconds later, about 19 times full power, lost at 6.5 s |
| Redesigned rods | straight down |
| 24 fast rods | straight down |
| Nobody presses it | sits at 200 MW for as long as you like |
| The test as planned, 700 MW and no long wait | jumps to about 1,500 MW and shuts down |
| After-1986 core, old rods | jumps past full power, and shuts down |
| PWR, half the pumps lost, then SCRAM | only falls |
| PWR, every pump lost and no SCRAM | turns itself down to about a third |
| PWR, no cooling at all | fuel bare in an hour or two, melted some hours later, containment under 5 bar |

## The numbers

**Real.** One-group neutron diffusion in 28 slices of 0.25 m, stepped implicitly at 5 ms, with six groups of delayed neutrons (Keepin). Iodine-135 and xenon-135 with their real half-lives and yields. Water and steam at 69 bar. The core's height, power, flow and fuel mass. 187 rods from the top, 0.4 m/s. The power history, the pumps, the button at 01:23:40 and the 530 MW alarm at 01:23:43 are from the [World Nuclear Association's sequence of events](https://world-nuclear.org/information-library/appendices/chernobyl-accident-appendix-1-sequence-of-events). The margins of 13.2 rods (07:10) and 26 rods (23:10) are from [INSAG-7](https://www-pub.iaea.org/MTcd/publications/PDF/Pub913e_web.pdf), as is the wording for the rods' graphite and water. The changes made afterwards are from the WNA's [RBMK page](https://world-nuclear.org/information-library/appendices/rbmk-reactors). The void effect (+4.7 dollars before, under a dollar after) is widely quoted from INSAG-7; it wasn't checked against the report's own table here.

**Fitted.** Seven values were turned until the model's margin followed the three recorded ones (it gives 9, 31 and 10 rods against 13, 26 and 8) and its power passed 530 MW about three seconds after the button: how far a neutron wanders, what the water under a rod is worth, what xenon is worth and how fast it burns away, the fuel's own temperature effect (kept at the published value), the normal margin, and how close to boiling the water came in. The runs with a change in them were not fitted to anything.

**Made up or left out.** No left and right, so no hot corner. The hottest pellet is twice the average of its slice. The 24 short rods that go in from the bottom are left out. How steam slips past water, and how fuel overheats once it dries out, are simple guesses. Channels don't burst until the fuel does; the recorded signs of that came nine seconds after the button. The PWR uses round numbers and its xenon is held still. The burst itself is drawn, not solved.

A small change to the fitted values can tip the real night either way. It was on an edge.

Gertie on the lid: Supercow. The one made-up joke. No people are shown.

## How it's built

Drawn in real 3D with a small WebGL2 renderer (`mk2/engine.mjs` in this repo), on the camera and page conventions of [**Anatomy**](https://github.com/wheresryan22/anatomy) by Ryan (wheresryan22, MIT). The page is plain modules in `src/`: `core.js` the neutrons, `night.js` the day before, the test and the meltdown, `scene.js` the models, `page.js` the rest, on the shared layout in `mk2/house.mjs` and `mk2/house-live.js`. To rebuild: `ANATOMY_KIT=<an Anatomy checkout> node -e 'import("./mk2/test/kit.mjs").then((m) => m.buildPages("reactor"))'`. Tests: `node --test reactor/test/*.test.mjs` (the page tests need Playwright and Chrome, see `mk2/test/kit.mjs`).
