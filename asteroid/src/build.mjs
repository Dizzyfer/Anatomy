import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { engineScript, stageHtml, pageMk2, footHtml } from "../../mk2/shell.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 1200, H = 720;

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
// land and sea on a half-degree grid, run-length packed: from Natural Earth's 1:50m land (public domain), by way of the world-atlas package
const MASK_W = 720, MASK_H = 360, MASK_RLE = "7fm,1,3,3,2,p,gy,1,2,5,2,h,2,6,10,5,3,13,gg,5,3,15,c,3,2,1,4,5,4,2,1,12,gc,1i,7,5,1,1v,2,5,9,6,3z,2,bi,4,6,6,2,d,1,p,9,26,2,h,3s,5,22,2,9e,8,5,3,1,c,4,k,6,2u,3e,2,1,1,1,5,6,6,4,5,2,3,1l,a,98,e,1,2,2,5,2,q,6,2n,1,5,1z,1,1,2,3,1,2,3,17,4,6,4,2,1,1,2,1,2,1v,a,9a,i,2,8,2,f,1,3,d,2i,2,2,1l,7,1,1,2,4,2,2,2,b,3n,2,2,c,8l,5,l,f,1,i,k,2l,1o,1,1,7,1,6,8,2,3x,9,5,3,8j,7,3,3,7,c,1,p,9,2q,1r,1,2,j,4e,9,8j,4,3,5,7,3,1,1,1,1,2,o,6,2u,4,1,1s,1,4,7,4,3,4a,7,6,1,7q,1,2,6,f,3,a,5,b,4,1,f,f,2u,3,1,1v,5,6,7,bz,8,k,2,s,1,6,a,1,2,n,2r,1,1,1u,6,3z,1,o,8,7g,9,3,2,8,2,n,8,5,p,h,2m,1,1,23,2,2q,6,1s,c,2c,1,4w,7,6,4,1,1,6,4,9,2,1,2,1,6,9,8,g,2,m,9,1,1,2,2c,3,1,4f,2,2,a,1j,3,5,q,1,1,73,2,2,b,5,7,6,9,c,6,a,6,18,27,4c,c,1k,14,1,2,17,1,3,6,1,7,5g,n,2,3,7,4,4,5,2,q,17,23,1,1,1,2,46,8,1j,1e,1b,b,1,4,2,5,1,1,5d,7,v,3,3,h,1,6,1a,20,1,2,47,8,1g,1,1,1e,1h,2,5c,9,3,2,3e,21,46,7,1k,1b,4,2,1j,1,5a,g,k,2,8,8,4,9,6,5,8,1,1d,1p,1,9,45,7,1i,1,1,3,1,16,2,2,1,2,2,1,1j,4,55,g,2,3,c,1,3,3,8,5,5,8,5,6,2,8,1,8,16,1m,2,4,4a,5,s,3,i,b,1,13,4,l,a,a,s,2,53,d,1,7,2,4,3,2,2,5,6,2,2,7,3,3,2,2,5,6,2,a,1d,2,1,1k,1,8,45,6,r,7,5,1,7,1,2,1t,1,v,o,2,55,c,3,j,1,6,8,9,3,2,8,7,3,8,2,4,1,5,13,1r,2,2,45,6,q,8,5,1,5,4,4,2k,1,2,j,a,2,8,4t,8,3,m,1,6,a,5,3,3,8,8,1,l,2,1,10,4,1,1q,43,8,q,8,2,4,1,b,2,1,1,2k,6,1,d,b,2,6,1v,15,2,1t,3,a,p,g,7,9,6,2,r,y,1,1,1j,2,6,44,1,1,5,m,b,2,5,4,9,1,2l,5,b,1,r,1j,16,1,1,d,1x,s,f,8,7,10,1,3,t,3,3,1b,1,4,3,5,2h,1,2,2,1,1,1,2,1,2,1e,6,k,a,3,i,1,48,26,r,15,1,n,5,1,m,a,a,a,f,1,i,2,1,r,2,1,1g,2,3,2l,2,1,3,1,b,1j,2,f,b,3,h,1,4a,22,17,j,3,1,7,3,1,3,3,9,t,1,2,5,2,4,6,e,3,7,2,5,i,1,1,o,6,1,1,1,1i,2c,2,1,j,1,2,1,3,1h,6,9,b,2,4t,g,3,2,c,14,1e,5,7,1,q,a,e,1,9,7,5,3,1,1,5,3,1,7,8,5,1,2,1,3,i,v,1g,2c,z,1,1,q,3,l,9,6,9,3,59,5,h,3,q,2v,2,9,4,3,7,1,6,6,4,6,1,4,6,7,a,1,3,c,z,1e,29,4,2,14,m,1,8,2,8,3,2,d,4,8,3,5,1,4n,1,16,n,2u,d,2,2,3,d,4,4,c,3,1,1,7,c,3,3,d,1,1,r,1,1,17,2f,1,1,1,2,1a,a,4,9,6,1,1,1,10,3,6,1,5x,m,2s,5,5,3,b,3,3,1,2,2,2,1,f,3,9,9,5,5,g,m,1,2,1,1,10,2o,1f,7,3,7,1c,4,64,m,34,1,14,1,b,9,1,9,i,i,15,2q,1f,6,3,5,1c,4,66,2,5,i,31,1,1a,1,4,i,n,h,12,2n,13,2,e,7,1d,2,3,3,5z,1,i,8,4,6,46,2,1,k,e,2,8,i,v,1,4,p,2,b,3,1k,1,1,14,6,6,4,3,1,7l,2,g,6,4b,2,5,1,3,m,b,5,6,j,3,1,r,s,4,2,c,1i,k,4,l,b,7s,7,7,c,4e,3,4,d,l,4,3,m,p,z,i,1h,h,8,i,b,83,3,d,9,2,43,2,8,9,6,1,g,1,1,r,1,3,j,x,1,2,h,1f,j,7,l,3,5,2,7i,1,2,1,4,14,42,3,a,9,1,7,f,s,k,1,1,11,d,1g,l,6,o,4,7t,15,3t,1,4,6,6,3,4,g,g,q,m,14,6,1g,1,1,m,5,8n,m,4,c,40,a,1,d,2,c,7,2,4,s,k,2q,m,6,8q,w,41,i,3,m,1,2,5,3,1,t,h,2q,m,6,8o,1,4,u,41,j,1,6,1,3,6,1,3,9,5,x,e,1z,1,o,o,8,7v,2,o,10,41,r,1,3,c,19,e,2n,p,8,7k,6,5,2,k,15,t,2,34,x,c,1a,c,2n,o,9,7i,7,3,5,h,19,1,2,n,1,6,4,2w,y,g,17,1,3,7,2n,p,8,7h,8,1,5,h,17,3,2,o,2,9,5,2s,y,g,2,1,6,1,12,2,1,2,2b,1,c,r,2,1,4,7,7,70,e,7,2,1,6,1,1j,i,2,4,i,2,1,2h,z,g,8,3,3u,1,1,q,j,70,d,5,1x,g,4,2,o,2g,y,h,8,4,3t,1,1,9,1,f,a,6m,7,1,b,6,a,6,1y,1,4,1,1,2,1,7,v,3,1,2b,1,1,u,h,1,2,4,7,3t,8,3,c,d,6l,z,6,2,1,25,7,2,2,w,2,1,2b,v,t,34,1,2,4,k,4,6,a,b,1,4,6g,10,7,29,4,3,3,x,1,2,1,1,2a,v,u,35,3,v,a,4,1,b,6f,y,c,25,4,4,3,y,2,1,1,1,2a,w,t,33,9,n,2,3,9,3,1,6,3,3,6d,10,c,24,3,19,2,3,2g,o,u,33,7,m,4,4,9,8,6j,z,e,21,4,1b,1,2,1,1,2h,h,2,4,u,34,6,l,6,4,6,a,6i,10,f,1x,4,1h,2,2,2i,j,x,30,1,2,6,k,4,4,1,1,2,e,6g,11,d,1y,2,2,1,1i,2s,b,z,1,1,2w,1,4,7,k,2,1,5,4,1,c,6e,13,d,1v,3,1o,1,5,2o,5,17,2r,6,4,4,k,3,2,2,b,2,3,6f,4,1,z,d,b,1,3g,2n,6,16,2p,9,4,6,j,4,2,2,6,6q,3,1,1,1,5,1,q,8,1u,1,1v,1,4,2p,6,12,2,5,2l,8,6,6,h,b,1,6u,2,4,4,1,q,8,1r,1,1z,1,5,1,1,2l,6,1a,2l,7,3,a,a,7k,1,2,q,8,3s,1,4,1,1,2l,2,1,3,1a,2l,7,4,b,6,7m,1,3,p,5,1i,1,2d,1,7,2j,7,1a,2i,8,4,c,6,7p,r,4,1c,2,2p,2n,3,19,2l,3,7,c,6,7m,2,3,q,3,45,2n,1,16,3,2,2y,9,3,7n,3,3,q,2,44,2,2,3r,4,2,2v,7,5,7q,3,3,p,1,47,3g,5,1,2,4,5,2,2u,1,2,1,a,7q,3,4,m,2,4a,4,2,36,6,2,a,2,1,1,35,7s,3,4,50,4,2,32,a,2,8,5,1,3,2w,7w,3,2,2,1,51,3,2,2z,2,7,c,9,2t,1,3,7v,4,2,55,1,3,2y,1,9,b,b,2q,81,4,1,56,3,1,2x,1,9,b,a,2,2,2q,7y,5,1,57,3a,j,1,2,2,2u,29,1,5k,6,2,56,3a,1,1,6,1,e,1,2u,26,3,n,6,4r,7,3,56,2t,1,g,2,2,2,3,3a,1r,2,8,6,l,8,4q,8,1,57,3e,3,1,1,1,3a,s,1,x,6,4,6,k,a,4p,o,1,4s,2r,1,g,4,6,3c,q,3,w,7,7,1,l,8,4r,9,2,b,1,4v,36,3,5,3g,r,5,s,9,2,6,j,8,4r,b,2,8,1,4x,32,6,3,3i,k,2,6,5,r,l,g,7,4r,b,4,3,1,51,30,8,2,3j,i,6,5,6,p,m,g,7,4p,c,7,51,30,3f,p,4,2,8,7,6,m,p,e,8,4h,1,4,e,8,50,2z,3g,o,e,1,1,6,8,k,r,c,a,4e,3,1,d,8,53,2z,3h,n,b,2,4,6,9,i,r,d,9,4c,j,1,4,2,55,2z,3f,o,b,2,6,7,7,h,9,6,c,e,8,1,2,48,k,1,5b,2u,3l,l,n,6,6,j,5,b,8,g,b,46,n,1,59,2u,3l,j,e,3,a,6,4,9,1,1,2,3,5,13,7,1,2,3p,2,f,l,3,58,2t,3m,j,g,2,b,4,2,1,2,6,1,3,4,1a,6,3s,3,d,n,4,58,2s,3m,i,5,2,a,2,d,1,6,7,6,1b,8,3o,4,4,2,6,p,4,58,2n,1,1,1,1,3m,i,i,2,d,2,7,6,5,1b,8,3n,5,1,7,4,p,4,59,2m,1,2,2n,1,z,j,w,1,9,4,8,18,a,3j,g,5,n,4,5b,2k,2,2,3o,h,w,2,a,1,2,3,4,19,a,3k,e,7,m,3,5e,2j,1,1,2s,1,w,g,r,5,b,1,1,3,7,19,a,3m,3,1,b,5,k,4,5d,2k,3r,e,n,1,7,3,d,3,9,1a,7,3m,2,5,9,5,i,5,5e,2k,3v,5,2,1,b,4,1,b,7,1,p,6,2,6,1,1,1,u,4,3t,9,7,e,8,5f,2k,3w,1,c,k,12,1,5,3,4,4p,c,6,7,1,5,9,5g,2k,3v,1,a,n,1e,4o,d,6,d,a,5g,2h,3x,3,1,1,4,p,p,4,1,1,d,2,4,4n,e,6,6,d,2,1,5i,2g,3w,10,16,2,5,4m,f,1,a,5,1,3,2,2,5o,2b,3z,x,1f,4q,h,1,3,3,2,6,5v,26,3z,11,1d,4q,i,1,1,1,3,4,2,1,5x,24,3y,13,1c,4r,b,1,6,5,1,1,63,23,3i,1,f,1a,e,3,p,4s,f,1,2,4,66,21,3y,1e,9,6,o,4t,i,2,68,1z,3z,1e,9,a,j,4v,f,4,68,3,4,1r,3z,1h,7,f,5,5,3,4v,6t,3,3,1r,3z,1k,4,5n,6t,3,3,19,1,1,2,1,4,9,40,78,1,1,6u,3,3,z,1,1,2,7,8,1,3,5,3y,39,4,3z,6u,4,2,y,8,2,1,1,c,4,3x,2e,1,3,1,q,5,3z,6v,3,2,x,q,4,3h,1,d,2j,1,r,5,3x,6u,1,2,2,3,t,t,4,3j,1,a,2h,1,u,6,3v,g,1,6f,1,1,3,4,q,t,5,3r,2l,4,r,6,3t,6y,5,3,q,u,5,3p,2n,4,r,7,3r,71,3,3,p,v,4,3p,2n,4,s,7,3,1,1,2,3h,h,1,6m,2,4,o,v,4,3n,2p,5,r,e,3h,g,1,6o,1,4,p,v,3,3n,2q,5,q,2,1,9,1,2,3g,75,2,5,m,x,1,3n,2s,4,r,1,1,8,2,9,3,1,1,6,2y,75,3,5,l,12,1,3i,2s,4,t,6,4,l,2v,5,2,71,3,5,k,13,1,3g,2u,4,t,5,5,l,2t,5,2,74,2,5,j,4j,2v,6,13,k,2r,5,3,75,1,6,h,4k,2v,6,15,j,2o,7,3,7d,g,s,9,a,1,37,2x,6,15,m,14,1,1c,a,2,7f,f,r,2,3,7,3g,2y,5,16,i,6,1,11,2,17,e,1,7f,g,t,1,5,5,3d,30,4,15,k,5,1,y,5,14,7y,f,f,6,h,4,3b,30,4,14,m,4,1,t,a,v,5,1,56,1,2t,h,d,7,i,4,3b,2z,5,12,o,1,4,s,b,s,7,1,80,h,d,6,k,7,38,2y,6,10,1,1,s,r,d,r,5f,2,2r,i,c,6,s,3,1,2,30,30,7,x,u,p,h,p,7,3,56,1,2t,i,a,7,t,8,2x,30,7,y,u,o,h,p,5,4,83,g,9,8,u,8,2x,2z,7,w,w,n,j,n,6,4,85,h,1,c,j,4,5,6,1,1,2,1,3,3,2r,31,6,u,x,m,l,n,t,4,7k,r,1a,1,2p,31,7,r,z,l,m,o,s,3,7m,p,41,32,7,p,10,j,o,p,r,4,7o,m,40,33,7,m,14,i,o,3,1,1,1,k,q,4,7q,7,1,c,1h,2,2h,33,8,j,16,f,q,4,3,l,p,3,7u,2,5,a,1,8,3r,34,6,j,17,e,y,m,n,3,83,i,3c,1,d,35,6,i,19,c,10,m,m,3,84,i,3o,39,4,d,1d,c,10,m,o,1,85,i,3o,39,3,c,1f,b,10,m,n,2,2,1,86,d,3q,39,1,1,1,8,1i,b,10,m,m,1,1,1,1,1,1,3,85,2,1,8,18,1,2g,3b,1,5,1m,c,10,3,2,h,m,2,4,1,89,8,3p,3c,1,2,1p,a,p,1,b,3,2,h,n,1,8f,7,n,2,31,3c,1r,a,11,3,5,d,o,1,3,2,1,2,88,6,m,2,34,39,f,1,1d,9,p,1,b,3,6,c,q,1,5,1,89,4,k,4,3,4,2x,3b,a,5,1e,8,11,2,7,c,q,2,1,1,1,2,8a,4,g,e,e,1,2l,39,3,b,1e,8,10,3,7,a,s,1,1,1,8d,5,g,7,1,b,3,4,2,1,2l,3n,1e,7,12,1,b,4,p,1,7,2,8d,1,1,3,f,7,2,j,2o,3l,1f,5,2,1,10,1,c,3,o,1,7,1,2,1,8f,3,5,4,4,8,2,k,2n,3k,1g,6,1,2,z,3,a,2,o,1,9,1,4,1,8d,8,2,2,2,v,2o,3j,1g,3,4,2,y,4,z,1,e,3,8f,3,4,12,2l,3i,1i,2,4,3,y,4,19,7,8g,3,3,13,2l,3h,1o,3,z,2,18,3,1,5,8h,1,5,13,2l,3f,1p,4,z,2,x,1,9,1,3,3,1,1,8o,13,2l,3d,1q,4,10,3,u,2,d,3,8q,14,2m,p,5,2h,1q,3,11,4,s,3,d,3,8q,1b,2g,k,a,2g,2v,4,r,5,d,1,8q,1e,2e,c,1,4,d,2e,2l,4,7,5,p,8,92,1f,2f,4,o,2d,2n,5,5,6,m,8,94,1g,3d,26,2o,5,4,6,l,8,96,1g,3b,1,1,24,2q,5,4,5,9,1,a,8,96,1h,3e,22,2s,5,4,4,j,9,95,1i,3e,21,2q,1,3,5,3,4,g,d,93,1k,3d,1z,2x,5,3,4,e,e,k,1,44,1,4c,1m,3b,1z,2z,6,3,2,b,1,2,e,j,1,8i,1m,3b,1x,2y,1,3,7,d,j,5,1,6,1,5,2,8f,1n,3c,1w,30,1,2,7,d,i,4,9,6,2,8f,1n,1,1,3a,1v,35,6,1,1,b,h,k,1,7t,2,k,1m,2,4,38,1u,37,7,b,h,4,1,f,1,6,1,7m,1,l,1s,1,2,34,1u,38,7,c,g,4,1,6,1,7,3,6,5,3,1,7y,1s,1,5,32,1u,35,1,3,8,b,e,5,2,1,3,h,6,82,1r,1,9,30,1s,3a,8,2,1,8,d,6,5,5,1,a,1,3,4,4,2,1,2,7t,21,30,1r,39,1,2,8,a,d,5,6,l,1,7,6,7t,23,2x,1o,3f,a,2,1,4,d,5,3,1,2,k,1,1,3,3,b,7p,29,2s,1n,3f,9,c,2,1,5,6,3,1,3,7,2,3,4,4,5,1,e,i,1,72,2d,2r,1m,3g,8,h,2,1,1,6,2,1,3,8,1,7,1,4,1,1,k,7i,2e,2r,1k,3i,7,r,2,2,3,o,k,d,1,1,1,6z,2g,2r,1i,3l,5,r,2,2,1,t,i,c,2,71,2j,2n,1i,1,1,3k,4,r,2,4,1,t,h,a,2,72,2k,2m,1i,3p,1,1h,1,2,1,7,h,4,6,6,1,6w,2k,2n,1i,3p,4,1g,1,8,i,4,2,9,1,6x,2i,2n,1i,3o,6,4,2,19,1,9,g,h,1,6x,2h,2o,1h,3q,c,1g,h,k,1,6u,2h,2o,1h,3t,1,2,a,n,1,9,1,d,c,2,5,i,1,3,1,6s,2g,2p,1g,3z,9,f,4,p,3,2,7,5,4,i,2,6u,2g,2p,1g,47,1,1,1,1,3,3,4,6,4,r,6,6,4,o,1,6p,2e,2p,1h,4p,3,y,1,8,4,2,1,l,1,6o,2d,2q,1h,4g,2,6,3,19,5,k,2,6q,2c,2r,1h,4n,1,1e,4,7a,2a,2t,1i,4l,1,25,1,6o,29,2u,1h,51,1,1,1,j,2,7s,27,2v,1h,5,1,4t,2,3,2,h,2,7s,26,2v,1i,h,1,4j,1,1,8,1,1,9,3,7t,25,2u,1j,h,1,4i,c,b,3,7s,23,2v,1k,h,2,4g,c,b,4,2g,1,5c,22,2v,1k,f,4,4g,d,a,4,7t,22,2v,1k,f,4,48,3,4,d,1,1,9,4,7t,22,2u,1m,d,5,46,6,3,c,c,7,7s,20,2u,1l,d,7,45,6,1,f,b,8,16,1,6l,1z,2u,1l,c,6,1,1,44,o,a,8,7u,1x,2u,1k,9,b,43,1,1,q,8,8,19,1,m,1,5z,1v,2u,1j,a,a,42,1,1,u,5,9,19,1,k,1,63,1t,2t,1h,c,b,41,y,4,a,3l,1,4c,1s,2t,1f,e,b,41,1c,1r,2,66,1q,2v,1e,e,b,41,1d,7y,1q,2w,1c,f,a,41,1e,7y,1q,2w,1a,i,9,41,1f,7y,1o,2y,17,k,9,3z,1i,7x,1n,2z,17,k,8,i,1,3e,1n,7v,1n,30,17,i,9,3s,1t,v,1,4,1,6t,1m,31,17,h,a,e,1,3c,1u,w,1,6x,1m,32,17,g,9,3q,1x,w,2,6v,1l,34,16,g,9,3p,1y,y,1,6t,1l,35,16,g,9,3n,23,7p,1g,3a,16,g,8,3p,22,7p,1e,3c,16,g,8,3o,24,7o,1b,3f,16,g,8,3o,25,7n,1a,3g,15,i,6,3p,26,1,1,7k,19,3i,11,m,3,3s,25,1,1,7k,18,3j,z,4j,26,7l,18,3j,10,4g,1,1,26,7k,19,3j,10,4h,27,7k,19,3k,z,4i,26,7k,19,3k,y,4j,27,7j,19,3l,x,4k,26,7i,19,3n,v,4l,26,7i,18,3p,t,4n,25,7i,17,3q,s,4o,25,7i,14,1,2,3r,r,4o,24,7j,14,3u,q,4p,24,7j,14,3v,o,4r,23,7j,13,3w,n,4s,r,6,16,7j,13,3x,l,4t,o,c,12,7k,12,3x,k,4v,j,i,10,7l,12,3x,j,4w,h,l,6,1,r,7l,11,40,f,4y,h,n,4,1,s,7l,r,1,9,41,6,56,9,w,2,2,r,7m,s,3,4,44,1,5c,5,y,1,3,1,1,p,7l,u,aw,o,19,2,6b,u,as,2,3,m,1b,2,69,w,ax,l,1d,1,68,x,ax,k,1d,1,1,1,65,x,ay,k,1d,3,65,w,b0,i,1f,3,2,2,60,v,b3,6,1,5,1i,8,60,s,d0,7,62,l,d5,6,63,n,d5,5,63,m,d7,3,63,n,bi,1,1o,3,63,i,bn,8,1b,2,1,5,65,1,1,f,bo,7,1a,6,67,1,1,j,bm,5,1b,5,68,1,1,g,2,1,bm,5,1a,5,68,2,1,g,bq,2,1a,5,m,1,5q,f,d1,8,6c,f,cz,7,6c,1,1,g,cy,7,6e,e,d0,8,6f,c,d1,7,6d,2,1,c,d2,5,6e,g,jl,h,jj,1,1,f,ji,h,jj,g,jk,f,7l,1,1,1,bw,f,jl,1,1,c,jn,c,jo,1,1,a,jq,a,i,4,j2,1,1,9,1,1,h,1,j8,1,1,3,1,4,jr,2,1,1,1,4,jq,2,1,2,2,5,js,1,3,5,1o,1,i4,1,1,9,1,1,1j,1,i6,1,1,2,8wj,1,1,3,jo,1,2,3,jr,1,2,4,2,1,jn,2,1,4,jt,4,jv,5,jq,1,2,6,1,1,69,a,2i,9,a,7,x,7,2,2,8o,1,2,5,69,1,3,c,1w,10,3,b,f,8,5,n,18,1,73,2,1,5,6c,k,1e,1o,3,7,3,1c,89,3,65,16,v,3h,1,4,85,4,5z,1j,i,3s,84,5,1,1,5,1,57,2,d,1m,h,42,1,2,2,3,7e,4,6,8,1,1,59,5,9,1o,f,4j,70,1,6,5,2,c,4d,1,x,8,1,1,3,1n,e,4o,78,2,2,b,3j,1,5,1,9,1,7,1,5,1,4,1,e,2,8,21,a,4x,6w,3,5,5,2,b,34,1,4,2,e,e,1,e,4,3,2,2,7,2a,6,4z,1,a,6p,8,2,d,2t,3,3,3,d,3s,6,5e,6g,6,1,8,2,c,2r,4e,7,5k,4x,7,1,2,1c,1,1,4,3,d,2q,4e,2,1,2,5k,4u,1,m,1,4,1,16,e,2k,1,2,4g,2,5o,4u,c,3,2,1,5,2,6,3,1,a,3,6,3,1,1,7,g,2,2,2g,4m,1,5j,3p,1,5,5,10,4,1,10,2,9,2,u,28,1,9,a4,3y,4,c,3,3,2,j,27,2a,1,b,a0,3a,3,d,8,5,f,5,2,l,22,1,1,2g,a1,2,1,34,1r,5,9,6,1x,2j,a0,30,4f,2a,ad,2p,5,1,4b,29,al,2l,2,1,2,6,3t,a,1,2a,ar,26,8,5,1,4,2,5,3u,2f,ax,6,1,1x,h,1,49,25,b1,5,1,25,3y,1,9,1m,b,g,b5,1,1,1,2,1n,2,d,41,5,5,i,4,y,a,j,az,1,3,1s,8,h,3x,k,4,3,2,x,f,d,5,8,al,24,5,l,41,i,2,u,g,m,1,1,1,a,ab,2r,45,j,1,9,4,c,i,t,ai,2w,43,7,3,f,6,b,a,s,aw,2d,50,1f,b8,2j,4x,1a,be,2g,4v,9,2,d,g,5,bh,2d,54,b,cf,19,b,h,5b,5,cl,1d,iz,19,j3,p,i,62u";

