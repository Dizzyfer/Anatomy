// Soak: four tour loops (physics, effects and Gertie running, drawing skipped), the JS heap measured after a forced
// garbage collection at the end of the first loop and the fourth. Run directly: node espresso-shot/test/soak.mjs
import { open, closeBrowser } from "./browser.mjs";

const { page, errors } = await open("index.html");
await page.waitForFunction(() => window.__fig.model !== "loading", null, { timeout: 120000, polling: 250 });
await page.evaluate(() => { window.__fig.S.noRender = true; });
const cdp = await page.context().newCDPSession(page);
const heap = async () => { await cdp.send("HeapProfiler.collectGarbage"); return (await cdp.send("Runtime.getHeapUsage")).usedSize; };
const loops = () => page.evaluate(() => window.__fig.S.tourLoops);
const until = async (n) => { while ((await loops()) < n) await page.evaluate(() => window.__frames(40, 100)); };
await until(1); const h1 = await heap();
await until(4); const h4 = await heap();
const growMB = (h4 - h1) / 1e6;
console.log(JSON.stringify({ heapAfterLoop1MB: +(h1 / 1e6).toFixed(2), heapAfterLoop4MB: +(h4 / 1e6).toFixed(2), growMB: +growMB.toFixed(2), errors }));
await closeBrowser();
process.exit(growMB < 3 && errors.length === 0 ? 0 : 1);
