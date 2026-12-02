# Trebuchet

A little interactive toy about how a trebuchet throws: a falling box, a long arm, and a sling that has to let go at exactly the right moment. There is a castle wall 200 metres away. No engineering value, just siege warfare.

**[▶ Play with it](https://dizzyfer.github.io/Anatomy/trebuchet/)** · [light version](https://dizzyfer.github.io/Anatomy/trebuchet/light.html)

## What you can do

- **Pick the machine:** the standard trebuchet (9 m arm, good for 10 tonnes), or **Bigboi**, the same machine at twice the size in every direction: 18 m arm, pivot 15 m up, eight times the timber, good for 50 tonnes.
- **Set the counterweight** from 1 to 14 tonnes on the standard machine, 5 to 60 on Bigboi. The red mark on the slider is what the arm is good for. Go past it and find out.
- **Set the sling length.** A longer sling throws harder but lets go later, so it has to be tuned with the release.
- **Set when it lets go:** the angle of the sling to the arm at the moment the ring slips off the pin. Early, and the load goes up, or backwards. Late, and it goes into the ground in front of you.
- **Pick the load:** a 100 kg stone, a burning barrel, or Gertie, the Chief Safety Officer from [Fig 35](../gertie/), at her real 680 kg: nearly seven times the stone. On the standard machine nothing the arm can lift gets her to the wall: at its 10 tonne limit the best she does is about 57 m, and with the settings that throw a stone onto the wall she goes up, not out, and lands behind you. On Bigboi, 20 tonnes and a 16 m sling put her through the wall (she arrives at about 49 m/s, some 800 kJ, and brings the whole column down), and 25 tonnes on a 14 m sling puts her clean over the castle, about 275 m out. She is fine every time. Her hat is not.
- **LOOSE** and see where it comes down: into the wall (blocks come out and whatever was above them drops), short, bounced into the foot of the wall, over the wall into the keep, backwards through your own tent, or straight up and back down on your own trebuchet.
- **Breach the wall:** knock a column out all the way to the ground. Rebuild puts the wall, the tent and the field back.
- **X-ray** is the tracer: a multiple exposure of the arm and sling through the swing, and the path the load took.

Keyboard: left/right = counterweight (Shift for big steps), up/down = sling, Q/E = let go earlier/later, 1 to 3 = load, B = standard machine or Bigboi, Space = loose, R = rebuild, X = tracer.

## The numbers

Real: the swing. The arm and the sling are solved step by step as a two-part pendulum driven by the falling counterweight, with the load sliding along a trough until the sling lifts it. So the way the throw changes with counterweight, sling length and release point is how a trebuchet behaves, including the ways it goes wrong. Gertie weighs what a mature Holstein does, about 680 kg (Oklahoma State University, [Breeds of Livestock: Holstein cattle](https://breeds.okstate.edu/cattle/holstein-cattle.html)). Bigboi is solved with the same equations; only the sizes and the weight of the arm change.

For scale: the biggest wooden trebuchet in the record books is Edward I's Warwolf, built for the siege of Stirling in 1304, which threw a 120 kg stone about 200 m ([Guinness World Records](https://www.guinnessworldrecords.com/world-records/723197-largest-wooden-trebuchet)). Bigboi throws 680 kg further than that. As far as we know, nothing like it has ever been built.

Made up: the numbers. The counterweight is fixed to the arm (real ones usually hang from it), and there is no air drag or friction, so it out-throws a real machine. The arm's 10 tonne limit, the weights of the stone and the barrel, and how the wall takes a hit are invented. So is Gertie, apart from her weight, and so is Bigboi: the arm's weight (4 tonnes, eight times the standard one's 500 kg, which is what doubling every dimension does), its 50 tonne limit, and the rule that a load with more than 300 kJ behind it goes through the wall top to bottom instead of just knocking out the blocks it hits. The field is squashed so the castle fits: the wall is 200 m away but drawn about four times closer than the machine's scale. It's a toy, so don't besiege anything off it.

## How it's built

Mark II: drawn in real 3D with a small WebGL2 renderer (`mk2/engine.mjs` in this repo: soft shadows, ambient occlusion, ink outlines, bloom, x-ray), on top of the camera and page conventions of [**Anatomy**](https://github.com/wheresryan22/anatomy) by Ryan (wheresryan22). Drag to rotate, pinch or ctrl-scroll to zoom, double click to reset the view. To rebuild, copy this repo's `mk2/` folder into an Anatomy checkout, drop `src/build.mjs` in as `examples/trebuchet/build.mjs` and run `node build.mjs` (`--light` for the light theme).
