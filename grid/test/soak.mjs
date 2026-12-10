// Soak: run the demo tour round four times and print the JS heap after each loop. node grid/test/soak.mjs
import { open, closeBrowser } from "./browser.mjs";
const { page, errors } = await open("index.html");
const cdp = await page.context().newCDPSession(page);
await cdp.send("Performance.enable");
const heap = async () => { await cdp.send("HeapProfiler.collectGarbage"); const m = await cdp.send("Performance.getMetrics"); return m.metrics.find((x) => x.name === "JSHeapUsedSize").value / 1e6; };
let loops = 0, wasD = false;
const out = [];
while (loops < 4) {
  await page.evaluate(async () => { window.__mk2skip = true; for (let i = 0; i < 300; i += 50) await window.__frames(50); });
  const c = await page.evaluate(() => window.__fig.S.tourCase);
  if (c === 4) wasD = true; // D is the fifth case
  if (wasD && c === 0) { wasD = false; loops++; out.push(+(await heap()).toFixed(2)); console.log("loop", loops, "heap MB", out[out.length - 1]); }
}
console.log("growth 2 to 4:", (out[3] - out[1]).toFixed(2), "MB", errors.length ? "ERRORS " + errors.join(" | ") : "no errors");
await page.close(); await closeBrowser();