const TEXT = {
  aim: "Tap the globe to choose where it lands, set what is coming, and press Launch. Aimed at #P.",
  approach: "Something the size of #S: #L of #M at #V, coming in at #A degrees over #P.",
  burnup: "Too small to get through. It starts breaking up #Z up and is spent by #B: a streak, a flash, and nothing on the ground but dust. One this size arrives #F.",
  airburst: "It starts to break up #Z up, spreads out, and gives up everything in one go #B above the ground: #E, and no crater at all.",
  trees: "The blast flattens forest: nine trees in ten out to #T from the point underneath, and some as far as #U.",
  treesSome: "The blast takes down about a third of the trees out to #U.",
  highBurst: "It starts to break up #Z up and gives up everything #B above the ground: #E. That high, the blast is spent before it gets down: by these sums #P kilopascal at the ground, a rumble.",
  blast: "Timber houses come down out to #T. Windows go out to #G.",
  blastGlass: "Not enough left at the ground to knock a house down, but windows go out to #G.",
  blastNone: "By the time the blast reaches the ground it is #P kPa: heard, felt, and not much more.",
  ground: "It reaches the ground at #V, having lost #P of its speed to the air, and #E arrives all at once.",
  sea: "It hits the water at #V and punches a hole in the sea #D across. The water there is about #H deep, and the wall of water thrown up round the hole is #A high.",
  crater: "The hole it leaves is #D across and #H deep: #K.",
  craterSea: "It reaches the sea bed as well, and leaves a crater there #D across.",
  fire: "The fireball is #R across. Anything that can burn is alight out to #F.",
  noFire: "It was doing less than 15 km/s at the ground, so there is no fireball to speak of: this one is blast and thrown rock.",
  quake: "The ground shakes like a magnitude #M earthquake.",
  wave: "The wave is #A1 high 100 km out and #A2 at 1,000 km. The nearest coast is about #C away: it gets there in #T, about #W high. Treat the wave heights as the roughest numbers here.",
  extinction: "Now the rest of the planet. This is the size of hit that ended the dinosaurs: rock thrown out of the hole comes back down all over the world, and the dust and soot shut out the Sun.",
  done: "That is what the sums say. Something this energetic arrives #F. Tap the globe or press New Earth to go again.",
  doneQuiet: "Nothing reached the ground. Tap the globe or press New Earth to go again.",
  gzero: "#E, all at once. That is #B what it would take to pull the Earth apart for good.",
  fate_extinction: "A hit like this ends nearly everything alive. The oceans come through it, and not much else does.",
  fate_boiled: "Enough to boil the oceans: the sea turns to steam and the sea bed is left bare. Simulations put the smallest body that can do it at over 700 km across.",
  fate_melted: "Enough to melt the whole surface: no crust, no sea, a ball of glowing rock. That is #X per cent of what would take the planet apart. The giant impact thought to have made the Moon was a hit of this kind.",
  fateTail: "The Earth is still there. Nothing you would recognise is.",
  gone: "More than the planet's own gravity can hold: #X times the energy that binds the Earth together. The pieces leave at about #V and do not come back.",
  gone2: "That was the Earth. Press New Earth for another one."
};

