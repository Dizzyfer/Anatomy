// ===================== numbers with a source. Everything here was checked before it was used. =====================
const K = {
  C_LIGHT: 299792458, G: 9.81, R_EARTH: 6371e3, MT: 4.184e15,
  // Collins, Melosh & Marcus (2005), "Earth Impact Effects Program", Meteoritics & Planetary Science 40, and its later additions
  ATM_H: 8000, ATM_RHO0: 1, CD_AIR: 2, PANCAKE: 7,                       // scale height, surface air density, drag coefficient and how far a broken body spreads before it bursts
  Y_A: 2.107, Y_B: 0.0624,                                               // strength from density: log10 Y = 2.107 + 0.0624 sqrt(rho)
  CR_LAND: 1.161, CR_WATER: 1.365, RHO_ROCK: 2500, RHO_SEABED: 2700, RHO_WATER: 1000, CD_WATER: 0.877,
  SIMPLE_MAX: 2560, D_COMPLEX: 3200,                                     // transient craters wider than 2.56 km collapse into complex ones
  LUM: 3e-3, FIREBALL: 0.002, V_FIREBALL: 15000,                         // share of the energy that leaves as light; fireball radius = 0.002 E^(1/3); only above 15 km/s
  PX: 75000, RX: 290, C0: 330, P_ATM: 1e5,                               // blast: crossover pressure and distance for one kiloton at the surface, sound speed
  SEIS_A: 0.67, SEIS_B: 5.87,                                            // magnitude = 0.67 log10 E - 5.87
  RECUR_A: 109, RECUR_B: 0.78,                                           // years between impacts of this energy or more: 109 E(Mt)^0.78
  // thermal exposure that sets things alight, for a one megaton fireball (J/m2); scales as E(Mt)^(1/6)
  IGNITE: [["clothing", 1.0e6], ["plywood", 0.67e6], ["grass", 0.38e6], ["newspaper", 0.33e6], ["trees", 0.25e6], ["third-degree burns", 0.42e6], ["second-degree burns", 0.25e6], ["first-degree burns", 0.13e6]],
  // peak overpressure (Pa) and what it does
  BLAST: [["girder bridges collapse", 379000], ["steel-framed towers start to fail", 273000], ["brick and block buildings collapse", 42600], ["timber houses collapse", 26800], ["windows shatter", 6900]],
  WIND_TREES: 62,                                                        // m/s: nine trees in ten blown down
  // the planet
  E_BIND: 2.49e32,                                                       // gravitational binding energy of the Earth (density profile from seismology)
  E_OCEAN_HEAT: 5e27,                                                    // energy to turn one ocean to steam, if every joule went into the water (Citron & Stewart 2022)
  E_OCEANS: 1.2e29, E_MELT: 4e30,                                        // impacts that actually boil the oceans (a body over 700 km across at 17 km/s) and melt the whole surface (2,000 to 2,700 km), same paper
  E_KT_EXTINCT: 3e23,                                                    // Chicxulub: about 10 km across at about 20 km/s
  OCEAN_DEPTH: 3682, M_EARTH: 5.972e24, V_ESC: 11186, V_MAX_SOLAR: 72000
};
const STUFF = [
  { key: "ice", name: "Comet ice", rho: 1000 },
  { key: "rock", name: "Stone", rho: 3000 },
  { key: "iron", name: "Iron", rho: 8000 }
];
// events you can check the toy against. Sizes and speeds are the published estimates; where they give a range the middle was taken.
const EVENTS = [
  { key: "chel", name: "Chelyabinsk 2013", L: 19, v: 19200, ang: 18, stuff: 1, lat: 54.8, lon: 61.1, note: "The real one burst about 30 km up with 400 to 500 kilotons, and broke enough windows to hurt about 1,500 people. These sums get the height and the energy right and miss the windows: a burst this high and this shallow is where they are weakest." },
  { key: "tung", name: "Tunguska 1908", L: 60, v: 15300, ang: 30, stuff: 1, lat: 60.9, lon: 101.9, note: "The real one burst 5 to 10 km up with something like 10 to 15 megatons, and flattened about 2,150 square km of forest: a patch roughly 50 km across." },
  { key: "barr", name: "Meteor Crater", L: 50, v: 12800, ang: 45, stuff: 2, lat: 35.03, lon: -111.02, note: "The real one, about 50,000 years ago: a crater 1.2 km across and about 170 m deep as it stands today, from about 10 megatons." },
  { key: "chix", name: "Chicxulub", L: 10000, v: 20000, ang: 60, stuff: 1, lat: 21.4, lon: -89.5, note: "The real one, 66 million years ago: a crater 180 to 200 km across. The scaling law used here digs a smaller hole from the same 10 km body." }
];
