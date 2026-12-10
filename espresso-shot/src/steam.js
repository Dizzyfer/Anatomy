// ===================== saturated water and steam =====================
// Saturation pressure and temperature from the IAPWS-IF97 region 4 equations (exact). Enthalpy and density of the
// saturated liquid and vapour from the IAPWS-IF97 steam tables every 10 °C from 20 to 200 °C, interpolated (vapour
// density on a log scale). Temperatures in °C, pressures in MPa absolute unless the name says gauge (bar).
const IF97 = [0, 0.11670521452767e4, -0.72421316703206e6, -0.17073846940092e2, 0.12020824702470e5, -0.32325550322333e7, 0.14915108613530e2, -0.48232657361591e4, 0.40511340542057e6, -0.23855557567849, 0.65017534844798e3];
function psatMPa(Tc) {
  const n = IF97, T = Tc + 273.15, th = T + n[9] / (T - n[10]);
  const A = th * th + n[1] * th + n[2], B = n[3] * th * th + n[4] * th + n[5], C = n[6] * th * th + n[7] * th + n[8];
  return Math.pow((2 * C) / (-B + Math.sqrt(B * B - 4 * A * C)), 4);
}
function tsatC(PMPa) {
  const n = IF97, b = Math.pow(PMPa, 0.25);
  const E = b * b + n[3] * b + n[6], F = n[1] * b * b + n[4] * b + n[7], G = n[2] * b * b + n[5] * b + n[8];
  const Dd = (2 * G) / (-F - Math.sqrt(F * F - 4 * E * G));
  return (n[10] + Dd - Math.sqrt((n[10] + Dd) * (n[10] + Dd) - 4 * (n[9] + n[10] * Dd))) / 2 - 273.15;
}
// T °C: h_f, h_g (kJ/kg), rho_f, rho_g (kg/m3)
const SAT = [
  [20, 83.91, 2537.4, 998.16, 0.01731], [30, 125.73, 2555.6, 995.61, 0.03040], [40, 167.53, 2573.5, 992.18, 0.05124],
  [50, 209.34, 2591.3, 987.96, 0.08308], [60, 251.18, 2608.8, 983.16, 0.1303], [70, 293.07, 2626.1, 977.73, 0.1982],
  [80, 335.02, 2643.0, 971.77, 0.2934], [90, 377.04, 2659.5, 965.30, 0.4239], [100, 419.17, 2675.6, 958.35, 0.5982],
  [110, 461.42, 2691.1, 950.95, 0.8268], [120, 503.81, 2705.9, 943.11, 1.1217], [130, 546.38, 2720.1, 934.83, 1.4968],
  [140, 589.16, 2733.4, 926.13, 1.9665], [150, 632.18, 2745.9, 917.01, 2.5481], [160, 675.47, 2757.4, 907.45, 3.2615],
  [170, 719.08, 2767.9, 897.45, 4.1294], [180, 763.05, 2777.2, 887.00, 5.1767], [190, 807.43, 2785.3, 876.08, 6.4310],
  [200, 852.27, 2792.0, 864.66, 7.8584],
];
function satAt(Tc, col, log) {
  const t = Math.max(0, Math.min(SAT.length - 1.000001, (Tc - 20) / 10)), i = Math.floor(t), u = t - i, a = SAT[i][col], b = SAT[i + 1][col];
  // below 20 °C extrapolate the first interval (cold water)
  const uu = Tc < 20 ? (Tc - 20) / 10 : u;
  return log ? Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * uu) : a + (b - a) * uu;
}
const hf = (Tc) => satAt(Tc, 1), hg = (Tc) => satAt(Tc, 2), rhof = (Tc) => satAt(Tc, 3), rhog = (Tc) => satAt(Tc, 4, true);
const cpw = (Tc) => hf(Tc + 0.5) - hf(Tc - 0.5);
const ATM = 0.101325;
const gauge = (PMPa) => (PMPa - ATM) * 10, absMPa = (barg) => ATM + barg / 10;