const PLATE = { x: -80, y: -80, w: 160, d: 160, r: 2 };
const P = k.fitProjection([...k.boxCorners(PLATE, -0.8, 0), [-80, -80, -16], [80, 80, -16], [-80, 80, -16], [80, -80, -16], [-80, -80, 58], [80, 80, 58], [80, -80, 58], [-80, 80, 58]], W, H, { pad: 10, azimuth: -12, elevation: 24 });
const DATA = { W, H, P, PLATE };
Object.assign(DATA, { K, STUFF, EVENTS, TEXT, MASK_W, MASK_H, MASK_RLE });
const LIVE = `
${engineScript()}
const D = __DATA__;
const stage = document.querySelector(".mk-stage");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lightTheme = document.body.dataset.theme === "light";
const E = mk2(stage, D.P, { W: D.W, H: D.H, pivot: [0, 0, 0], plate: null, shadowBox: [-80, -80, -20, 80, 80, 60] });
const { box, cyl, prism, circle, lathe, tube, sphere, loft, roundPoly, rrect, tris } = E;
E.bindTools(stage);
const xbtn = stage.querySelector('[data-mk="xray"]');
const setX = (on) => { E.setXray(on); if (xbtn) xbtn.setAttribute("aria-pressed", String(on)); };
const sceneG = stage.querySelector('[data-part="scene"]');
const iso = (p) => E.project(p), depthOf = (p) => E.depthOf(p);
const shakeEls = [stage.querySelector(".mk-gl"), stage.querySelector(".mk-over")];
// a tap on the stage that isn't a drag or a press on the toolbar
const onTap = (fn) => { let d0 = null; stage.addEventListener("pointerdown", (ev) => { d0 = ev.target.closest(".mk-tools,button,a") ? null : [ev.clientX, ev.clientY]; }); stage.addEventListener("pointerup", (ev) => { if (d0 && Math.hypot(ev.clientX - d0[0], ev.clientY - d0[1]) < 6) fn(ev); d0 = null; }); };
// 3x4 matrix for a cached object turning about a vertical axis through (cx, cy)
const rotZ = (cx, cy, a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1, cx - c * cx + s * cy, cy - s * cx - c * cy, 0]; };
const mixHex = (a, b, t) => { const h = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)), A = h(a), B = h(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * Math.min(1, Math.max(0, t))).toString(16).padStart(2, "0")).join(""); };
const setShake = (x, y) => { const t = x || y ? "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)" : ""; for (const e of shakeEls) if (e.style.transform !== t) e.style.transform = t; };
// ===================== what an impact does, from the size, speed, angle and stuff of the thing and what it lands on =====================
const KE = D.K, PI = Math.PI;
const clampN = (x, a, b) => Math.min(b, Math.max(a, x)), lerpN = (a, b, t) => a + (b - a) * t, sstepN = (a, b, x) => { const t = clampN((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rhoAir = (z) => KE.ATM_RHO0 * Math.exp(-z / KE.ATM_H);
// kinetic energy with Einstein's correction, written so it stays accurate at ordinary speeds
const kinetic = (m, v) => { const b2 = Math.min(0.999999999, (v / KE.C_LIGHT) * (v / KE.C_LIGHT)), q = Math.sqrt(1 - b2); return (m * KE.C_LIGHT * KE.C_LIGHT * b2) / (q * (1 + q)); };
// peak overpressure (Pa) at ground distance r (m) from a burst of energy E (J) at height zb (m; 0 = on the ground)
function overpressure(E, zb, r) {
  const k = Math.cbrt(E / 4.184e12), r1 = Math.max(1, r / k), z1 = zb / k;
  if (z1 > 1) { const rm = z1 < 550 ? (550 * z1) / (1.2 * (550 - z1)) : Infinity; if (r1 < rm) return 3.14e11 * Math.pow(z1, -2.6) * Math.exp(-34.87 * Math.pow(z1, -1.73) * r1); const rx = 289 + 0.65 * z1; return ((KE.PX * rx) / (4 * r1)) * (1 + 3 * Math.pow(rx / r1, 1.3)); }
  return ((KE.PX * KE.RX) / (4 * r1)) * (1 + 3 * Math.pow(KE.RX / r1, 1.3));
}
const windOf = (p) => ((5 * p) / (7 * KE.P_ATM)) * KE.C0 / Math.sqrt(1 + (6 * p) / (7 * KE.P_ATM));
// furthest ground distance at which a decreasing function still reaches a level (0 if it never does)
function reach(f, level, rMax) { if (f(1) < level && f(rMax * 1e-4) < level) { let any = false; for (let r = 10; r < rMax; r *= 1.3) if (f(r) >= level) { any = true; break; } if (!any) return 0; } let lo = 0, hi = rMax; if (f(hi) >= level) return hi; for (let r = rMax; r > 1; r /= 1.15) { if (f(r) >= level) { lo = r; hi = r * 1.15; break; } } if (!lo) return 0; for (let i = 0; i < 40; i++) { const mid = 0.5 * (lo + hi); if (f(mid) >= level) lo = mid; else hi = mid; } return lo; }
// p: { L (m), v (m/s), ang (degrees from the horizontal), rho (kg/m3), land (bool), depth (m of water) }
function impact(p) {
  const L = p.L, v0 = Math.min(p.v, 0.999 * KE.C_LIGHT), s = Math.sin((clampN(p.ang, 5, 90) * PI) / 180), rho = p.rho, H = KE.ATM_H, CD = KE.CD_AIR;
  const m = (PI / 6) * rho * L * L * L, E0 = kinetic(m, v0), o = { L, v0, ang: p.ang, rho, m, E0, mt: E0 / KE.MT, land: !!p.land, depth: p.land ? 0 : p.depth };
  // ---- the air ----
  const Y = Math.pow(10, KE.Y_A + KE.Y_B * Math.sqrt(rho)), If = (4.07 * CD * H * Y) / (rho * L * v0 * v0 * s);
  o.strength = Y; o.zStar = -1; o.zBurst = -1; o.airburst = false; o.spread = L;
  if (If >= 1) o.vG = v0 * Math.exp((-3 * KE.ATM_RHO0 * CD * H) / (4 * rho * L * s));
  else {
    const zs = Math.max(0, -H * (Math.log(Y / (KE.ATM_RHO0 * v0 * v0)) + 1.308 - 0.314 * If - 1.303 * Math.sqrt(1 - If))), ra = rhoAir(zs), vs = v0 * Math.exp((-3 * ra * CD * H) / (4 * rho * L * s));
    const l = L * s * Math.sqrt(rho / (CD * ra)), zb = zs - 2 * H * Math.log(1 + (l / (2 * H)) * Math.sqrt(KE.PANCAKE * KE.PANCAKE - 1));
    const L2 = (z) => L * L * (1 + Math.pow(((2 * H) / l) * (Math.exp((zs - z) / (2 * H)) - 1), 2));
    const vAt = (ze) => { let I = 0; const n = 400, dz = (zs - ze) / n; for (let i = 0; i < n; i++) { const z = ze + (i + 0.5) * dz; I += Math.exp((zs - z) / H) * L2(z) * dz; } return vs * Math.exp(((-0.75 * CD * ra) / (rho * L * L * L * s)) * I); };
    o.zStar = zs; o.vStar = vs;
    if (zb > 0) { o.airburst = true; o.zBurst = zb; o.vBurst = vAt(zb); o.vG = 0; o.spread = L * KE.PANCAKE; }
    else { o.vG = vAt(0); o.spread = Math.sqrt(L2(0)); }
  }
  o.Eg = o.airburst ? 0 : kinetic(m, o.vG);
  const Eb = o.airburst ? E0 : o.Eg, zb = o.airburst ? o.zBurst : 0; o.Eblast = Eb;
  // ---- the ground or the sea ----
  o.crater = null; o.sea = null;
  if (!o.airburst) {
    const cr = (coef, rt, vv) => coef * Math.cbrt(rho / rt) * Math.pow(L, 0.78) * Math.pow(vv, 0.44) * Math.pow(KE.G, -0.22) * Math.cbrt(s);
    const shape = (Dtc) => { const dtc = Dtc / 2.828; if (Dtc < KE.SIMPLE_MAX) { const Dfr = 1.25 * Dtc, hfr = (0.07 * Math.pow(Dtc, 4)) / Math.pow(Dfr, 3), Vbr = 0.032 * Dfr * Dfr * Dfr, tbr = (2.8 * Vbr * (dtc + hfr)) / (dtc * Dfr * Dfr); return { Dtc, dtc, Dfr, depth: dtc + hfr - tbr, rim: hfr, complex: false }; } const Dfr = (1.17 * Math.pow(Dtc / 1000, 1.13)) / Math.pow(KE.D_COMPLEX / 1000, 0.13) * 1000; return { Dtc, dtc, Dfr, depth: 294 * Math.pow(Dfr / 1000, 0.301), rim: (0.07 * Math.pow(Dtc, 4)) / Math.pow(Dfr, 3), complex: true }; };
    if (o.land) o.crater = shape(cr(KE.CR_LAND, KE.RHO_ROCK, o.vG));
    else {
      const Hs = o.depth, Dw = cr(KE.CR_WATER, KE.RHO_WATER, o.vG), vsf = o.vG * Math.exp((-3 * KE.RHO_WATER * KE.CD_WATER * Hs) / (2 * rho * L * s)), sea = { Dw, dw: Dw / 2.828, vSeabed: vsf, depth: Hs };
      const Dsf = cr(KE.CR_LAND, KE.RHO_SEABED, vsf); if (Dsf > 30 && vsf > 100) o.crater = shape(Dsf);
      sea.rimA = Math.min(Dw / 14.1, Hs); sea.rimR = 0.75 * Dw; sea.colA = Hs > 2 * L ? 0.06 * Math.min(sea.dw, Hs) : 0; sea.colR = 2.5 * Dw; sea.q = 3 * Math.exp((-0.8 * L) / Hs);
      sea.wave = (r) => Math.max(r > sea.rimR ? (sea.rimA * sea.rimR) / r : sea.rimA, sea.colA > 0 ? (r > sea.colR ? sea.colA * Math.pow(sea.colR / r, sea.q) : 0) : 0);
      sea.speed = Math.sqrt(1.56 * Dw * Math.tanh((6.28 * Hs) / Dw));
      o.sea = sea;
    }
  }
  // ---- light and heat: only from a body that reaches the surface faster than 15 km/s ----
  o.fireball = 0; o.burn = [];
  if (!o.airburst && o.vG > KE.V_FIREBALL) { o.fireball = KE.FIREBALL * Math.cbrt(o.Eg); const sc = Math.pow(o.Eg / KE.MT, 1 / 6); const seen = (r) => { const h = (1 - Math.cos(Math.min(PI, r / KE.R_EARTH))) * KE.R_EARTH; if (h >= o.fireball) return 0; const g = Math.acos(h / o.fireball); return (2 / PI) * (g - Math.sin(g) * Math.cos(g)); }; o.heat = (r) => ((KE.LUM * o.Eg) / (2 * PI * r * r)) * seen(r); for (const [name, phi] of KE.IGNITE) o.burn.push({ name, r: reach(o.heat, phi * sc, PI * KE.R_EARTH) }); }
  o.rFire = o.burn.length ? o.burn[4].r : 0;        // trees
  // ---- the blast ----
  o.press = (r) => (Eb > 0 ? overpressure(Eb, zb, r) : 0); o.blast = KE.BLAST.map(([name, pp]) => ({ name, p: pp, r: reach(o.press, pp, PI * KE.R_EARTH) }));
  o.pZero = o.press(1); o.rGlass = o.blast[4].r; o.rTimber = o.blast[3].r; o.rBrick = o.blast[2].r;
  { let pt = 100; for (let i = 0; i < 60; i++) { const w = windOf(pt); if (w >= KE.WIND_TREES) break; pt *= 1.12; } o.rTrees = reach(o.press, pt, PI * KE.R_EARTH); }
  // ---- the shake, and how often ----
  { const Es = o.sea ? kinetic(m, o.sea.vSeabed) : o.Eg; o.quake = Es > 1 ? KE.SEIS_A * Math.log10(Es) - KE.SEIS_B : -9; } o.every = KE.RECUR_A * Math.pow(o.mt, KE.RECUR_B);
  o.ejecta = (r) => (o.crater && o.land ? Math.pow(o.crater.Dtc, 4) / (112 * r * r * r) : 0);
  // ---- the planet ----
  o.fate = E0 >= KE.E_BIND ? "gone" : E0 >= KE.E_MELT ? "melted" : E0 >= KE.E_OCEANS ? "boiled" : E0 >= KE.E_KT_EXTINCT ? "extinction" : "local";
  return o;
}

// ===================== the stage: a globe to aim at, and a block of ground or sea to watch it land on =====================
const KK = D.K, RG = 56, BW = 80, DEG = Math.PI / 180;
const cfg = { L: 55, v: 15300, ang: 45, stuff: 1, lat: 48, lon: 12 };
let ZOFF = 16, scene = "globe", run = null, now = 0, simRate = 1, lastShot = "", shakeA = 0;
const say = (t) => { if (t !== lastShot) { lastShot = t; document.querySelector("#shot").textContent = t; } };
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rnd = mulberry(2013), rn = () => rnd();
const hash1 = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const hash2 = (a, b) => hash1(a * 1.37 + b * 71.93 + 0.11);
const vnoise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy); return lerpN(lerpN(hash2(xi, yi), hash2(xi + 1, yi), u), lerpN(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), w); };
// ---- land and sea ----
const MASK_W = D.MASK_W, MASK_H = D.MASK_H, MASK_RLE = D.MASK_RLE;
const MASK = (() => { const m = new Uint8Array(MASK_W * MASK_H); let i = 0, v = 0; for (const s of MASK_RLE.split(",")) { const n = parseInt(s, 36); if (v) m.fill(1, i, i + n); i += n; v = 1 - v; } return m; })();
const isLand = (lat, lon) => { const j = clamp(Math.floor((90 - lat) * (MASK_H / 180)), 0, MASK_H - 1), i = ((Math.floor((lon + 180) * (MASK_W / 360)) % MASK_W) + MASK_W) % MASK_W; return MASK[j * MASK_W + i] === 1; };
// where you get to from (lat, lon) going d metres on bearing b (radians, clockwise from north)
const walk = (lat, lon, b, d) => { const a = d / KK.R_EARTH, f = lat * DEG, l = lon * DEG, f2 = Math.asin(clamp(Math.sin(f) * Math.cos(a) + Math.cos(f) * Math.sin(a) * Math.cos(b), -1, 1)), l2 = l + Math.atan2(Math.sin(b) * Math.sin(a) * Math.cos(f), Math.cos(a) - Math.sin(f) * Math.sin(f2)); return [f2 / DEG, ((l2 / DEG + 540) % 360) - 180]; };
// how far to the nearest coast (m): the first ring of sample points on which the map changes from what is under the target
const coastDist = (lat, lon) => { const here = isLand(lat, lon); for (let d = 30e3; d < 6000e3; d *= 1.18) for (let k = 0; k < 24; k++) { const q = walk(lat, lon, (k / 24) * 6.2832, d); if (isLand(q[0], q[1]) !== here) return d; } return 6000e3; };
// the sea is not one depth, and there is no chart in here: open ocean at the mean depth, shelving towards the coast. A guess, and labelled as one.
const seaDepth = (lat, lon) => { const c = coastDist(lat, lon); return Math.round(lerpN(150, KK.OCEAN_DEPTH, sstepN(20e3, 420e3, c))); };
const placeName = (lat, lon, land) => {
  const B = (a0, a1, o0, o1) => lat >= a0 && lat <= a1 && lon >= o0 && lon <= o1;
  if (land) {
    if (lat < -60) return "Antarctica";
    if (lat > 59 && lon > -55 - (lat - 60) * 0.75 && lon < (lat > 70 ? -11 : -25)) return "Greenland";
    if (B(-56, 13, -82, -34)) return "South America";
    if (B(7, 84, -170, -52)) return "North America";
    if (B(-36, 38, -19, 52) && !(lat > 30 && lon > 35)) return "Africa";
    if (B(-48, -9, 110, 180)) return "Australia or its neighbours";
    if (B(35, 72, -12, 45) && !(lat < 42 && lon > 26)) return "Europe";
    if (B(-11, 82, 25, 180) || lon < -168) return "Asia";
    return "an island";
  }
  if (lat > 66) return "the Arctic Ocean";
  if (lat < -58) return "the Southern Ocean";
  if (B(30, 46, -6, 36) && !(lat > 40.5 && lon > 27)) return "the Mediterranean";
  if (B(8, 31, -98, -60)) return "the Caribbean or the Gulf of Mexico";
  if (lon > -70 && lon < 20) return lat > 0 ? "the North Atlantic" : "the South Atlantic";
  if (lon >= 20 && lon < 147 && lat < 30 && (lon < 100 || lat < -8)) return "the Indian Ocean";
  if (lon >= 20 && lon < 100) return "an inland sea";
  return lat > 0 ? "the North Pacific" : "the South Pacific";
};
const fmtLL = (lat, lon) => Math.abs(lat).toFixed(0) + "°" + (lat >= 0 ? "N" : "S") + " " + Math.abs(lon).toFixed(0) + "°" + (lon >= 0 ? "E" : "W");
// ---- the globe's own geometry. North is up the stage's z; y is turned over so that east comes out on the right ----
const g2x = (lat, lon, r) => { const c = Math.cos(lat * DEG); return [r * c * Math.cos(lon * DEG), -r * c * Math.sin(lon * DEG), r * Math.sin(lat * DEG)]; };
const x2g = (p) => { const r = Math.hypot(p[0], p[1], p[2]); return [Math.asin(clamp(p[2] / r, -1, 1)) / DEG, Math.atan2(-p[1], p[0]) / DEG]; };
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], vmul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], vlen = (a) => Math.hypot(a[0], a[1], a[2]), vnorm = (a) => vmul(a, 1 / (vlen(a) || 1));
// the frame at a place on the globe: up, east, north (unit vectors on the stage)
const frameAt = (lat, lon) => { const up = vnorm(g2x(lat, lon, 1)), e = vnorm(vsub(g2x(lat, lon + 0.5, 1), g2x(lat, lon - 0.5, 1))), n = vcross(e, up); return { up, e, n: vdot(n, [0, 0, 1]) >= 0 ? n : vmul(n, -1) }; };
// a point at ground distance a (radians) on bearing b round a centre frame f
const around = (f, a, b, r) => { const h = vadd(vmul(f.n, Math.cos(b)), vmul(f.e, Math.sin(b))); return vmul(vadd(vmul(f.up, Math.cos(a)), vmul(h, Math.sin(a))), r); };
// where a tap on the stage meets the globe, as [lat, lon], or null
function pickGlobe(ev) {
  const r = stage.getBoundingClientRect(), sx = ((ev.clientX - r.left) / r.width) * D.W, sy = ((ev.clientY - r.top) / r.height) * D.H, c = E.cam(), X = (sx - c.ox) / c.k, Y = -(sy - c.oy) / c.k;
  const p0 = vsub(vadd(vmul(c.r, X), vmul(c.u, Y)), [0, 0, ZOFF]), b = vdot(p0, c.t), q = vdot(p0, p0) - RG * RG, disc = b * b - q; if (disc < 0) return null;
  return x2g(vadd(p0, vmul(c.t, -b + Math.sqrt(disc))));
}
// ---- sizes and speeds as people say them ----
const fmtLen = (m) => (m < 1 ? (m * 100).toFixed(0) + " cm" : m < 10 ? m.toFixed(1) + " m" : m < 1000 ? Math.round(m) + " m" : m < 1e4 ? (m / 1000).toFixed(1) + " km" : Math.round(m / 1000).toLocaleString("en-AU") + " km");
const fmtDist = (m) => (m < 950 ? Math.round(m / 10) * 10 + " m" : m < 9500 ? (m / 1000).toFixed(1) + " km" : m < 95e3 ? Math.round(m / 1000) + " km" : (Math.round(m / 1e4) * 10).toLocaleString("en-AU") + " km");
const fmtH = (m) => (m < 0.1 ? "under 10 cm" : m < 1 ? Math.round(m * 100) + " cm" : m < 10 ? m.toFixed(1) + " m" : m < 1000 ? Math.round(m) + " m" : fmtDist(m));
const fmtV = (v) => (v < 1e6 ? (v / 1000).toFixed(v < 1e5 ? 1 : 0) + " km/s" : v < 0.1 * KK.C_LIGHT ? Math.round(v / 1000).toLocaleString("en-AU") + " km/s" : (v / KK.C_LIGHT).toFixed(2) + " c");
const fmtE = (j) => { const mt = j / KK.MT; if (mt < 1e-3) return (mt * 1e6).toFixed(mt < 1e-5 ? 1 : 0) + " tonnes of TNT"; if (mt < 1) return Math.round(mt * 1000) + " kilotons"; if (mt < 1000) return mt.toFixed(mt < 10 ? 1 : 0) + " megatons"; if (mt < 1e6) return (mt / 1000).toFixed(mt < 1e4 ? 1 : 0) + " thousand megatons"; if (mt < 1e9) return (mt / 1e6).toFixed(mt < 1e7 ? 1 : 0) + " million megatons"; if (mt < 1e12) return (mt / 1e9).toFixed(mt < 1e10 ? 1 : 0) + " billion megatons"; const e = Math.floor(Math.log10(mt)); return (mt / Math.pow(10, e)).toFixed(1) + " × 10^" + e + " megatons"; };
const fmtEvery = (y) => (y < 1 / 52 ? "several times a week" : y < 0.2 ? "about every " + Math.max(1, Math.round(y * 52)) + " weeks" : y < 1.5 ? "about once a year" : y < 1000 ? "about every " + (y < 20 ? Math.round(y) : Math.round(y / 10) * 10) + " years" : y < 1e6 ? "about every " + Math.round(y / 1000).toLocaleString("en-AU") + " thousand years" : y < 4.5e9 ? "about every " + (y / 1e6).toFixed(y < 1e7 ? 1 : 0) + " million years" : "less often than the Earth is old");
const sizeLike = (m) => (m < 2 ? "a boulder" : m < 8 ? "a car" : m < 30 ? "a house" : m < 120 ? "an office block" : m < 600 ? "a stadium" : m < 3000 ? "a small town" : m < 2e4 ? "a mountain" : m < 1.5e5 ? "a city and everything round it" : m < 1.2e6 ? "a country" : m < 4e6 ? "the Moon, near enough" : m < 9e6 ? "Mars, near enough" : "another Earth");

// ===================== the Earth as something to look at, and to break =====================
const inBox = (lat, lon, a0, a1, o0, o1) => lat >= a0 && lat <= a1 && lon >= o0 && lon <= o1;
const DESERTS = [[15, 31, -16, 34], [14, 32, 35, 58], [28, 45, 50, 75], [37, 46, 88, 110], [-31, -19, 117, 146], [-28, -18, 13, 25], [24, 36, -116, -102], [-30, -18, -71, -68]];
// colour of the ground at a place. st: 0 as it is, 1 oceans gone (sea bed showing)
function earthCol(lat, lon, st) {
  const land = isLand(lat, lon), cl = Math.cos(lat * DEG), px = cl * Math.cos(lon * DEG), py = cl * Math.sin(lon * DEG), pz = Math.sin(lat * DEG), n = vnoise(px * 7 + 40 + pz * 3, py * 7 + 40 - pz * 2), n2 = vnoise(px * 26 + 9 * pz + 60, py * 26 + 13 * pz + 60);
  if (!land) {
    if (st >= 1) return mixHex("#6b5a48", "#8a7860", n);
    if (lat > 76 + 5 * n || lat < -66 - 4 * n) return mixHex("#e6eef3", "#d3e1ea", n2);
    const coast = isLand(lat + 1.2, lon) || isLand(lat - 1.2, lon) || isLand(lat, lon + 1.5) || isLand(lat, lon - 1.5);
    return coast ? mixHex("#1f6aa3", "#2a7fb8", n2) : mixHex("#0f3566", "#164a85", n);
  }
  if (lat < -62 || lat > 79 || (inBox(lat, lon, 60, 84, -73, -12) && n > 0.18)) return mixHex("#eef2f5", "#dbe4ea", n2);
  if (lat > 66 + 4 * n) return mixHex("#8d9779", "#c9cfc2", n);
  const dj = (n - 0.5) * 7, dk = (n2 - 0.5) * 5; for (const d of DESERTS) if (inBox(lat + dj, lon + dk, d[0], d[1], d[2], d[3])) return mixHex("#cfae74", "#b8905a", n2);
  const a = Math.abs(lat); return a < 14 ? mixHex("#2c6a34", "#3d8040", n2) : a < 36 ? mixHex("#5d8a3e", "#8a9a52", n) : a < 56 ? mixHex("#4c7c3a", "#6f8f4a", n2) : mixHex("#56705a", "#7d8a5a", n);
}
function globeParts(st) {
  const rings = [], vcol = [], NLAT = 120, NLON = 240;
  for (let j = 0; j <= NLAT; j++) { const lat = 90 - (j / NLAT) * 180, ring = [], cols = [], la = clamp(lat, -89.5, 89.5); for (let i = 0; i < NLON; i++) { const lon = -180 + (i / NLON) * 360; ring.push(g2x(lat, lon, RG)); cols.push(earthCol(la, lon, st)); } rings.push(ring); vcol.push(cols); }
  return [loft(rings, "#164a85", { vcol, crease: 0.2, mat: "satin", rough: 0.6 })];
}
// a cap on the globe round frame f, out to angle a (radians), lifted to radius r. col(k, i) gives the colour at ring fraction k
function capParts(f, a, r, col, o) {
  a = Math.min(a, Math.PI * 0.999); const NR = Math.max(8, Math.ceil(a / 0.075)), NS = a > 0.5 ? 72 : 40, rings = [], vcol = [];
  for (let k = 0; k <= NR; k++) { const ak = Math.max(0.0005, (a * k) / NR), ring = [], cols = []; for (let i = 0; i < NS; i++) { ring.push(around(f, ak, -(i / NS) * 6.2832, r)); cols.push(typeof col === "function" ? col(k / NR, i) : col); } rings.push(ring); vcol.push(cols); }
  return loft(rings, typeof col === "function" ? "#888888" : col, { vcol, crease: 0.2, ...o });
}
// a line on the globe at ground distance a (radians) from f; keep(lat, lon) can drop parts of it (a wave only runs on water)
function ringParts(f, a, r, col, thick, keep, o) {
  const N = 96, out = []; let run2 = [];
  const flush = () => { if (run2.length > 1) out.push(tube(run2, thick, col, { seg: 5, mat: "matte", ...o })); run2 = []; };
  for (let i = 0; i <= N; i++) { const p = around(f, a, (i / N) * 6.2832, r); if (keep) { const g = x2g(p); if (!keep(g[0], g[1])) { flush(); continue; } } run2.push(p); }
  flush(); return out;
}
// ---- the thing that hits it: a lump, cached once per kind and moved about ----
function rockParts(kind) {
  const rings = [], vcol = [], NR = 9, NS = 14, pal = kind === 0 ? ["#dcecf5", "#b9d4e4"] : kind === 2 ? ["#5a5e68", "#3d4048"] : ["#7a6f63", "#584f47"];
  for (let j = 0; j <= NR; j++) { const th = (j / NR) * Math.PI, ring = [], cols = []; for (let i = 0; i < NS; i++) { const ph = (i / NS) * 6.2832, rr = 0.78 + 0.34 * vnoise(Math.cos(ph) * 1.6 + 5 + kind, th * 1.9 + Math.sin(ph) * 1.6) + 0.08 * hash2(i, j), sn = Math.max(0.02, Math.sin(th)); ring.push([rr * sn * Math.cos(ph) * 1.15, rr * sn * Math.sin(ph) * 0.92, rr * Math.cos(th) * 0.85]); cols.push(hash2(i * 3, j * 5 + kind) > 0.5 ? pal[0] : pal[1]); } rings.push(ring); vcol.push(cols); }
  return [loft(rings, pal[0], { vcol, crease: 0.9, mat: kind === 2 ? "iron" : "matte" })];
}
const rockObj = (p, r, spin, kind) => { const c = Math.cos(spin), s = Math.sin(spin), c2 = Math.cos(spin * 0.6), s2 = Math.sin(spin * 0.6); return { cache: "rock" + kind, rev: 0, m: [r * c, -r * s * c2, r * s * s2, r * s, r * c * c2, -r * c * s2, 0, r * s2, r * c2, p[0], p[1], p[2]], parts: () => rockParts(kind) }; };
// ---- the Earth in pieces ----
let FRAGS = null;
function buildFragments() {
  const t = (1 + Math.sqrt(5)) / 2, V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(vnorm);
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map((f) => f.map((i) => V[i]));
  const split = (fs) => fs.flatMap(([a, b, c]) => { const ab = vnorm(vadd(a, b)), bc = vnorm(vadd(b, c)), ca = vnorm(vadd(c, a)); return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]; });
  F = split(F); const RI = RG * 0.52;
  FRAGS = F.map(([a, b, c], n) => {
    const cdir = vnorm(vadd(vadd(a, b), c)), c0 = vmul(cdir, RG * 0.78), loc = (p) => vsub(p, c0), small = split(split(split([[a, b, c]]))), land = [], sea = [], ice = [];
    for (const [p, q, r] of small) { const g = x2g(vadd(vadd(p, q), r)), col = earthCol(clamp(g[0], -89, 89), g[1], 0), tri = [loc(vmul(p, RG)), loc(vmul(q, RG)), loc(vmul(r, RG))]; (isLand(g[0], g[1]) ? (col.charAt(1) === "e" || col.charAt(1) === "d" ? ice : land) : sea).push(tri); }
    const side = [], inner = [loc(vmul(a, RI)), loc(vmul(b, RI)), loc(vmul(c, RI))]; for (const [p, q] of [[a, b], [b, c], [c, a]]) { side.push([loc(vmul(p, RG)), loc(vmul(q, RG)), loc(vmul(q, RI))], [loc(vmul(p, RG)), loc(vmul(q, RI)), loc(vmul(p, RI))]); }
    const parts = []; if (sea.length) parts.push(tris(sea, "#164a85", { mat: "satin" })); if (land.length) parts.push(tris(land, "#4f7f3a", { mat: "matte" })); if (ice.length) parts.push(tris(ice, "#e6edf2", { mat: "matte" }));
    parts.push(tris(side, "#b23c12", { flat: true, emit: ["#ff5a14", 0.1], mat: "matte" }), tris([inner], "#f0903a", { flat: true, emit: ["#ff9a3a", 0.22], mat: "matte" }));
    return { parts, c0, dir: cdir, ax: vnorm([hash1(n * 3.1) - 0.5, hash1(n * 5.7) - 0.5, hash1(n * 9.3) - 0.5]), w: (hash1(n * 2.3) - 0.5) * 2.4, k: 0.55 + 0.9 * hash1(n * 7.7) };
  });
}
// a piece of it, d stage units out from where it started and turned by angle th about its own axis
function fragObj(fr, n, pos, th) {
  const [x, y, z] = fr.ax, c = Math.cos(th), s = Math.sin(th), C = 1 - c;
  return { cache: "frag" + n, rev: 0, m: [c + x * x * C, x * y * C - z * s, x * z * C + y * s, y * x * C + z * s, c + y * y * C, y * z * C - x * s, z * x * C - y * s, z * y * C + x * s, c + z * z * C, pos[0], pos[1], pos[2]], parts: fr.parts };
}

// ===================== ground zero: a block of country or of sea, to a scale that fits what is about to happen to it =====================
const NGX = 56, SLAB_C = "#4a3d30", SOIL_C = "#6b5540";
const baseZ = (x, y) => 0.9 * (vnoise(x * 0.045 + 7, y * 0.045 + 3) - 0.5) + 0.35 * (vnoise(x * 0.17, y * 0.17) - 0.5);
// shape of the hole (metres, negative down) at distance r (m) from the middle. c: 0 to 1 while it is being dug, 1 to 2 while it settles; e: how much of the thrown rock has landed
function craterZ(r, cr, c, e) {
  if (!cr || c <= 0) return 0;
  const g = Math.pow(Math.min(1, c), 0.35), s = sstepN(1, 2, c), R = lerpN((cr.Dtc / 2) * g, cr.Dfr / 2, s), depth = lerpN(cr.dtc * g, cr.depth, s), rimH = lerpN((cr.Dtc / 14.1) * g, cr.rim, s), x = r / R;
  let z = 0;
  if (x < 1) { const bowl = 1 - x * x; z = -depth * (cr.complex ? Math.min(1, bowl * (1 + 2.2 * s)) : bowl); if (cr.complex) z += s * 0.3 * depth * Math.exp(-Math.pow(x / 0.14, 2)); }
  z += rimH * Math.exp(-Math.pow((x - 1) / 0.22, 2)) * (x > 1 ? 1 : Math.pow(x, 4));
  if (x > 1) z += Math.min(rimH, Math.pow(cr.Dtc, 4) / (112 * r * r * r)) * e;
  return z;
}
const craterR = (cr, c) => (!cr || c <= 0 ? 0 : lerpN((cr.Dtc / 2) * Math.pow(Math.min(1, c), 0.35), cr.Dfr / 2, sstepN(1, 2, c)));
const groundZ = (x, y, R) => baseZ(x, y) + (R.o.crater && R.land ? craterZ(Math.hypot(x, y) * R.sc, R.o.crater, R.cProg, R.eProg) / R.sc : 0);
function terrainParts(R) {
  const o = R.o, cr = R.land ? o.crater : null, sc = R.sc, rings = [], vcol = [], T = R.slab, Rc = craterR(cr, R.cProg), burnR = o.rFire, fbR = o.fireball, bk = R.burnK;
  for (let j = 0; j <= NGX; j++) {
    const y = -BW + (j / NGX) * 2 * BW, ring = [], cols = [];
    for (let i = 0; i <= NGX; i++) {
      const x = -BW + (i / NGX) * 2 * BW, r = Math.hypot(x, y) * sc, n = vnoise(x * 0.09 + 11, y * 0.09 + 5), n2 = vnoise(x * 0.31, y * 0.31);
      let z = baseZ(x, y), col = n > 0.56 ? mixHex("#35622f", "#44733a", n2) : n > 0.4 ? mixHex("#6d8f45", "#84a052", n2) : mixHex("#a39f5c", "#8f9a4e", n2);
      if (bk > 0 && burnR > 0 && r < burnR) col = mixHex(col, n2 > 0.35 ? "#1d1a17" : "#3a2c20", bk * (r < fbR ? 1 : 0.55 + 0.4 * n2));
      if (cr && R.cProg > 0) { z += craterZ(r, cr, R.cProg, R.eProg) / sc; if (r < Rc * 1.03) col = mixHex("#6e6257", "#8d7d6c", n2); else if (r < Rc * 3.2 && R.eProg > 0) col = mixHex(col, "#a8987f", R.eProg * clamp(1.5 - r / (Rc * 2.2), 0, 1)); }
      ring.push([x, y, z]); cols.push(col);
    }
    const zr = ring[NGX][2], zl = ring[0][2]; ring.push([BW, y, zr - 0.7]); cols.push(SOIL_C);
    for (let i = NGX; i >= 0; i--) { ring.push([-BW + (i / NGX) * 2 * BW, y, -T]); cols.push(SLAB_C); }
    ring.push([-BW, y, zl - 0.7]); cols.push(SOIL_C);
    rings.push(ring); vcol.push(cols);
  }
  return [loft(rings, SOIL_C, { vcol, cap: SOIL_C, crease: 0.6, mat: "matte" })];
}
// ---- the things standing on it. Not to scale with the block: they are there so you can see what burns and what falls ----
const TREE_OK = () => [lathe([[0, 0], [0.07, 0], [0.07, 0.26], [0.34, 0.26], [0.2, 0.55], [0.26, 0.55], [0, 1]], "#2f5f2c", { c: [0, 0, 0], axis: "z", seg: 6, mat: "matte" })];
const TREE_FIRE = () => [lathe([[0, 0], [0.07, 0], [0.07, 0.26], [0.34, 0.26], [0.2, 0.55], [0.26, 0.55], [0, 1]], "#ff8a1f", { c: [0, 0, 0], axis: "z", seg: 6, mat: "matte", emit: ["#ff7a12", 1.5] })];
const TREE_DEAD = () => [lathe([[0, 0], [0.06, 0], [0.05, 0.5], [0.1, 0.55], [0, 0.95]], "#1b1815", { c: [0, 0, 0], axis: "z", seg: 5, mat: "matte" })];
const BLD = [
  { key: "house", w: 2.3, d: 2.0, h: 1.6, col: "#e8dcc4", roof: "#a4523a", stand: 3 },      // timber: index into the blast table of what brings it down
  { key: "block", w: 3.0, d: 3.0, h: 4.0, col: "#b06a4e", roof: "#6d6a66", stand: 2 },      // brick
  { key: "tower", w: 2.5, d: 2.5, h: 9.5, col: "#7f93a8", roof: "#4f5b68", stand: 1 }       // steel frame
];
const bldParts = (b, st) => st === 2 ? [box(-b.w * 0.6, b.w * 0.6, -b.d * 0.6, b.d * 0.6, 0, 0.22 + b.h * 0.05, "#5b534b", { mat: "concrete", bevel: 0.05 }), box(-b.w * 0.3, b.w * 0.2, -b.d * 0.2, b.d * 0.35, 0.2, 0.45 + b.h * 0.06, "#6b6259", { mat: "concrete", bevel: 0.05 })]
  : [box(-b.w / 2, b.w / 2, -b.d / 2, b.d / 2, 0, b.h, st === 1 ? "#ff8a2a" : b.col, { mat: "matte", bevel: 0.06, cap: st === 1 ? "#ffb347" : b.roof, ...(st === 1 ? { emit: ["#ff7a12", 1.3] } : {}) })];
function makeTokens(R) {
  const rr = mulberry(77), trees = [], blds = [];
  for (let n = 0; n < 2600 && trees.length < 300; n++) { const x = (rr() - 0.5) * 2 * (BW - 3), y = (rr() - 0.5) * 2 * (BW - 3); if (vnoise(x * 0.09 + 11, y * 0.09 + 5) < 0.5 + 0.2 * rr()) continue; trees.push({ x, y, h: 2.6 + rr() * 2.2, r: Math.hypot(x, y), k: rr(), st: 0, t: 0 }); }
  const put = (cx, cy, spread, type, n) => { for (let i = 0; i < n; i++) { const a = rr() * 6.283, q = Math.sqrt(rr()) * spread, x = cx + Math.cos(a) * q, y = cy + Math.sin(a) * q; if (Math.abs(x) > BW - 3 || Math.abs(y) > BW - 3 || blds.some((b) => Math.hypot(b.x - x, b.y - y) < 3.9)) continue; blds.push({ x, y, type, rot: Math.floor(rr() * 4) * 1.5708 + (rr() - 0.5) * 0.3, r: Math.hypot(x, y), k: rr(), st: 0, t: 0 }); } };
  put(-40, 34, 6, 2, 4); put(-40, 34, 14, 1, 12); put(-40, 34, 24, 0, 26); put(30, -22, 11, 0, 12); put(30, -22, 5, 1, 3); put(52, 48, 8, 0, 6); put(-20, -52, 8, 0, 6); put(8, 16, 6, 0, 4);
  R.trees = trees.filter((t) => !blds.some((b) => Math.hypot(b.x - t.x, b.y - t.y) < 3.2)); R.blds = blds;
}
// what has happened to each thing by sim time t (s after the burst or the hit)
function tokenStep(R, dtWall) {
  const o = R.o, sc = R.sc, t = R.t, Rc = craterR(R.land ? o.crater : null, R.cProg) * 1.5, zb = o.airburst ? o.zBurst : 0, front = t > 0 ? Math.sqrt(Math.max(0, Math.pow(KK.C0 * t, 2) - zb * zb)) : -1, rWind40 = R.rWind40;
  for (const q of R.trees) {
    const r = q.r * sc; if (q.st === 4) continue; q.t += dtWall;
    if (t >= 0 && (r < Rc || (o.fireball > 0 && r < o.fireball * 0.9))) { q.st = 4; continue; }
    if (q.st === 0 && t >= 0 && o.rFire > 0 && r < o.rFire * (0.85 + 0.3 * q.k)) { q.st = 1; q.t = 0; }
    if (q.st === 1 && q.t > 5 + q.k * 6) { q.st = 2; q.t = 0; }
    if (q.st < 3 && front > r && (r < o.rTrees || (r < rWind40 && q.k < 0.3))) { q.burnt = q.st > 0; q.st = 3; q.t = 0; }
  }
  for (const b of R.blds) {
    const r = b.r * sc, B = BLD[b.type]; if (b.st === 4) continue; b.t += dtWall;
    if (t >= 0 && (r < Rc || (o.fireball > 0 && r < o.fireball * 0.9))) { b.st = 4; continue; }
    if (b.st === 0 && t >= 0 && b.type === 0 && o.burn.length && r < o.burn[1].r) { b.st = 1; b.t = 0; }
    if (b.st < 2 && front > r && r < o.blast[B.stand].r) { b.st = 2; b.t = 0; R.fell = (R.fell || 0) + 1; }
    if (b.st === 1 && b.t > 9) { b.st = 2; b.t = 0; }
  }
}
function tokenObjs(R, out) {
  for (const q of R.trees) {
    if (q.st === 4) continue; const z = groundZ(q.x, q.y, R), h = q.h;
    if (q.st === 3) { const d = q.r > 0.01 ? [q.x / q.r, q.y / q.r] : [1, 0], f = Math.min(1, q.t * 2.5), a = f * 1.5, ca = Math.cos(a), sa = Math.sin(a); out.push({ cache: q.burnt ? "treeD" : "treeG", rev: 0, m: [-d[1] * h, d[0] * ca * h, d[0] * sa * h, d[0] * h, d[1] * ca * h, d[1] * sa * h, 0, -sa * h, ca * h, q.x, q.y, z + 0.08], parts: q.burnt ? TREE_DEAD : TREE_OK }); continue; }
    out.push({ cache: q.st === 1 ? "treeF" : q.st === 2 ? "treeD" : "treeG", rev: 0, m: [h, 0, 0, 0, h, 0, 0, 0, h, q.x, q.y, z], parts: q.st === 1 ? TREE_FIRE : q.st === 2 ? TREE_DEAD : TREE_OK });
  }
  for (const b of R.blds) { if (b.st === 4) continue; const B = BLD[b.type], c = Math.cos(b.rot), s = Math.sin(b.rot), z = groundZ(b.x, b.y, R), st = b.st; out.push({ cache: B.key + st, rev: 0, m: [c, -s, 0, s, c, 0, 0, 0, 1, b.x, b.y, z - 0.05], parts: () => bldParts(B, st) }); }
}
// ---- the sea, when it lands in one ----
const SEA_PAL = lightTheme
  ? { Deep: [0.05, 0.25, 0.4], Shal: [0.16, 0.56, 0.68], SkyA: [0.62, 0.78, 0.93], SkyB: [0.86, 0.92, 0.97], Sun: [1.0, 0.95, 0.8], Abs: [0.03, 0.012, 0.009], FoamCol: [0.97, 0.99, 1] }
  : { Deep: [0.012, 0.055, 0.105], Shal: [0.05, 0.25, 0.34], SkyA: [0.05, 0.08, 0.15], SkyB: [0.22, 0.3, 0.42], Sun: [0.75, 0.82, 0.95], Abs: [0.032, 0.014, 0.01], FoamCol: [0.82, 0.9, 0.97] };
const SWELL = [[1, 0.2, 0.22, 0.16, 0.9, 0, 0.3], [0.5, 0.86, 0.35, 0.1, 1.2, 1.7, 0.3], [-0.7, 0.7, 0.6, 0.06, 1.7, 3.1, 0.3]];
function seaSetup(R, seaT) {
  const o = R.o, s = o.sea, sc = R.sc, t = R.t, rings = [];
  if (s && t > 0) {
    const Tw = R.Tw, g = Math.min(1, t / Tw), fall = sstepN(1.1, 2.4, t / Tw), amp = (Math.min(s.dw, s.depth * 1.02) / sc) * Math.pow(g, 0.4) * (1 - fall), w = Math.max(0.8, ((s.Dw / 2) * 0.72 * Math.pow(g, 0.35)) / sc);
    if (amp > 0.01) rings.push([0, 0, 0, -Math.min(amp, R.floorU * 0.98), w, 0]);
    if (t > Tw * 1.2) { const tt = t - Tw * 1.2, bob = Math.exp(-tt / (Tw * 2.2)) * Math.cos((tt / Tw) * 2.1); rings.push([0, 0, 0, ((0.28 * Math.min(s.dw, s.depth)) / sc) * bob, w * 0.45, 0.6]); }
    const cw = s.speed, launch = Tw * 0.55, wr = Math.max(1.4, (s.Dw * 0.3) / sc);
    if (t > launch) { const r = s.rimR + cw * (t - launch), a = (r > s.rimR ? (s.rimA * s.rimR) / r : s.rimA) * Math.min(1, (t - launch) / (Tw * 0.4)); if (r / sc < BW * 1.6) { rings.push([0, 0, r / sc, a / sc, wr, 0.35]); rings.push([0, 0, r / sc - wr * 1.9, (-0.45 * a) / sc, wr * 1.2, 0]); } R.waveR = r; R.waveA = a; }
    const l2 = Tw * 2.6; if (t > l2 && s.colA > 0) { const r = cw * 0.8 * (t - l2), a = r > s.colR ? s.colA * Math.pow(s.colR / r, s.q) : s.colA * Math.min(1, r / s.colR); if (r / sc < BW * 1.6) rings.push([0, 0, r / sc, a / sc, wr * 0.9, 0.35]); }
  }
  E.water = { on: true, x0: -BW, x1: BW, y0: -BW, y1: BW, floor: -R.floorU, nx: 120, ny: 120, pal: SEA_PAL, waves: SWELL.map((q) => [q[0], q[1], q[2], q[3] * R.swell, q[4], q[5], q[6]]), t: seaT, off: [0, 0], rip: 0.16, crest: 0.62, holes: [], rings };
}
function seabedParts(R) {
  const o = [prism(rrect(-BW, BW, -BW, BW, 1.5, 4), "z", -R.floorU - 5, -R.floorU, lightTheme ? "#a8966f" : "#4b4538", { cap: lightTheme ? "#c9b78f" : "#6f6654", mat: "concrete", bevel: 0.4 })];
  if (R.o.crater && R.cProg > 0) { const rc = Math.min(BW * 0.9, (craterR(R.o.crater, R.cProg)) / R.sc); if (rc > 0.4) o.push(lathe([[0, 0.02], [rc * 0.85, 0.02], [rc, 0.5], [rc * 1.15, 0.02]], "#3a332b", { c: [0, 0, -R.floorU], axis: "z", seg: 28, mat: "concrete" })); }
  return o;
}

// ===================== sparks, smoke, the words and the numbers =====================
let parts = [], storyQ = [], storyAt = -9, hudS = "";
const puff = (p, v, o) => { if (parts.length < 1400) parts.push({ p: [p[0], p[1], p[2]], v: [v[0], v[1], v[2]], life: 0, max: o.max || 1.5, r: o.r || 1, gr: o.gr ?? 0, drag: o.drag ?? 1, col: o.col || "#ffffff", a: o.a ?? 0.8, add: !!o.add, kind: o.kind || 0, grow: o.grow || 0, floor: o.floor }); };
const burst = (p, n, sp, o) => { for (let i = 0; i < n; i++) { const a = rn() * 6.283, e = (o.flat ? 0.1 : 0.2) + rn() * (o.flat ? 0.5 : 1.2), s = sp * (0.3 + rn() * 0.9); puff([p[0] + (rn() - 0.5) * (o.spread || 1), p[1] + (rn() - 0.5) * (o.spread || 1), p[2] + rn() * 0.5], [Math.cos(a) * Math.cos(e) * s, Math.sin(a) * Math.cos(e) * s, Math.sin(e) * s * (o.up || 1)], { ...o, max: (o.max || 1.6) * (0.6 + rn() * 0.8), r: (o.r || 1) * (0.6 + rn() * 0.9) }); } };
function fxStep(dt) {
  for (const q of parts) { q.life += dt; const k = Math.exp(-q.drag * dt); q.v[0] *= k; q.v[1] *= k; q.v[2] = q.v[2] * k + q.gr * dt; q.p[0] += q.v[0] * dt; q.p[1] += q.v[1] * dt; q.p[2] += q.v[2] * dt; q.r += q.grow * dt; if (q.floor !== undefined && q.p[2] < q.floor && q.v[2] < 0) q.life = q.max; }
  parts = parts.filter((q) => q.life < q.max);
  for (const q of parts) { const t = q.life / q.max; E.sprite(ZOFF ? [q.p[0], q.p[1], q.p[2] + ZOFF] : q.p, q.r, q.col, q.a * Math.min(1, t * 8) * (1 - t), q.add, q.kind); }
  if (shakeA > 0.2) { setShake((rn() - 0.5) * shakeA, (rn() - 0.5) * shakeA); shakeA *= Math.exp(-dt * 3.2); } else if (shakeA) { shakeA = 0; setShake(0, 0); }
}
const FIRE = "#ffb14a", HOT = "#fff1c9", SMOKE = lightTheme ? "#4a4a4f" : "#6d7078", DUST = lightTheme ? "#9a8a70" : "#a89a82", STEAMC = lightTheme ? "#ffffff" : "#d5dde6";
const fill = (t, o) => { for (const k in o) t = t.split("#" + k).join(o[k]); return t; };
const tell = (t, first) => { if (first) { storyQ = []; storyAt = now; say(t); } else storyQ.push(t); };
function storyTick() { if (storyQ.length && now - storyAt > 4.6) { storyAt = now; say(storyQ.shift()); } }
const isoZ = (p) => iso([p[0], p[1], p[2] + ZOFF]);
const svgLabel = (p, text, cls, dy) => { const q = isoZ(p); return '<g><path class="lead ' + (cls || "") + '" d="M' + q[0].toFixed(1) + " " + (q[1] - 3).toFixed(1) + "V" + (q[1] - (dy || 22)).toFixed(1) + '"/><text class="tag ' + (cls || "") + '" x="' + q[0].toFixed(1) + '" y="' + (q[1] - (dy || 22) - 5).toFixed(1) + '" text-anchor="middle">' + text + "</text></g>"; };
const svgLine = (a, b, cls) => { const p = isoZ(a), q = isoZ(b); return '<path class="rule ' + (cls || "") + '" d="M' + p[0].toFixed(1) + " " + p[1].toFixed(1) + "L" + q[0].toFixed(1) + " " + q[1].toFixed(1) + '"/>'; };
const svgText = (p, text, cls, anchor) => { const q = isoZ(p); return '<text class="tag ' + (cls || "") + '" x="' + q[0].toFixed(1) + '" y="' + q[1].toFixed(1) + '" text-anchor="' + (anchor || "middle") + '">' + text + "</text>"; };
// ---- the card: what the sums say, filled in as each thing happens ----
function card(R) {
  const el = document.getElementById("card"); if (!el) return; if (!R) { if (el.dataset.k !== "") { el.dataset.k = ""; el.innerHTML = ""; el.hidden = true; } return; }
  const o = R.o, rows = [], add = (k, v) => rows.push("<div><dt>" + k + "</dt><dd>" + v + "</dd></div>"), far = R.phase !== "approach" && R.phase !== "entry";
  add("Energy", fmtE(o.E0)); add("How often", fmtEvery(o.every));
  if (far) {
    if (o.airburst) add("Burst", fmtDist(o.zBurst) + " up" + (o.pZero < 1000 ? ", nothing reaches the ground" : ""));
    else { add("Lands at", fmtV(o.vG)); if (o.sea) add("Hole in the sea", fmtDist(o.sea.Dw) + " across"); if (o.crater && R.regime === "local") add(o.sea ? "Crater, sea bed" : "Crater", fmtDist(o.crater.Dfr) + " across, " + fmtDist(o.crater.depth) + " deep"); }
    if (o.fireball > 0 && R.regime === "local") add("Fireball", fmtDist(2 * o.fireball) + " across");
    if (o.rFire > 500) add("Trees alight to", o.rFire > 1.9e7 ? "everywhere" : fmtDist(o.rFire));
    if (o.rTimber > 200) add("Houses down to", o.rTimber > 1.9e7 ? "everywhere" : fmtDist(o.rTimber));
    if (o.rGlass > 200) add("Windows gone to", o.rGlass > 1.9e7 ? "everywhere" : fmtDist(o.rGlass));
    if (o.quake > 3 && !o.airburst) add("Quake", "magnitude " + o.quake.toFixed(1));
    if (o.sea && o.sea.rimA > 0.5) { add("Wave at 100 km", fmtH(o.sea.wave(1e5))); add("At the coast", fmtH(o.sea.wave(Math.max(R.coast, o.sea.rimR))) + ", " + fmtDist(R.coast) + " away"); }
    if (o.fate !== "local") add("The planet", o.fate === "gone" ? "destroyed" : o.fate === "melted" ? "surface melted" : o.fate === "boiled" ? "oceans boiled" : "mass extinction");
  }
  const h = rows.join(""); if (el.dataset.k !== h) { el.dataset.k = h; el.innerHTML = h; el.hidden = false; }
}

// ===================== running it =====================
const $ = (id) => document.getElementById(id), TX = D.TEXT, MPU = KK.R_EARTH / RG;
const PACES = [0, 0.125, 0.25, 0.5, 1, 2, 4, 8]; let paceIx = 4;
let gView = null, globeSt = 0, globeRev = 0, swapTo = null, swapAt = 0, swapFn = null, last = performance.now(), hold = false, seaT = 0, spin = 0;
const veil = stage.querySelector(".veil");
const nice = (x) => { const e = Math.pow(10, Math.floor(Math.log10(x))), m = x / e; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e; };
const niceUp = (x) => { const e = Math.pow(10, Math.floor(Math.log10(x))), m = x / e; return (m <= 1 ? 1 : m <= 1.5 ? 1.5 : m <= 2 ? 2 : m <= 3 ? 3 : m <= 5 ? 5 : m <= 7.5 ? 7.5 : 10) * e; };
function swap(to, fn) { swapTo = to; swapAt = now + 0.26; swapFn = fn; if (veil) veil.style.opacity = "1"; }
function fresh() {      // a new Earth, nothing on its way
  run = null; parts = []; storyQ = []; shakeA = 0; setShake(0, 0); E.water = null; if (globeSt) { globeSt = 0; globeRev++; }
  if (scene !== "globe") swap("globe", null); else E.goal.zoom = 1.02;
  card(null); aimText();
}
const placeText = () => { const land = isLand(cfg.lat, cfg.lon); return fmtLL(cfg.lat, cfg.lon) + ", " + placeName(cfg.lat, cfg.lon, land) + (land ? "" : ", water about " + fmtDist(seaDepth(cfg.lat, cfg.lon)) + " deep"); };
function aimText() { say(fill(TX.aim, { P: placeText() })); }
function launch() {
  if (run && !swapTo) fresh();
  if (swapTo) { const f0 = swapFn; swapFn = () => { if (f0) f0(); launch(); }; return; }
  const land = isLand(cfg.lat, cfg.lon), coast = coastDist(cfg.lat, cfg.lon), depth = land ? 0 : seaDepth(cfg.lat, cfg.lon), st = D.STUFF[cfg.stuff], o = impact({ L: cfg.L, v: cfg.v, ang: cfg.ang, rho: st.rho, land, depth });
  const R = { o, land, coast, lat: cfg.lat, lon: cfg.lon, f: frameAt(cfg.lat, cfg.lon), phase: "approach", wt: 0, t: 0, cProg: 0, eProg: 0, burnK: 0, did: {}, kind: cfg.stuff };
  const key = Math.max(o.airburst ? 4.2 * o.zBurst : 0, o.crater ? 3.4 * o.crater.Dfr : 0, 2.7 * o.fireball, o.sea ? 3.0 * o.sea.Dw : 0, 9 * o.L, 2400);
  R.Wm = niceUp(key); R.sc = R.Wm / (2 * BW); R.regime = R.Wm > 3.0e6 || o.fate === "boiled" || o.fate === "melted" || o.fate === "gone" ? "global" : "local";
  const sn = Math.sin(clamp(cfg.ang, 5, 90) * DEG); R.sn = sn; R.cs = Math.cos(clamp(cfg.ang, 5, 90) * DEG);
  R.zEnd = o.airburst ? o.zBurst : 0; R.zTop = Math.max(R.zEnd + 14 * R.sc, Math.min(110e3, 90 * R.sc)); R.tStart = -(R.zTop - R.zEnd) / (o.v0 * sn);
  R.Tform = o.crater ? 0.8 * Math.sqrt(o.crater.Dtc / KK.G) : 0; R.Tw = o.sea ? 1.1 * Math.sqrt(o.sea.Dw / KK.G) : 0; R.quiet = o.airburst && o.pZero < 1000;
  R.Tend = R.quiet ? 16 : Math.max(8, 3.2 * R.Tform, (1.5 * BW * R.sc + R.zEnd) / KK.C0, o.sea ? 3 * R.Tw + (1.4 * BW * R.sc) / o.sea.speed : 0); R.r0 = (R.Tend * 0.45) / (Math.exp(0.45 * 9.5) - 1);
  R.slab = Math.max(12, (o.crater && land ? o.crater.dtc / R.sc : 0) + 5); R.floorU = clamp(depth / R.sc, 4, 36); R.swell = clamp(60 / R.sc, 0.15, 1);
  { let pt = 100; for (let i = 0; i < 60; i++) { if (windOf(pt) >= 40) break; pt *= 1.12; } R.rWind40 = reach(o.press, pt, Math.PI * KK.R_EARTH); }
  R.waveEnd = o.sea && o.sea.rimA > 0.5 ? Math.min(1.5e7, Math.max(o.sea.rimR * 2, o.sea.rimA * o.sea.rimR)) : 0;      // out to where it is down to a metre
  R.after = R.regime === "local" && (o.rGlass > 60e3 || R.waveEnd > 150e3 || o.fate === "extinction");
  R.Taft = Math.max(o.rGlass / KK.C0, o.sea ? R.waveEnd / o.sea.speed : 0, 600); R.Tshock = (Math.PI * KK.R_EARTH) / 5000;
  R.vFrag = o.fate === "gone" ? Math.sqrt((2 * Math.max(o.E0 - KK.E_BIND, 0.05 * KK.E_BIND)) / KK.M_EARTH) : 0;
  if (R.regime === "local" && land) makeTokens(R); else { R.trees = []; R.blds = []; }
  R.ev = D.EVENTS.find((e) => cfg.L === e.L && cfg.v === e.v && cfg.ang === e.ang && cfg.stuff === e.stuff && Math.abs(cfg.lat - e.lat) < 0.01) || null;
  run = R; parts = []; card(R);
  tell(fill(TX.approach, { S: sizeLike(cfg.L), M: st.name.toLowerCase(), L: fmtLen(cfg.L), V: fmtV(cfg.v), A: cfg.ang, P: placeName(cfg.lat, cfg.lon, land) }), true);
}
// what the air, the ground and the sea do with it, once each
function fire1(R, name, fn) { if (!R.did[name]) { R.did[name] = 1; fn(); } }
function onZero(R) {      // the burst or the hit
  const o = R.o, sc = R.sc, at = [0, 0, R.zEnd / sc], big = clamp(Math.log10(o.E0 / 4.184e12) / 6, 0.15, 1.6);
  shakeA = o.airburst ? (R.quiet ? 0 : 3) : clamp(2 + o.quake * 1.1, 3, 14);
  for (let i = 0; i < 3; i++) puff(at, [0, 0, 0], { max: 0.5 + i * 0.25, r: 8 + 26 * big + i * 6, col: HOT, a: 0.95, add: true, kind: 1, grow: 30 * big });
  if (o.airburst) {
    burst(at, 50, 9 * big + 3, { col: FIRE, add: true, kind: 1, r: 1.2 + big, max: 1.2, drag: 2.5, up: 0.6 }); burst(at, 34, 3 + 3 * big, { col: SMOKE, r: 2 + 2.5 * big, max: 9, drag: 1.6, grow: 0.8, a: 0.5, up: 0.5 });
    if (R.quiet) tell(fill(o.mt > 0.01 ? TX.highBurst : TX.burnup, { Z: fmtDist(o.zStar), B: fmtDist(o.zBurst), F: fmtEvery(o.every), E: fmtE(o.E0), P: o.pZero < 100 ? "under a tenth of a" : (o.pZero / 1000).toFixed(1) }), true);
    else tell(fill(TX.airburst, { Z: fmtDist(o.zStar), B: fmtDist(o.zBurst), E: fmtE(o.E0) }), true);
    if (!R.quiet) { if (o.rTrees > 200) tell(fill(TX.trees, { T: fmtDist(o.rTrees), U: fmtDist(R.rWind40) })); else if (R.rWind40 > 200) tell(fill(TX.treesSome, { U: fmtDist(R.rWind40) })); tell(fill(o.rTimber > 200 ? TX.blast : o.rGlass > 200 ? TX.blastGlass : TX.blastNone, { T: fmtDist(o.rTimber), G: fmtDist(o.rGlass), P: (o.pZero / 1000).toFixed(1) })); }
  } else {
    const lost = Math.round((1 - o.vG / o.v0) * 100);
    tell(fill(o.sea ? TX.sea : TX.ground, { V: fmtV(o.vG), P: lost < 1 ? "almost none" : lost + " per cent", E: fmtE(o.Eg), D: o.sea ? fmtDist(o.sea.Dw) : "", H: o.sea ? fmtDist(o.sea.depth) : "", A: o.sea ? fmtH(o.sea.rimA) : "" }), true);
    if (o.crater && R.regime === "local") tell(fill(o.sea ? TX.craterSea : TX.crater, { D: fmtDist(o.crater.Dfr), H: fmtDist(o.crater.depth), K: o.crater.complex ? "the kind with a flat floor and a peak in the middle" : "a plain bowl" }));
    if (o.fireball > 0 && R.regime === "local") tell(fill(TX.fire, { R: fmtDist(2 * o.fireball), F: fmtDist(o.rFire) })); else if (R.regime === "local" && o.vG <= KK.V_FIREBALL) tell(TX.noFire);
    if (R.regime === "local") tell(fill(TX.blast, { T: fmtDist(o.rTimber), G: fmtDist(o.rGlass) }));
    if (o.quake > 4) tell(fill(TX.quake, { M: o.quake.toFixed(1) }));
    if (o.sea && o.sea.rimA > 0.5) tell(fill(TX.wave, { A1: fmtH(o.sea.wave(1e5)), A2: fmtH(o.sea.wave(1e6)), C: fmtDist(R.coast), W: fmtH(o.sea.wave(Math.max(R.coast, o.sea.rimR))), T: fmtTime(R.coast / o.sea.speed) }));
    if (R.regime === "local") {
      const n = o.sea ? 90 : 120; for (let i = 0; i < n; i++) { const a = rn() * 6.283, sp = 12 + rn() * 34, e = 0.5 + rn() * 0.7; puff([Math.cos(a) * 2, Math.sin(a) * 2, 0.5], [Math.cos(a) * Math.cos(e) * sp, Math.sin(a) * Math.cos(e) * sp, Math.sin(e) * sp], { max: 2.5 + rn() * 2.5, r: 0.7 + rn() * 1.6, gr: -22, drag: 0.15, col: o.sea ? STEAMC : rn() > 0.5 ? DUST : "#5a4c3e", a: 0.9, floor: -1 }); }
      burst([0, 0, 1], 40, 7, { col: o.sea ? STEAMC : DUST, r: 4, max: 7, drag: 1.2, grow: 2.2, a: 0.55, up: 1.6 });
    }
  }
  card(R);
}
const fmtTime = (s) => (s < 10 ? s.toFixed(1) + " seconds" : s < 90 ? Math.round(s) + " seconds" : s < 5400 ? Math.round(s / 60) + " minutes" : s < 1.7e5 ? (s / 3600).toFixed(1) + " hours" : (s / 86400).toFixed(1) + " days");
function advance(dtw) {
  const R = run; if (!R || hold || swapTo) return; R.wt += dtw; const o = R.o;
  if (R.phase === "approach") {
    simRate = 1;
    if (R.wt >= 2.3) { if (R.regime === "local") swap("local", () => { R.phase = "entry"; R.wt = 0; R.t = R.tStart; }); else { R.phase = "gimpact"; R.wt = 0; R.t = 0; globalZero(R); } }
  } else if (R.phase === "entry") {
    simRate = -R.tStart / 3.2; R.t += dtw * simRate;
    if (R.t >= 0) { R.t = 0; R.phase = "main"; R.wt = 0; onZero(R); }
  } else if (R.phase === "main") {
    simRate = R.t < R.Tend ? R.r0 + 0.45 * R.t : 0; R.t = Math.min(R.Tend, R.t + dtw * simRate);
    if (R.Tform > 0) { R.cProg = R.t < R.Tform ? R.t / R.Tform : Math.min(2, 1 + (R.t - R.Tform) / (1.6 * R.Tform)); R.eProg = sstepN(0.5, 1.8, R.t / R.Tform); }
    R.burnK = o.fireball > 0 ? Math.min(1, R.wt / 1.6) : 0;
    tokenStep(R, dtw);
    if (R.t >= R.Tend && !storyQ.length) { if (R.after) swap("globe", () => { R.phase = "after"; R.wt = 0; R.t0 = R.t; const rm = Math.max(o.rGlass, R.waveEnd * 0.5, o.rFire) / MPU; lookAt(R.lat, R.lon); E.view.az = E.goal.az; E.view.el = E.goal.el; E.goal.zoom = E.view.zoom = clamp(20 / Math.max(1, rm), 1.02, R.lat < 5 ? 1.3 : 2.4); if (o.fate === "extinction") tell(TX.extinction, true); }); else { R.phase = "done"; if (R.ev) tell(R.ev.note); tell(fill(R.quiet ? TX.doneQuiet : TX.done, { F: fmtEvery(o.every) })); } }
  } else if (R.phase === "after") {
    simRate = Math.max(1, (R.Taft - R.t0) / 11); R.t += dtw * simRate;
    if (R.t >= R.Taft) { R.phase = "done"; if (R.ev) tell(R.ev.note); tell(fill(TX.done, { F: fmtEvery(o.every) })); }
  } else if (R.phase === "gimpact") {
    if (R.broke) { simRate = (RG * MPU) / R.vFrag / 3.4; R.t += dtw * simRate; if (R.t - R.tBreak > (5.5 * RG * MPU) / R.vFrag && R.phase !== "done") { R.phase = "done"; } }
    else { simRate = R.Tshock / (o.fate === "gone" ? 4.5 : 9); R.t += dtw * simRate; if (o.fate === "gone" && R.t >= R.Tshock * 0.96) { R.broke = true; R.tBreak = R.t; if (!FRAGS) buildFragments(); shakeA = 16; E.goal.zoom = 0.62; tell(fill(TX.gone, { V: fmtV(R.vFrag), X: (o.E0 / KK.E_BIND).toFixed(o.E0 / KK.E_BIND < 10 ? 1 : 0) }), true); tell(TX.gone2); for (let i = 0; i < 3; i++) puff([0, 0, 0], [0, 0, 0], { max: 0.7 + i * 0.4, r: 50 + i * 20, col: HOT, a: 0.8, add: true, kind: 1, grow: 60 }); }
      else if (R.t >= R.Tshock * 1.9) { R.phase = "done"; } }
    R.gw = (R.gw || 0) + dtw;
    if (!R.broke && R.t >= R.Tshock && o.fate !== "gone") fire1(R, "tail", () => { tell(fill(TX["fate_" + o.fate], { X: (o.E0 / KK.E_BIND * 100).toFixed(o.E0 / KK.E_BIND < 0.1 ? 1 : 0) })); tell(TX.fateTail); });
  }
}
function globalZero(R) {
  const o = R.o, P = vmul(R.f.up, RG); shakeA = 12;
  for (let i = 0; i < 3; i++) puff(P, [0, 0, 0], { max: 0.5 + i * 0.3, r: 16 + i * 10, col: HOT, a: 0.9, add: true, kind: 1, grow: 30 });
  for (let i = 0; i < 140; i++) { const a = rn() * 6.283, h = vadd(vmul(R.f.n, Math.cos(a)), vmul(R.f.e, Math.sin(a))), e = 0.3 + rn() * 1.1, sp = 8 + rn() * 26, v = vadd(vmul(h, Math.cos(e) * sp), vmul(R.f.up, Math.sin(e) * sp)); puff(P, v, { max: 2 + rn() * 4, r: 0.8 + rn() * 2.2, drag: 0.5, col: rn() > 0.4 ? FIRE : HOT, a: 0.9, add: true, kind: 1 }); }
  tell(fill(TX.gzero, { E: fmtE(o.E0), B: o.E0 >= KK.E_BIND ? "more than" : (o.E0 / KK.E_BIND * 100).toFixed(o.E0 / KK.E_BIND < 0.01 ? 3 : 1) + " per cent of" }), true); card(R);
}
// ---- the picture: the globe ----
const facing = (p) => vdot(p, E.cam().t) > RG * 0.12;
function drawGlobe(dtw, objs) {
  const R = run; let hud = ""; E.water = null;
  const broke = R && R.broke;
  if (!broke) { objs.push({ cache: "globe", rev: globeRev, m: null, parts: () => globeParts(globeSt) }); }
  const f = R ? R.f : frameAt(cfg.lat, cfg.lon), P = vmul(f.up, RG);
  if (!R || R.phase === "approach") {      // the aim point
    const pul = 0.5 + 0.5 * Math.sin(now * 4); objs.push({ parts: [...ringParts(f, 0.035 + 0.008 * pul, RG * 1.006, "#ff4a3a", 0.22, null, { emit: ["#ff4a3a", 1.2] }), ...ringParts(f, 0.012, RG * 1.006, "#ffffff", 0.16, null, { emit: ["#ffffff", 1] })] });
    if (facing(P)) hud += svgLabel(vmul(f.up, RG * 1.02), fmtLL(cfg.lat, cfg.lon) + " · " + (isLand(cfg.lat, cfg.lon) ? "land" : "sea"), "aim", 30);
  }
  if (R) {
    const o = R.o, ang = cfg.ang * DEG, q = vadd(vmul(f.up, R.sn), vmul(f.e, R.cs)), rad = Math.max(0.5, o.L / 2 / MPU);
    if (R.phase === "approach") { const k = Math.min(1, R.wt / 2.3), dist = lerpN(RG * 2.3 + rad, rad * 0.6, k * k * (3 - 2 * k)), pos = vadd(P, vmul(q, dist)); objs.push(rockObj(pos, rad, R.wt * 1.3, R.kind)); if (dist < RG * 0.5) { E.sprite([pos[0], pos[1], pos[2] + ZOFF], rad * 2.2 + 2.5, FIRE, 0.75, true, 1); puff(vadd(pos, vmul(q, rad)), vmul(q, 4), { max: 0.7, r: rad * 0.8 + 0.8, col: FIRE, add: true, kind: 1, a: 0.6, drag: 1 }); } if (rad <= 0.5 && facing(pos)) hud += svgLabel(vadd(pos, [0, 0, 1]), fmtLen(o.L) + " (drawn bigger than it is)", "aim", 18); }
    const t = R.t;
    if (R.phase === "after" || (R.phase === "done" && R.regime === "local" && scene === "globe")) {
      const live = R.phase === "after", zb = o.airburst ? o.zBurst : 0, front = Math.sqrt(Math.max(0, Math.pow(KK.C0 * t, 2) - zb * zb)), A = (r) => r / KK.R_EARTH, lab = (r, text, cls, b, dy) => { const p = around(f, A(r), b || 0, RG * 1.012); if (facing(p)) hud += svgLabel(p, text, cls, dy || 16); };
      if (o.rFire > 60e3) { objs.push({ parts: [capParts(f, A(Math.min(o.rFire, 1.9e7)), RG * 1.003, "#241812", { opacity: 0.62, mat: "matte" }), ...ringParts(f, A(Math.min(o.rFire, 1.9e7)), RG * 1.006, "#ff8a2a", 0.14, null, { emit: ["#ff8a2a", live ? 1.3 : 0.5] })] }); lab(Math.min(o.rFire, 1.9e7), "alight to " + fmtDist(o.rFire), "fire", 2.2, 44); }
      if (o.crater && o.crater.Dfr > 120e3) objs.push({ parts: [capParts(f, A(o.crater.Dfr / 2), RG * 1.005, (k) => (k > 0.8 ? "#3a2a22" : "#c2491a"), { emit: ["#ff5a14", 0.5], mat: "matte" })] });
      if (o.rTimber > 60e3 && front > o.rTimber) { objs.push({ parts: ringParts(f, A(o.rTimber), RG * 1.007, "#ff5a4a", 0.12, null, { emit: ["#ff5a4a", 0.6] }) }); lab(o.rTimber, "houses down to " + fmtDist(o.rTimber), "blast", -2.2, 30); }
      if (o.rGlass > 60e3) { if (front < o.rGlass && live) objs.push({ parts: ringParts(f, A(Math.max(1e4, front)), RG * 1.01, "#ffffff", 0.2, null, { emit: ["#ffffff", 1.4] }) }); else { objs.push({ parts: ringParts(f, A(o.rGlass), RG * 1.007, "#bcd3ea", 0.1, null, { emit: ["#bcd3ea", 0.5] }) }); if (A(o.rGlass) < 2.6) lab(o.rGlass, "windows gone to " + fmtDist(o.rGlass), "", 0, 16); } }
      if (o.sea && R.waveEnd > 150e3) { const rw = Math.min(R.waveEnd, o.sea.rimR + o.sea.speed * Math.max(0, t - R.Tw * 0.55)), a = o.sea.wave(rw); if (rw < R.waveEnd - 1 || live) { objs.push({ parts: ringParts(f, A(rw), RG * 1.008, "#7fe9ff", 0.2, (la, lo) => !isLand(la, lo), { emit: ["#7fe9ff", 1.5] }) }); let lp = null; for (let b = 0; b < 6.28 && !lp; b += 0.3) { const p = around(f, A(rw), b, RG * 1.012), g = x2g(p); if (facing(p) && !isLand(g[0], g[1])) lp = p; } if (lp) hud += svgLabel(lp, "wave " + fmtH(a) + " high, " + fmtDist(rw) + " out", "wave", 58); } }
      if (o.fate === "extinction") objs.push({ parts: [sphere([0, 0, 0], RG * 1.035, "#4a443f", { opacity: Math.min(0.55, R.wt * 0.05), flat: true, mat: "matte", lat: 20, lon: 36 })] });
      objs.push({ parts: ringParts(f, 0.008, RG * 1.008, "#ffffff", 0.14, null, { emit: ["#ffffff", 1] }) });
    }
    if (R.phase === "gimpact" || (R.phase === "done" && R.regime === "global")) {
      const as = (5000 * t) / KK.R_EARTH, wt = R.gw || 0;
      if (!R.broke) {
        const af = Math.min(1.15, o.fireball > 0 ? o.fireball / KK.R_EARTH : 0.35), g = Math.min(1, wt / 1.2), cool = Math.max(0, 1 - Math.max(0, wt - 1.2) / 2.2);
        if (cool > 0.02) objs.push({ parts: [capParts(f, Math.max(0.02, af * g), RG * 1.014, (k) => (k < 0.35 ? "#fff2cc" : k < 0.7 ? "#ffc266" : "#ff8a2e"), { flat: true, emit: ["#ffa040", 0.5 * cool], opacity: 0.85 * cool, mat: "matte" })] });
        const lava = o.fate === "melted" || o.fate === "gone";
        if (!lava && o.fate === "boiled") { if (as > 0.5 && !globeSt) { globeSt = 1; globeRev++; } objs.push({ parts: [capParts(f, Math.min(Math.PI * 0.999, Math.max(0.05, as * 0.93)), RG * 1.006, "#2a1c14", { opacity: 0.42, mat: "matte" })] }); }
        if (lava) objs.push({ parts: [capParts(f, Math.min(Math.PI * 0.999, Math.max(0.05, as * 0.93)), RG * 1.005, (k, i) => (hash2(i >> 1, Math.round(k * 30)) > 0.78 ? "#f08a2a" : hash2((i >> 1) * 3, Math.round(k * 30)) > 0.55 ? "#9a2c0c" : "#2e120a"), { emit: ["#ff4a10", 0.3], mat: "matte" })] });
        else if (o.crater) objs.push({ parts: [capParts(f, Math.min(1.2, o.crater.Dtc / 2 / KK.R_EARTH) * g, RG * 1.006, (k) => (k > 0.82 ? "#3a2a22" : "#d2551c"), { emit: ["#ff5a14", 0.7], mat: "matte" })] });
        if (as < Math.PI) objs.push({ parts: ringParts(f, Math.max(0.03, as), RG * 1.012, "#ffffff", 0.26, null, { emit: ["#ffffff", 1.6] }) });
        const sh = o.fate === "boiled" ? ["#e9eef2", 0.3] : o.fate === "extinction" ? ["#4a443f", 0.5] : null; if (sh) objs.push({ parts: [sphere([0, 0, 0], RG * 1.04, sh[0], { opacity: sh[1] * clamp(as / Math.PI, 0, 1), flat: true, mat: "matte", lat: 20, lon: 36 })] });
        if (rn() < 0.7) { const b = rn() * 6.283, p = around(f, Math.min(Math.PI, as), b, RG * 1.01); puff(p, vmul(vnorm(p), 3 + rn() * 5), { max: 1.2 + rn(), r: 1 + rn() * 2, col: lava ? FIRE : DUST, a: 0.6, add: lava, kind: lava ? 1 : 0, drag: 1 }); }
      } else {
        const d = ((t - R.tBreak) * R.vFrag) / MPU, tw = R.gw - (R.gwB || (R.gwB = R.gw));
        objs.push({ parts: [sphere([0, 0, 0], RG * 0.5 * Math.max(0.2, 1 - tw * 0.07), "#ffd080", { flat: true, emit: ["#ffb040", 0.8], mat: "matte", lat: 14, lon: 24 })] });
        FRAGS.forEach((fr, n) => { const away = vnorm(vadd(fr.dir, vmul(f.up, -0.55))), pos = vadd(fr.c0, vmul(away, d * fr.k)); objs.push(fragObj(fr, n, pos, fr.w * tw * 0.8)); });
        E.sprite([0, 0, ZOFF], RG * (0.8 + 0.4 * Math.min(1, tw)), FIRE, Math.max(0, 0.45 - tw * 0.08), true, 1);
        for (let i = 0; i < 3; i++) { const v = vnorm([rn() - 0.5, rn() - 0.5, rn() - 0.5]); puff(vmul(v, RG * 0.4 * rn()), vmul(v, 12 + rn() * 40), { max: 2 + rn() * 3, r: 0.8 + rn() * 2.5, col: rn() > 0.5 ? FIRE : HOT, a: 0.9, add: true, kind: 1, drag: 0.2 }); }
      }
    }
  }
  return hud;
}
// ---- the picture: ground zero ----
function drawLocal(dtw, objs) {
  const R = run; if (!R) return ""; const o = R.o, sc = R.sc, t = R.t; let hud = "";
  if (R.land) { E.water = null; objs.push({ cache: "terr", rev: Math.round(R.cProg * 60) + "_" + Math.round(R.eProg * 20) + "_" + Math.round(R.burnK * 12) + "_" + R.Wm, m: null, parts: () => terrainParts(R) }); tokenObjs(R, objs); }
  else { seaT += dtw; seaSetup(R, seaT); objs.push({ parts: seabedParts(R) }); }
  // the way in: along the block's x, from the east and above
  const at = (alt) => [((alt - R.zEnd) / (R.sn / R.cs)) / sc, 0, alt / sc], rad = Math.max(0.42, o.L / 2 / sc);
  if (R.phase === "entry") {
    const alt = R.zEnd - t * o.v0 * R.sn, p = at(alt), heat = clamp(1.25 - alt / 90e3, 0.08, 1), brk = o.zStar > 0 && alt < o.zStar ? clamp((o.zStar - alt) / Math.max(1, o.zStar - R.zEnd), 0, 1) : 0;
    const nb = brk > 0 ? 6 : 1; for (let i = 0; i < nb; i++) { const off = i ? [hash1(i * 3.3) - 0.5, hash1(i * 7.1) - 0.5, hash1(i * 1.9) - 0.5] : [0, 0, 0], sp = brk * (2.5 + Math.min(6, (o.spread / sc) * 0.5)), q = vadd(p, vmul(off, sp * 2)), rr = rad * (i ? 0.55 : brk > 0 ? 0.75 : 1); if (i === 0 || brk < 0.92) objs.push(rockObj(q, rr, now * 2 + i, R.kind)); E.sprite(q, rr * 2 + 1.2 + 3 * heat, i % 2 ? FIRE : HOT, 0.85 * heat, true, 1);
      if (rn() < 0.9) puff(vadd(q, [(rn() - 0.5) * 0.6, (rn() - 0.5) * 0.6, 0]), [R.cs * 6 + (rn() - 0.5) * 2, (rn() - 0.5) * 2, R.sn * 6], { max: 0.5 + heat * 0.9, r: rr * 0.9 + 0.6 + heat, col: rn() > 0.4 ? FIRE : HOT, a: 0.7 * heat, add: true, kind: 1, drag: 1.5 });
      if (rn() < 0.35 * heat) puff(q, [(rn() - 0.5), (rn() - 0.5), 0.4], { max: 5 + rn() * 5, r: 0.9 + rad * 0.4, col: SMOKE, a: 0.32, drag: 0.6, grow: 0.5 }); }
    if (brk > 0) fire1(R, "brk", () => { for (let i = 0; i < 2; i++) puff(p, [0, 0, 0], { max: 0.35, r: 5 + i * 4, col: HOT, a: 0.8, add: true, kind: 1, grow: 14 }); });
    hud += svgLabel(vadd(p, [0, 0, rad + 0.6]), fmtDist(Math.max(0, alt)) + " up", "aim", 16);
  }
  if (R.phase === "main" || R.phase === "done") {
    const zb = o.airburst ? o.zBurst : 0, c = [0, 0, zb / sc], w = R.wt;
    if (o.airburst) {      // a ball of hot air where it gave up, and the shock going out from it
      const big = clamp(Math.log10(o.E0 / 4.184e12) / 6, 0.12, 1.5), life = R.quiet ? 1.2 : 2.6, k = Math.max(0, 1 - w / life); if (k > 0) objs.push({ parts: [sphere(c, (3 + 14 * big) * (0.4 + 0.6 * Math.min(1, w * 4)), "#fff3cf", { flat: true, emit: ["#ffe0a0", 2.6 * k], opacity: 0.3 + 0.65 * k, mat: "matte", lat: 14, lon: 24 })] });
      if (w < 9 && rn() < 0.5) puff(vadd(c, [(rn() - 0.5) * 4, (rn() - 0.5) * 4, (rn() - 0.5) * 3]), [(rn() - 0.5), (rn() - 0.5), 0.5], { max: 6 + rn() * 5, r: 1.5 + 3 * big, col: SMOKE, a: 0.3, grow: 0.5, drag: 0.5 });
    } else if (o.fireball > 0) {
      const Rf = o.fireball / sc, grow = Math.min(1, w / 0.9), k = Math.max(0, 1 - Math.max(0, w - 1.1) / (o.sea ? 2.2 : 4.5)), rr = Math.min(BW * 2.2, Rf * (0.15 + 0.85 * grow)), cz = Rf * 0.3 * (1 - k); if (k > 0.01) { objs.push({ parts: [sphere([0, 0, cz], rr, "#ffb45a", { flat: true, emit: ["#ff9a3a", 1.5 * k], opacity: 0.6 * k, mat: "matte", lat: 16, lon: 28 }), sphere([0, 0, cz], rr * 0.62, "#fff6da", { flat: true, emit: ["#ffe9b8", 2.8 * k], opacity: 0.2 + 0.75 * k, mat: "matte", lat: 14, lon: 24 })] }); E.sprite([0, 0, cz], rr * 1.5, FIRE, 0.35 * k, true, 1); }
    } else if (w < 2.5) E.sprite([0, 0, 1], 6 + 10 * w, DUST, 0.5 * (1 - w / 2.5), false, 0);
    // the blast front along the ground
    const front = Math.sqrt(Math.max(0, Math.pow(KK.C0 * t, 2) - zb * zb)) / sc;
    if (!R.quiet && front > 0.8 && front < BW * 1.42 && o.pZero > 3000) { const pr = o.press(front * sc), a = clamp(pr / 30000, 0.12, 0.8), N = 64, pts = []; for (let i = 0; i <= N; i++) { const b = (i / N) * 6.2832, x = Math.cos(b) * front, y = Math.sin(b) * front; if (Math.abs(x) < BW && Math.abs(y) < BW) pts.push([x, y, (R.land ? baseZ(x, y) : 0) + 0.5]); else if (pts.length > 1) { objs.push({ parts: [tube(pts.splice(0), 0.32 + a * 0.5, "#ffffff", { seg: 5, opacity: 0.25 + a * 0.5, emit: ["#ffffff", 0.7], mat: "matte" })] }); } else pts.length = 0; } if (pts.length > 1) objs.push({ parts: [tube(pts, 0.32 + a * 0.5, "#ffffff", { seg: 5, opacity: 0.25 + a * 0.5, emit: ["#ffffff", 0.7], mat: "matte" })] });
      for (let i = 0; i < 3; i++) { const b = rn() * 6.283, x = Math.cos(b) * front, y = Math.sin(b) * front; if (Math.abs(x) < BW && Math.abs(y) < BW) puff([x, y, 0.6], [Math.cos(b) * 5, Math.sin(b) * 5, 1.5], { max: 1.2, r: 1.2 + a * 2, col: R.land ? DUST : STEAMC, a: 0.35, drag: 2, grow: 1.5 }); } }
    // what is burning
    if (R.land && o.rFire > 0 && w < 26) { const lim = Math.min(BW * 1.3, o.rFire / sc), n = w < 14 ? 5 : 2; for (let i = 0; i < n; i++) { const b = rn() * 6.283, r = Math.sqrt(rn()) * lim, x = Math.cos(b) * r, y = Math.sin(b) * r; if (Math.abs(x) > BW - 1 || Math.abs(y) > BW - 1 || r * sc < craterR(o.crater, R.cProg)) continue; const z = groundZ(x, y, R); puff([x, y, z + 0.3], [(rn() - 0.5), (rn() - 0.5), 2 + rn() * 2], { max: 0.8 + rn() * 0.8, r: 0.7 + rn() * 1.1, col: FIRE, a: 0.85, add: true, kind: 1, drag: 0.8 }); if (rn() < 0.5) puff([x, y, z + 1], [(rn() - 0.5), (rn() - 0.5), 2.5], { max: 4 + rn() * 4, r: 1.3 + rn(), col: SMOKE, a: 0.26, grow: 0.7, drag: 0.3 }); } }
    for (const q of R.trees) if (q.st === 1 && rn() < 0.06) puff([q.x, q.y, groundZ(q.x, q.y, R) + q.h * 0.8], [0, 0, 2.5], { max: 0.7, r: 0.8, col: FIRE, a: 0.8, add: true, kind: 1 });
    // the hole: rock still in the air while it is being dug, and what is molten in the bottom of it
    if (o.crater && R.land) { const Rc = craterR(o.crater, R.cProg) / sc; if (R.cProg > 0 && R.cProg < 1.25) for (let i = 0; i < 5; i++) { const b = rn() * 6.283, sp = 10 + rn() * 26 * Math.min(2, Rc / 12 + 0.6), e = 0.65 + rn() * 0.35; puff([Math.cos(b) * Rc, Math.sin(b) * Rc, 0.5], [Math.cos(b) * Math.cos(e) * sp, Math.sin(b) * Math.cos(e) * sp, Math.sin(e) * sp], { max: 2 + rn() * 2.5, r: 0.6 + rn() * 1.5, gr: -24, drag: 0.12, col: rn() > 0.5 ? DUST : "#5a4c3e", a: 0.9, floor: -0.5 }); }
      if (o.vG > 12000 && R.cProg > 0.3 && Rc > 1.5) { const zf = craterZ(0, o.crater, R.cProg, 0) / sc, glow = Math.max(0.15, 1 - w / 22); objs.push({ parts: [lathe([[0, 0.05], [Rc * 0.42, 0.05], [Rc * 0.5, 0]], "#ff7a1f", { c: [0, 0, zf + (o.crater.complex ? 0.02 : 0.1 * (o.crater.depth / sc))], axis: "z", seg: 24, emit: ["#ff6a14", 1.6 * glow], mat: "matte" })] }); }
      if (w < 14 && rn() < 0.6) puff([(rn() - 0.5) * Rc, (rn() - 0.5) * Rc, 1 + rn() * 3], [(rn() - 0.5) * 2, (rn() - 0.5) * 2, 3 + rn() * 5], { max: 5 + rn() * 6, r: 2 + Rc * 0.18, col: w < 3 ? "#8a6a4a" : SMOKE, a: 0.4, grow: 1.6, drag: 0.35 }); }
    if (o.sea) { const Tw = R.Tw, Rw = ((o.sea.Dw / 2) * Math.pow(Math.min(1, Math.max(0.02, t / Tw)), 0.35)) / sc; if (t < Tw * 1.2) for (let i = 0; i < 5; i++) { const b = rn() * 6.283, sp = 8 + rn() * 22; puff([Math.cos(b) * Rw, Math.sin(b) * Rw, 0.4], [Math.cos(b) * sp * 0.45, Math.sin(b) * sp * 0.45, sp], { max: 1.5 + rn() * 2, r: 0.9 + rn() * 2, gr: -20, drag: 0.2, col: STEAMC, a: 0.8, floor: -0.6 }); } if (w < 16 && rn() < 0.7) puff([(rn() - 0.5) * Rw, (rn() - 0.5) * Rw, 1], [(rn() - 0.5), (rn() - 0.5), 4 + rn() * 5], { max: 3 + rn() * 3, r: 1.6 + Rw * 0.12, col: STEAMC, a: 0.22, grow: 1.2, drag: 0.4 });
      if (t > Tw * 1.2 && t < Tw * 2.4) for (let i = 0; i < 3; i++) puff([(rn() - 0.5) * 2, (rn() - 0.5) * 2, 1], [(rn() - 0.5) * 4, (rn() - 0.5) * 4, 20 + rn() * 26], { max: 1.8 + rn(), r: 1.2 + rn() * 2, gr: -18, drag: 0.3, col: STEAMC, a: 0.8, floor: -0.6 });
      if (R.waveR && R.waveR / sc < BW * 0.98) hud += svgLabel([R.waveR / sc, 0, R.waveA / sc + 0.5], "wave " + fmtH(R.waveA) + " high", "wave", 18); }
    if (o.airburst && w < 6) hud += svgLabel([0, 0, zb / sc + 1], "burst " + fmtDist(zb) + " up", "aim", 20);
  }
  // a ruler along one edge and a height stick at one corner, so the block means something
  const bar = nice(34 * sc), bu = bar / sc; hud += svgLine([-BW + 4, -BW, 0.4], [-BW + 4 + bu, -BW, 0.4], "bar") + svgText([-BW + 4 + bu / 2, -BW - 5, 0.4], fmtDist(bar), "scale");
  const step = nice(24 * sc), top = Math.min(92, Math.floor((90 * sc) / step) * step / sc); hud += svgLine([-BW, BW, 0], [-BW, BW, top], "bar"); for (let h = step; h / sc <= 92; h += step) hud += svgLine([-BW, BW, h / sc], [-BW + 2.5, BW, h / sc], "bar") + svgText([-BW - 4, BW, h / sc - 1], fmtDist(h), "scale", "end");
  return hud;
}
function tick(tm) {
  const dt = Math.min(0.05, Math.max(0.001, (tm - last) / 1000)); last = tm; now += dt; const dtw = dt * PACES[paceIx];
  if (swapTo && now >= swapAt) { if (swapTo === "local" && scene === "globe") gView = [E.goal.az, E.goal.el]; const v = swapTo === "local" ? [-36, 20] : gView || [E.goal.az, E.goal.el]; scene = swapTo; swapTo = null; E.goal.az = E.view.az = v[0]; E.goal.el = E.view.el = v[1]; E.goal.zoom = scene === "globe" ? 1.02 : 1.08; E.view.zoom = E.goal.zoom; parts = []; if (swapFn) swapFn(); swapFn = null; if (veil) veil.style.opacity = "0"; }
  advance(dtw); spin += dtw;
  ZOFF = scene === "globe" ? 16 : 0; const objs = [], hud = scene === "globe" ? drawGlobe(dtw, objs) : drawLocal(dtw, objs);
  if (ZOFF) for (const ob of objs) { if (ob.cache) { ob.m = ob.m ? ob.m.slice() : [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; ob.m[11] += ZOFF; } else ob.xf = (v) => [v[0], v[1], v[2] + ZOFF]; }
  fxStep(dtw);
  const svg = E.render(objs); sceneG.innerHTML = svg + hud;
  const R = run; let rd;
  if (!R) rd = fmtLen(cfg.L) + " of " + D.STUFF[cfg.stuff].name.toLowerCase() + " · " + fmtV(cfg.v) + " · " + cfg.ang + "°";
  else { const ts = R.phase === "approach" ? "inbound" : R.t < 0 ? "T−" + fmtTime(-R.t) : "T+" + fmtTime(R.t); rd = ts + (R.phase !== "approach" && R.phase !== "done" && simRate * PACES[paceIx] > 0 ? " · ×" + (simRate * PACES[paceIx] < 1 ? (simRate * PACES[paceIx]).toFixed(2) : simRate * PACES[paceIx] < 10 ? (simRate * PACES[paceIx]).toFixed(1) : Math.round(simRate * PACES[paceIx]).toLocaleString("en-AU")) : "") + (scene === "local" ? " · block " + fmtDist(R.Wm) + " wide" : ""); }
  if (readout.textContent !== rd) readout.textContent = rd; storyTick();
  requestAnimationFrame(tick);
}

// ===================== the dials =====================
const L_MIN = 0.5, L_MAX = 12742e3, V_MIN = 11000, V_MAX = 0.99 * KK.C_LIGHT;
const sizeOf = (i) => L_MIN * Math.pow(L_MAX / L_MIN, i / 1000), sizeIx = (L) => Math.round((1000 * Math.log(L / L_MIN)) / Math.log(L_MAX / L_MIN));
const speedOf = (i) => V_MIN * Math.pow(V_MAX / V_MIN, i / 1000), speedIx = (v) => Math.round((1000 * Math.log(v / V_MIN)) / Math.log(V_MAX / V_MIN));
const roundSig = (x, n) => { const e = Math.pow(10, Math.floor(Math.log10(x)) - n + 1); return Math.round(x / e) * e; };
function syncUI() {
  $("size").value = sizeIx(cfg.L); $("size-out").textContent = fmtLen(cfg.L) + ", " + sizeLike(cfg.L);
  $("speed").value = speedIx(cfg.v); $("speed-out").textContent = fmtV(cfg.v) + (cfg.v > KK.V_MAX_SOLAR * 1.01 ? ", faster than anything real" : "");
  $("ang").value = cfg.ang; $("ang-out").textContent = cfg.ang + "° " + (cfg.ang > 80 ? "straight down" : cfg.ang < 25 ? "a glancing blow" : "from the horizontal");
  D.STUFF.forEach((s, i) => $("stuff" + i).setAttribute("aria-pressed", String(cfg.stuff === i)));
  $("pace").value = paceIx; $("pace-out").textContent = PACES[paceIx] === 0 ? "Paused" : PACES[paceIx] === 1 ? "As it comes" : PACES[paceIx] < 1 ? "1/" + 1 / PACES[paceIx] + " speed" : PACES[paceIx] + "× speed";
  D.EVENTS.forEach((e) => $("ev-" + e.key).setAttribute("aria-pressed", String(cfg.L === e.L && cfg.v === e.v && cfg.ang === e.ang && cfg.stuff === e.stuff && Math.abs(cfg.lat - e.lat) < 0.01)));
}
const setCfg = (o) => { Object.assign(cfg, o); syncUI(); if (run) fresh(); else aimText(); };
const lookAt = (lat, lon) => { E.goal.az = -lon + Math.round((E.view.az + lon) / 360) * 360; E.goal.el = clamp(lat, 10, 70); };      // turn the globe so the place faces you
$("size").addEventListener("input", (e) => setCfg({ L: roundSig(sizeOf(+e.target.value), 2) })); $("speed").addEventListener("input", (e) => setCfg({ v: roundSig(speedOf(+e.target.value), 3) })); $("ang").addEventListener("input", (e) => setCfg({ ang: +e.target.value }));
D.STUFF.forEach((s, i) => $("stuff" + i).addEventListener("click", () => setCfg({ stuff: i })));
D.EVENTS.forEach((e) => $("ev-" + e.key).addEventListener("click", () => { setCfg({ L: e.L, v: e.v, ang: e.ang, stuff: e.stuff, lat: e.lat, lon: e.lon }); lookAt(e.lat, e.lon); launch(); }));
const setPace = (i) => { paceIx = clamp(i, 0, PACES.length - 1); syncUI(); };
$("pace").addEventListener("input", (e) => setPace(+e.target.value));
$("go").addEventListener("click", () => launch()); $("reset").addEventListener("click", () => fresh());
onTap((ev) => { if (swapTo) return; if (run && run.phase !== "done") return; if (scene !== "globe") { fresh(); return; } const g = pickGlobe(ev); if (!g) return; if (run) fresh(); setCfg({ lat: Math.round(g[0] * 10) / 10, lon: Math.round(g[1] * 10) / 10 }); });
window.__fig = { E, cfg, launch, fresh, set: (o) => setCfg(o), pace: (i) => setPace(i), hold: (v) => { hold = v; }, look: lookAt, get run() { return run; }, get scene() { return scene; }, state: () => (run ? { phase: run.phase, t: run.t, regime: run.regime, Wm: run.Wm, scene, fate: run.o.fate, air: run.o.airburst, parts: parts.length } : { scene }) };
stage.addEventListener("keydown", (ev) => {
  const k = ev.key.toLowerCase(), f = { " ": () => launch(), enter: () => launch(), r: () => fresh(), arrowright: () => setCfg({ L: roundSig(sizeOf(Math.min(1000, sizeIx(cfg.L) + 12)), 2) }), arrowleft: () => setCfg({ L: roundSig(sizeOf(Math.max(0, sizeIx(cfg.L) - 12)), 2) }), arrowup: () => setCfg({ v: roundSig(speedOf(Math.min(1000, speedIx(cfg.v) + 12)), 3) }), arrowdown: () => setCfg({ v: roundSig(speedOf(Math.max(0, speedIx(cfg.v) - 12)), 3) }), m: () => setCfg({ stuff: (cfg.stuff + 1) % 3 }), g: () => setCfg({ ang: cfg.ang >= 90 ? 15 : Math.min(90, cfg.ang + 15) }), ".": () => setPace(paceIx + 1), ",": () => setPace(paceIx - 1), p: () => setPace(paceIx === 0 ? 4 : 0), "1": () => $("ev-chel").click(), "2": () => $("ev-tung").click(), "3": () => $("ev-barr").click(), "4": () => $("ev-chix").click() }[k];
  if (f) { ev.preventDefault(); f(); }
});
E.goal.zoom = 1.02; E.view.zoom = 1.02; lookAt(cfg.lat, cfg.lon); E.view.az = E.goal.az; E.view.el = E.goal.el;
syncUI(); aimText(); requestAnimationFrame(tick);


`;

