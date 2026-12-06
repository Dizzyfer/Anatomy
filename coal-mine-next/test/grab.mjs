// Frame grabs of the built page, for looking at. Opens the page from disk (file://) in Chrome (swiftshader) and saves PNGs
// of the stage. node coal-mine-next/test/grab.mjs <outdir> [name:file:width:height:setJSON ...]
// e.g. face-dark:index.html:1280:900:{"area":"face"}  face-phone:index.html:390:844:{"area":"face"}
// The set JSON goes to __fig.set() with the tour off and the camera snapped there; "full": true grabs the whole page.
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const FIG = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const [out, ...shots] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { chromium } = createRequire("/home/claude/tools/node_modules/")("playwright");
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--allow-file-access-from-files"] });
for (const spec of shots) {
  const [name, file, w, h, ...rest] = spec.split(":");
  // the set JSON: one object for __fig.set(), or a list of them applied in turn (e.g. light it, then look somewhere)
  const sets = [].concat(JSON.parse(rest.join(":") || "{}")), set = sets[0];
  const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +w < 600 ? 2 : 1 });
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(pathToFileURL(join(FIG, file)).href, { waitUntil: "load" });
  await page.waitForFunction(() => window.__fig && window.__fig.E.triCount > 0, null, { timeout: 30000 });
  const full = set.full; delete set.full;
  await page.evaluate((list) => { window.__fig.set({ tour: false }); for (const o of list) window.__fig.set(Object.assign({ snap: true }, o)); }, sets);
  await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 400)))));
  const info = await page.evaluate(() => { const F = window.__fig; return { area: F.S.area, tris: Math.round(F.E.triCount), chunks: F.S.drawn, objs: F.S.objs, pxPerM: +(F.E.px()).toFixed(2), glMs: +F.E.ms.toFixed(1), jsMs: +(F.S.ms || 0).toFixed(2), seen: F.seen ? Object.keys(F.seen()).sort().join(",") : "", gas: (F.S.gasDrawn || 0) + "/" + (F.S.gasIn || 0), tonnes: F.shift ? +F.shift.tonnes.toFixed(1) : 0 }; });
  if (full) await page.screenshot({ path: join(out, name + ".png"), fullPage: true });
  else await page.locator(".mk-stage").screenshot({ path: join(out, name + ".png") });
  console.log(name, JSON.stringify(info), errs.length ? "ERRORS " + errs.join(" | ") : "");
  await page.close();
}
await browser.close();
