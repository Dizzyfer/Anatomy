// Frame grabs of the built page, for looking at. Serves the repo over http, opens the page in Chrome (swiftshader) and saves PNGs.
// node coal-mine/test/grab.mjs <outdir> [name:file:width:height:setJSON ...]
// e.g. section:index.html:1280:900:{}  faces:index.html:1280:900:{"look":"faces"}
// The shift: "ff" fast-forwards that many sim seconds and pauses it there (so the frame is a known moment), "speed" sets the
// time speed index, "run" lets it run on for that many ms of real time first, and "steps" takes more frames, fast-forwarding
// that many sim seconds before each (saved as name-1.png, name-2.png ...) to show motion. "sw" sets switches (setSw) first;
// "pocket" hits a gas pocket of that many m3 after the fast-forward, then runs "ff2" more sim seconds. "light" lights it
// at the miner face (or at cell "lightAt") and runs the explosion "blastT" sim seconds the way the page does (blastFF: the
// chase camera and slow motion follow it); "bsteps" then takes more frames, running the explosion that many seconds before each.
import { readFileSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join, resolve, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png" };
const [out, ...shots] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const srv = createServer((req, res) => {
  const p = join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
  let b; try { b = readFileSync(p); } catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": TYPES[extname(p)] || "application/octet-stream" }).end(b);
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const base = "http://127.0.0.1:" + srv.address().port + "/coal-mine/";
const { chromium } = createRequire("/home/claude/tools/node_modules/")("playwright");
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const spec of shots) {
  const [name, file, w, h, ...rest] = spec.split(":");
  const set = JSON.parse(rest.join(":") || "{}");
  const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +w < 600 ? 2 : 1 });
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(base + file, { waitUntil: "load" });
  await page.waitForFunction(() => window.__fig && window.__fig.E.triCount > 0, null, { timeout: 30000 });
  // switches first ("sw": { brattice: false, monitor: "covered", ... }), then "pocket" m3 hit after the fast-forward and "ff2" more sim seconds
  if (set.sw) await page.evaluate((o) => { for (const k in o.sw) window.__fig.setSw(k, o.sw[k]); }, set);
  if (set.ff !== undefined) await page.evaluate((o) => { const F = window.__fig; F.pause(true); F.reset(); F.ff(o.ff); if (o.pocket) { F.pocket(o.pocket); F.ff(o.ff2 || 0); } }, set);
  // "light": light it after the fast-forward (where "set" aims, or the miner face), then run the explosion "blastT" sim seconds
  if (set.light) await page.evaluate((o) => { const F = window.__fig; F.pause(true); F.light(o.lightAt); F.blastFF(o.blastT || 1); }, set);
  // "burst": [dp, T, x0] sets a still pocket of air by hand (__fig.burst, for tests and grabs) and runs it "blastT" seconds
  // "launch": press the Cow launch tube button, then run it "blastT" seconds
  if (set.launch) await page.evaluate((o) => { const F = window.__fig; F.pause(true); document.querySelector("#launch").click(); F.blastFF(o.blastT || 1); }, set);
  if (set.burst) await page.evaluate((o) => { const F = window.__fig; F.pause(true); F.burst(o.burst[0], o.burst[1], o.burst[2]); F.blastFF(o.blastT || 1); }, set);
  if (set.speed !== undefined) await page.evaluate((o) => window.__fig.setSpeed(o.speed), set);
  // set() aims the camera (and hands it back from the chase), so only when the shot asks for a view
  if (["look", "az", "el", "zoom", "at"].some((k) => set[k] !== undefined)) await page.evaluate((o) => window.__fig.set(o), set);
  const settle = () => page.waitForFunction(() => { const E = window.__fig.E, v = E.view, g = E.goal, o = v.off || [0, 0, 0], q = g.off || [0, 0, 0]; return Math.abs(v.zoom - g.zoom) < 0.01 && Math.abs(v.az - g.az) < 0.1 && Math.abs(v.el - g.el) < 0.1 && Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]) < 0.15; }, null, { timeout: 120000, polling: 250 });
  await settle();
  await page.waitForTimeout(1200);
  const info = await page.evaluate(() => { const F = window.__fig, r = F.ops && F.ops(); return { gas: F.V && r ? { miner: +(F.V.ch4[r.miner.cell] * 100).toFixed(2), sensor: +(F.sensor() * 100).toFixed(2), held: +F.V.total().toFixed(1) } : null, tris: Math.round(F.E.triCount), zoom: F.E.view.zoom.toFixed(2), ms: F.E.ms.toFixed(1), cpu: F.E.cpu.toFixed(1), t: r && Math.round(r.t), tonnes: r && r.tonnes, miner: r && r.miner.state, skip: r && r.skip.phase, lumps: r && r.belt.parcels.length, blast: F.blast && F.S.blast ? F.blast() : null, gertie: F.gertie ? (({ mode, fate, z, vOut, landV, text }) => ({ mode, fate, z, vOut, landV, text }))(F.gertie()) : null }; });
  if (set.run) { await page.evaluate(() => window.__fig.pause(false)); await page.waitForTimeout(set.run); }
  const drawn = () => page.evaluate(() => new Promise((ok) => { window.__fig.S.dirty = true; const go = () => (window.__fig.S.dirty ? requestAnimationFrame(go) : requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 300)))); go(); }));
  await drawn();
  await page.locator(".mk-stage").screenshot({ path: join(out, name + ".png") });
  for (let i = 0; i < (set.steps || []).length; i++) {
    await page.evaluate((d) => window.__fig.ff(d), set.steps[i]); await drawn();
    await page.locator(".mk-stage").screenshot({ path: join(out, name + "-" + (i + 1) + ".png") });
  }
  for (let i = 0; i < (set.bsteps || []).length; i++) {
    await page.evaluate((d) => window.__fig.blastFF(d), set.bsteps[i]); await drawn(); await settle(); await drawn();
    await page.locator(".mk-stage").screenshot({ path: join(out, name + "-b" + (i + 1) + ".png") });
  }
  if (set.full) await page.screenshot({ path: join(out, name + "-page.png"), fullPage: true });
  console.log(name, JSON.stringify(info), errs.length ? "ERRORS " + errs.join(" | ") : "no errors");
  await page.close();
}
await browser.close(); srv.close();