const CSS = `.slide{position:relative}.slide .mark{position:absolute;top:-5px;width:2px;height:9px;margin-left:7px;background:var(--mk-warn);border-radius:1px;pointer-events:none}.slide .mark::after{content:attr(data-t);position:absolute;left:5px;top:-4px;font:600 9px var(--anatomy-mono);color:var(--mk-warn);letter-spacing:.04em;white-space:nowrap}
.ctl output{min-width:190px}.ctl-row.wide{grid-column:1/-1}
.mk-page{width:min(1280px,100% - 28px)}
.veil{position:absolute;inset:0;background:#05070b;opacity:0;pointer-events:none;transition:opacity .2s linear;border-radius:inherit}
body[data-theme=light] .veil{background:#f3f1ea}
.card{position:absolute;left:12px;top:46px;width:min(330px,42%);margin:0;padding:8px 10px;border-radius:10px;background:color-mix(in srgb,var(--anatomy-page) 80%,transparent);border:1px solid var(--mk-line);pointer-events:none;backdrop-filter:blur(3px);font:500 11.5px/1.35 var(--anatomy-mono)}
.card div{display:flex;gap:8px;justify-content:space-between;padding:1px 0}.card dt{opacity:.62;text-transform:uppercase;letter-spacing:.05em;font-size:10px;white-space:nowrap}.card dd{margin:0;text-align:right}
.mk-over .tag{font:600 11.5px var(--anatomy-mono);fill:#eaf6ff;paint-order:stroke;stroke:#04121c;stroke-width:3px;letter-spacing:.04em}
.mk-over .lead{stroke:#eaf6ff;stroke-width:1.1;fill:none;opacity:.75}
.mk-over .tag.fire{fill:#ffb36b}.mk-over .tag.blast{fill:#ff8f84}.mk-over .tag.wave{fill:#8fecff}.mk-over .tag.aim{fill:#ffffff}.mk-over .tag.scale{fill:#c9d3de;font-weight:500}
.mk-over .rule{stroke:#c9d3de;stroke-width:1.4;fill:none;opacity:.8}
body[data-theme=light] .mk-over .tag{fill:#10243a;stroke:#fff}body[data-theme=light] .mk-over .lead,body[data-theme=light] .mk-over .rule{stroke:#10243a}
body[data-theme=light] .mk-over .tag.fire{fill:#a34a00}body[data-theme=light] .mk-over .tag.blast{fill:#a3271c}body[data-theme=light] .mk-over .tag.wave{fill:#00627a}body[data-theme=light] .mk-over .tag.scale{fill:#3a4756}
@media (max-width:560px){.card{width:62%;top:auto;bottom:50px;left:8px;font-size:10px;padding:5px 7px}.card dt{font-size:8.5px}.mk-story{top:40px}.ctl output{min-width:96px;font-size:.9em}}`;

