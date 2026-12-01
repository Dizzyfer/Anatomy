// Truth: the ship. Dimensions, draught, displacement, the sixteen compartments and the deck each bulkhead stopped at are from the British
// Wreck Commissioner's report (1912). Crush strength of the bow is one number fitted to the builder's own evidence at that inquiry
// (Edward Wilding: a square hit at about 22 knots folds 80 to 100 ft of bow). Iceberg sizes and masses are the Canadian Ice Service classes.
// Toy: the hull shape (drawn by eye to hit the right displacement), deck sheer, how leaky a dented seam is, how freely water gets past a
// bulkhead top, where the hull snaps, how the helm answers, and where the berg sat relative to the bow. Depth of the sea is squashed.
const FT = 0.3048, KN = 0.514444;
const SHIP = {
  L: 269.1, LBP: 259.8, B: 28.19, T: 10.54, DISP: 52310 * 1016.05, DC: 19.74, DBOAT: 28.2, FUN: 53.3,
  E_WL: 11 * FT, D_WL: 20 * FT,                                   // E and D decks above the load waterline, amidships
  COMP_FT: [46, 45, 51, 51, 54, 57, 57, 57, 60, 35, 69, 57, 63, 54, 57],      // stem to A, A to B ... O to P; the afterpeak is whatever is left
  NAMES: ["Forepeak", "Hold 1", "Hold 2", "Hold 3", "Boiler room 6", "Boiler room 5", "Boiler room 4", "Boiler room 3", "Boiler room 2", "Boiler room 1", "Engine room", "Turbine room", "Electric engines", "Tunnel", "Tunnel", "Afterpeak"],
  BULK: "ABCDEFGHJKLMNOP", TOP: "DDEEEEEEEDDDDDD",                // which deck each of the fifteen bulkheads ran up to
  PERM: [0.6, 0.63, 0.63, 0.63, 0.85, 0.85, 0.85, 0.85, 0.85, 0.85, 0.85, 0.85, 0.85, 0.7, 0.7, 0.6],      // how much of each space water can actually fill
  SHEER_F: 2.6, SHEER_A: 1.2,                                     // decks rise towards the ends (toy)
  K_STEEL: 52.6e6, S0: 3.57, SX: 24.4, SP: 0.39, SMAX: 6.0        // crush: force = K x steel area at the fold, area = S0 (x / SX)^SP up to SMAX
};
const NIGHT = { kn: 22.5, sea: 0, berg: 3, helm: 1 };
const BERG = { LEN: [5, 12, 40, 110, 170, 210], HGT: [1, 3.5, 10, 23, 55, 85], NAME: ["Growler", "Bergy bit", "Small berg", "Medium berg", "Large berg", "Very large berg"] };
const SEA = { HS: [0, 0.3, 0.9, 1.9, 3.3, 5.5, 8.5], NAME: ["Flat calm", "Ripples", "Slight", "Moderate", "Rough", "Very rough", "Storm"] };
const PHYS = { RHO: 1025, G: 9.81, CD_HOLE: 0.6, SEAM_GAP: 0.26, SEAM_D0: 0.02, TEAR: 1.6, SPILL_W: 0.019, DOWN_W: 0.03, M_ULT: 3.3e9, BOILER_G: 0.57, SIGHT: 460, AIM: 0.856, DEPTH: 100, ICE_SHARE: 0.1, ICE_T: 1.0e6, ICE_Q0: 7.0e7, ICE_QA: -0.45, ICE_QB: 2.1, ICE_QBE: 1.19, SKIN: 4, SLOP: 0.6, SPAWN: 140 };
