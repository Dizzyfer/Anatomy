// ===================== Gertie at the pumped storage station =====================
// She stands by the powerhouse in her hard hat. When the grid goes dark her hat goes (it always does). In the black start
// the diesel that should turn the first unit over will not crank, so she runs a treadmill generator that gives it the kick.
// Supercow: the treadmill is the one made-up joke. Everything after the kick is the island's physics.
const GT_U = 0.8; // map units per metre: she is drawn far bigger than life, like the buildings
const GT_POS = [-25.5, 6.8];
const gtMul = (A, B) => { const o = new Array(12); for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]; o[9 + r] = A[r * 3] * B[9] + A[r * 3 + 1] * B[10] + A[r * 3 + 2] * B[11] + A[9 + r]; } return o; };
const gtT = (x, y, z) => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
const gtS = (s, sz) => [s, 0, 0, 0, s, 0, 0, 0, sz === undefined ? s : sz, 0, 0, 0];
const gtRz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1, 0, 0, 0]; };
const gtRy = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c, 0, 0, 0]; };
const gtRx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c, 0, 0, 0]; };
function makeTread(K, lt) {
  const { box, cyl, tube } = K, kit = gertieKit("stand", 1), BELT = 0.42 * GT_U, LEN = 3.6 * GT_U, HW = 0.9 * GT_U;
  const x0 = GT_POS[0], y0 = GT_POS[1], steel = lt ? "#8d949a" : "#5f666c";
  const tread = [
    box(x0 - LEN / 2, x0 + LEN / 2, y0 - HW, y0 + HW, 0, BELT - 0.08, lt ? "#6f6c66" : "#3c3b39", { mat: "satin" }),
    box(x0 - LEN / 2 + 0.1, x0 + LEN / 2 - 0.1, y0 - HW + 0.12, y0 + HW - 0.12, BELT - 0.08, BELT, "#18181a", { mat: "rubber" }),
    box(x0 + LEN / 2 - 0.1, x0 + LEN / 2 + 1.0, y0 - 0.5, y0 + 0.5, 0, 0.9, "#c9482f", { mat: "paint" }), // the generator
    tube([[x0 + LEN / 2 + 0.6, y0, 0.9], [x0 + LEN / 2 + 1.5, y0 + 0.6, 0.3], [-30, 7.6, 0.25]], 0.06, "#1d1d20", { seg: 6, mat: "rubber" }), // the cable to the diesel
  ];
  for (const s of [-1, 1]) tread.push(tube([[x0 - LEN / 2 + 0.3, y0 + s * HW, 0], [x0 - LEN / 2 + 0.3, y0 + s * HW, 1.6 * GT_U], [x0 + LEN / 2 - 0.3, y0 + s * HW, 1.6 * GT_U], [x0 + LEN / 2 - 0.3, y0 + s * HW, 0]], 0.05, steel, { seg: 6, mat: "steel" }));
  const hat0 = gertieHatM(kit);
  // where she is: standing on the belt facing the generator (+x); running, she bobs and leans in
  const body = (t, running) => { const bob = running ? Math.abs(Math.sin(t * 11)) * 0.16 : 0, lean = running ? -0.12 + Math.sin(t * 11) * 0.03 : 0; return gtMul(gtT(x0 - 0.5, y0, BELT + bob), gtMul(gtRy(lean), gtS(GT_U))); };
  const hatFly = (u, h0) => { const p = [h0[0] - 3.2 * u, h0[1] + 2.2 * u, h0[2] + 3.6 * u - 4.4 * u * u]; return gtMul(gtT(p[0], p[1], Math.max(0.05, p[2])), gtMul(gtRz(u * 7), gtMul(gtRx(u * 5), gtS(GT_U)))); };
  return {
    tread,
    // the objects to draw. st: { hat: "on" | "fly" | "off", hatT (s since it left), running }
    objs(t, st) {
      const B = body(t, st.running), out = [{ cache: "gt-tread", rev: 0, parts: () => tread }, { cache: "gt-body", rev: 0, m: B, parts: () => gertieAll(kit, { hat: false }) }];
      if (st.hat === "on") out.push({ cache: "gt-hat", rev: 0, m: gtMul(B, hat0), parts: () => gertieHat(1) });
      else {
        const h0 = gtMul(B, hat0).slice(9), u = Math.min(1, st.hatT / 0.9);
        if (u < 1) out.push({ cache: "gt-hatfly", rev: 0, m: hatFly(u, h0), parts: () => gertieHat(1, false) });
        else { const p = [h0[0] - 3.2, h0[1] + 2.2, 0.02]; out.push({ cache: "gt-hatflat", rev: 0, m: gtMul(gtT(p[0], p[1], p[2]), gtS(GT_U, GT_U * 0.22)), parts: () => gertieHat(1, false) }); }
      }
      // the belt moving under her
      if (st.running) { const stripes = []; for (let i = 0; i < 6; i++) { const x = x0 - LEN / 2 + 0.2 + (((i / 6) * (LEN - 0.4) + t * 3.5) % (LEN - 0.4)); stripes.push(box(x, x + 0.12, y0 - HW + 0.14, y0 + HW - 0.14, BELT, BELT + 0.01, "#444448", { mat: "matte" })); } out.push({ parts: stripes }); }
      return out;
    },
  };
}
