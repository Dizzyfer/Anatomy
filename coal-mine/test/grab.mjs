// Frame grabs of the built page, for looking at. Serves the repo over http, opens the page in Chrome (swiftshader) and saves PNGs.
// node coal-mine/test/grab.mjs <outdir> [name:file:width:height:setJSON ...]
// e.g. section:index.html:1280:900:{}  faces:index.html:1280:900:{"look":"faces"}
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
  if (Object.keys(set).length) await page.evaluate((o) => window.__fig.set(o), set);
  await page.waitForFunction(() => { const E = window.__fig.E, v = E.view, g = E.goal, o = v.off || [0, 0, 0], q = g.off || [0, 0, 0]; return Math.abs(v.zoom - g.zoom) < 0.01 && Math.abs(v.az - g.az) < 0.1 && Math.abs(v.el - g.el) < 0.1 && Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]) < 0.1; }, null, { timeout: 120000, polling: 250 });
  await page.waitForTimeout(1200);
  const info = await page.evaluate(() => ({ tris: Math.round(window.__fig.E.triCount), zoom: window.__fig.E.view.zoom.toFixed(2), ms: window.__fig.E.ms.toFixed(1) }));
  await page.locator(".mk-stage").screenshot({ path: join(out, name + ".png") });
  if (set.full) await page.screenshot({ path: join(out, name + "-page.png"), fullPage: true });
  console.log(name, JSON.stringify(info), errs.length ? "ERRORS " + errs.join(" | ") : "no errors");
  await page.close();
}
await browser.close(); srv.close();