const stage = stageHtml({
  W, H, fig: "Fig 34", title: "Asteroid", xray: false,
  label: "A globe of the Earth that you tap to choose where an asteroid will land. Once launched, the view cuts to a block of countryside or of open sea, drawn to whatever scale fits what is about to happen: the asteroid streaks in, and either burns out high up, bursts in the air and flattens forest, or lands and leaves a crater, a fireball and a spreading blast, or a hole in the sea and a wave. Bigger ones are followed back out to the globe, where rings show how far the fire, the blast and the wave reach. The biggest boil the oceans, melt the surface, or break the planet into pieces.",
  keysHelp: "Asteroid: tap the globe to choose where it lands, drag to turn it; space launches, R puts the Earth back; left and right change the size, up and down the speed, G the angle, M what it is made of; 1 to 4 are real impacts; comma and full stop slow time down and speed it up, P pauses",
  extra: `<dl class="card" id="card" hidden></dl><div class="veil" aria-hidden="true"></div>`,
});

const CONTROLS = `<div class="ctl" role="group" aria-label="Asteroid controls">
  <div class="ctl-row"><span class="ctl-label">Size</span><div class="slide"><input id="size" type="range" min="0" max="1000" step="1" value="270" aria-label="Size of the asteroid, from half a metre to the size of the Earth"><i class="mark" data-t="Ceres" style="left:calc(84.7% - 13px)" title="Ceres, the largest thing in the asteroid belt: about 940 km across"></i></div><output id="size-out"></output></div>
  <div class="ctl-row"><span class="ctl-label">Speed</span><div class="slide"><input id="speed" type="range" min="0" max="1000" step="1" value="32" aria-label="Speed, from 11 km/s to 99 per cent of the speed of light"><i class="mark" data-t="real limit" style="left:calc(18.4% - 2px)" title="About 72 km/s: the Earth doing 30 km/s one way and something falling in from the edge of the solar system doing 42 the other. Past here is make-believe."></i></div><output id="speed-out"></output></div>
  <div class="ctl-row"><span class="ctl-label">Angle</span><div class="slide"><input id="ang" type="range" min="10" max="90" step="1" value="45" aria-label="Angle of approach above the horizontal"><i class="mark" data-t="likeliest" style="left:calc(43.75% - 6px)" title="45 degrees is the most likely angle"></i></div><output id="ang-out"></output></div>
  <div class="ctl-row"><span class="ctl-label">Made of</span><button type="button" id="stuff0" aria-pressed="false">Comet ice</button><button type="button" id="stuff1" aria-pressed="true">Stone</button><button type="button" id="stuff2" aria-pressed="false">Iron</button></div>
  <div class="ctl-row"><span class="ctl-label">Time</span><div class="slide"><input id="pace" type="range" min="0" max="7" step="1" value="4" aria-label="Pace: paused at the left, then slow motion, normal, and up to eight times faster"></div><output id="pace-out">As it comes</output></div>
  <div class="ctl-row"><span class="ctl-label">Run</span><button type="button" id="go" class="danger" title="Send it (Space)">Launch</button><button type="button" id="reset" title="Put the Earth back (R)">New Earth</button></div>
  <div class="ctl-row wide"><span class="ctl-label">Real ones</span><button type="button" id="ev-chel" aria-pressed="false">Chelyabinsk 2013</button><button type="button" id="ev-tung" aria-pressed="false">Tunguska 1908</button><button type="button" id="ev-barr" aria-pressed="false">Meteor Crater</button><button type="button" id="ev-chix" aria-pressed="false">Chicxulub</button></div>
</div>`;

