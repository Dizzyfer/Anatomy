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
  await page.evaluate((n) => window.__frames(n), +n || 10);
  await page.locator(".mk-stage").screenshot({ path: join(out, name + ".png") });
  console.log(name, errors.length ? "ERRORS " + errors.join(" | ") : "ok");
  await page.close();
}
await closeBrowser();
