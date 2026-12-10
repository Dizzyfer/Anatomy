// Frame grabs of the built page, for looking at: node grid/test/grab.mjs <outdir> name:file:width:height:frames[:js]
// Opens the page from disk with the fake rAF clock, runs js (if given) and steps that many frames, then saves the stage.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { open, closeBrowser } from "./browser.mjs";

const [out, ...shots] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
for (const spec of shots) {
  const [name, file, w, h, n, ...js] = spec.split(":");
  const { page, errors } = await open(file, +w, +h);
  if (js.length) await page.evaluate(js.join(":"));
  // step without drawing (swiftshader is slow), then draw a few frames so the picture is current
  await page.evaluate(async (n) => { window.__mk2skip = true; for (let i = 0; i < n; i += 50) await window.__frames(Math.min(50, n - i)); window.__mk2skip = false; await window.__frames(4); }, Math.max(0, (+n || 10) - 4));
  await page.locator(".mk-stage").screenshot({ path: join(out, name + ".png") });
  console.log(name, errors.length ? "ERRORS " + errors.join(" | ") : "ok");
  await page.close();
}
await closeBrowser();