const foot = footHtml({
  theme, slug: "asteroid",
  real: "the sums are the Earth Impact Effects Program of Collins, Melosh and Marcus (2005, with its later additions): where it breaks up and bursts, its speed at the ground, the size of the crater, the fireball and what it sets alight, the blast and what it knocks down, the size of the earthquake, the waves from a hit at sea, and how often something that energetic arrives. They were checked here against the worked examples in that paper. The four real impacts use published sizes and speeds, and the words say where the sums fall short of what really happened. The energy that binds the Earth together (2.49 × 10^32 J) and the sizes of impact that boil the oceans and melt the surface are from the sources in the README. The coastlines are Natural Earth.",
  made: "the depth of the sea (there is no chart in here: open ocean is taken at its mean of 3,682 m, shelving towards the nearest coast); how long each stage takes to play; how fast things cross the globe in the planet-wrecking cases; the way the Earth comes apart, which is only the left-over energy shared among eighty pieces; every flame, splash and puff of dust. Trees, houses and small asteroids are drawn much bigger than they are, or you would not see them. No account is taken of where people live, and none are shown. Past about 72 km/s nothing real applies: the dial just keeps the arithmetic going, with relativity.",
});
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "Asteroid", fig: "Fig 34", hint: "Tap the globe to aim, Space to launch", theme, W, H, stage, controls: CONTROLS, css: CSS, foot,
  caption: "Pick a place, a size and a speed. What happens next is the set of rules of thumb that impact scientists use to answer exactly this question, worked through for your asteroid. Most things that hit the Earth never reach the ground: stone smaller than a few tens of metres breaks up in the air and gives up its energy as a flash and a bang. Iron gets through where stone does not, and past a couple of hundred metres nothing much notices the air at all. On land it digs a hole ten to thirty times its own width and sets light to everything in sight of the fireball. At sea it punches through the water and the hole throws out a wave. Turn the dials past what is real and the same sums keep going: boil the oceans, melt the crust, and at 2.5 × 10^32 joules gravity can no longer hold the planet together.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
