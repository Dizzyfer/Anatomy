# Challenger

Fig 41. The space shuttle stack on the pad, and the joint that decided whether it reached orbit. The solid rocket boosters were built in sections joined by tang-and-clevis joints, each sealed by two rubber O-rings. At ignition the pressure bends every joint open by under a millimetre in about half a second, and the rubber has to spring back fast enough to follow it. Cold rubber is slow. Set the morning (the air temperature, the wind, the fixes the boosters flew with later) and launch. Warm enough and it goes to orbit; as cold as the real morning and it is lost at 73 s; colder still and it goes on the pad. Gertie rides the tank's nose and comes down under her canopy every time.

**[▶ Play with it](https://dizzyfer.github.io/Anatomy/challenger/)** · [light version](https://dizzyfer.github.io/Anatomy/challenger/light.html)

## What you can do

- **28 January 1986:** one press loads the real morning, launches and plays it through on its own, slowing down for everything that matters. The meter's timeline shows the real flight's events (smoke 0.678 s, the glaze 2.733 s, the shear from 37 s, the flame 58.788 s, the loss 73.124 s) above the line and this run's below.
- **Set the morning:** air temperature −10 to 30 °C, wind shear calm, as flown or double. Or start from a preset: warm day, cold snap, soft boosters, hot boosters, overloaded, the fixed joint.
- **Build the rocket:** booster thrust 50 to 120 % (more thrust means more chamber pressure, which bends the joint open further), booster and tank propellant 50 to 130 %, payload 0 to 30 t, a main engine that quits at 60 s or 300 s. The tab shows the lift-off thrust to weight.
- **Fly it:** main engine throttle 65 to 109 % live, and Drop the boosters now. Time warp ×1, ×5, ×10 or ×50 any time (keys , and .), dropping back to ×1 at every event; Next event jumps straight to whatever happens next. Slow motion ×¼. Replay runs the same setup again, exactly.
- **Fix the joint:** joint heaters (the seals held at 75 °F), a capture latch that stops the joint bending open, a third O-ring: the changes the boosters flew with from 1988.
- **The joint, cut through:** tang and clevis, putty and both O-rings, the gap and the rubber's position drawn 500 times larger than life, and the hot gas as it gets past.
- **How it can end:** orbit (the camera pulls out to the whole Earth with the orbit to scale); lost to the joint in flight or on the pad; broken up by air load; short of orbit when the tank runs dry; or held down by its own weight until it has burnt enough off to lift. Gertie rides the tank's nose and comes down under her canopy every time.
- **The tour** runs five mornings on load: a warm one, the real one, the real cold on a calm day, colder still, and the real cold with the fixed joint. Press anything to take over.

## The numbers

**Real** (from the presidential commission's report and its appendices, and published shuttle figures):

- The joint opening at ignition: 0.028 to 0.042 in at about 1,000 psi, 0.033 in on average, in about 0.6 s. The sealing window: contact held to 170 ms, doubtful to 330 ms.
- The O-ring springing back from a 0.036 in squeeze in 0.6 s: about 0.020 in at room temperature, 0.010 in at 30 °F and 0.002 to 0.003 in at 22 °F.
- The real morning: air at 36 °F, smoke from the right booster's aft joint from 0.678 to 2.733 s, wind shear from about 37 to 64 s, a flame at 58.788 s, the loss at 73.1 s at Mach 1.92 and 46,000 ft.
- The stack: about 2,000 t at liftoff, two boosters of 12.5 MN burning 124 s and separating near 45 km, three main engines of 1.752 MN at sea level, a 756 t tank and a 110 t orbiter. Orbit at about 7.8 km/s near 8.5 minutes.
- The earlier flights' O-ring damage against launch temperature (23 flights).
- The first stage steered by a table of pitch against speed through the air; the main engines throttled down through the worst air load. One 1985 flight lost a main engine on the way up and still made orbit.
- The fixes: heaters holding the seals at 75 °F or more, a capture latch, a third O-ring.
- The Earth from a satellite image (Blue Marble).

**Fitted** (tuned so the model matches the real morning and the real flights): how fast cold rubber springs back between the three tested temperatures (a stretched-exponential recovery with a time constant set by temperature); how strong the glaze of burnt propellant is and how far the shear bends the joint, so the smoke stops at 2.7 s and the glaze cracks at 58.8 s; how fast the flame burns through, so the tank goes at 73 s; the stack's drag area, pitch programme and booster thrust curve, so it reaches Mach 1.9 at about 14 km at 73 s, separates near 42 km at 124 s and makes orbit at about 526 s; the guidance that holds height once the boosters go.

**Made up** (labelled, a toy's choices): the joint running 8 °F below the air; how far the capture latch lets the joint open; the joint opening in proportion to booster thrust (chamber pressure taken as proportional to thrust); boosters and tank holding more than a full load; the 48 kPa air load at which the stack breaks up (real flights peaked near 32 kPa); boosters let go while still burning (the real ones could only separate at burnout); the loss on the pad in the colder cases, which never happened (an extrapolation of the fitted model); the calm-morning case, where the glaze holds in this model, which is why the tour says "may have"; the fireball; the boosters' tumble after separation. Gertie and her canopy are the one made-up joke: Supercow. She always survives and always loses her hat. No people are shown.

Not checked: the real stack's attitude and roll, the main engines' throttle schedule, the boosters' recovery, anything about the orbiter after cutoff. A toy, not a design tool.

## How it's built

The page runs on the repo's Mark II engine (`mk2/`, WebGL2, plain scripts). The physics are plain scripts in `src/`: the joint (`joint.js`), the climb (`flight.js`), the mission tying them together (`mission.js`), the tour, the chart's data, the models, Gertie and her fall. They are tested with `node --test test/`. Page conventions from [**Anatomy**](https://github.com/wheresryan22/anatomy) by Ryan (wheresryan22, MIT). To rebuild the page, copy `src/` into an Anatomy checkout with this repo's `mk2/` as `examples/challenger/` and run `node build.mjs` (`--light` for the light theme).

## Sources

- [Report of the Presidential Commission on the Space Shuttle Challenger Accident (1986)](https://www.nasa.gov/history/rogersrep/genindex.htm): volume 1, chapter 3, for the timeline and the joint
- [The same report, volume 2, appendix L](https://www.nasa.gov/history/rogersrep/v2appl.htm), for the joint's opening and the O-ring tests
- [Implementation of the Recommendations of the Presidential Commission (1987), volume 6](https://www.nasa.gov/history/rogersrep/v6ch1.htm), for the redesigned joint
- [ESA, Shuttle technical facts](https://www.esa.int/Science_Exploration/Human_and_Robotic_Exploration/Space_Shuttle/Shuttle_technical_facts), for masses and thrusts
- Risk Analysis of the Space Shuttle: Pre-Challenger Prediction of Failure, Journal of the American Statistical Association 84 (1989), for the earlier flights' data
- [NASA Visible Earth: Blue Marble](https://visibleearth.nasa.gov/), for the Earth
