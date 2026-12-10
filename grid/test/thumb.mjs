// The gallery thumbnail: case B a few seconds after the stages fire, the whole country in view, the meter showing.
// node grid/test/thumb.mjs <out.png>
import { open, closeBrowser } from "./browser.mjs";
const out = process.argv[2];
const { page, errors } = await open("index.html", 1280, 900);
await page.click('[data-act="trip3"]');
await page.evaluate(async () => { window.__mk2skip = true; for (let i = 0; i < 500; i += 50) await window.__frames(50); window.__mk2skip = false; await window.__frames(4); });
await page.addStyleTag({ content: ".mk-tools,.mk-hint,.mk-story,.mk-read{display:none!important}" });
await page.evaluate(() => window.__frames(2));
await page.locator(".mk-stage").screenshot({ path: out });
console.log(errors.length ? "ERRORS " + errors.join(" | ") : "ok");
await page.close(); await closeBrowser();
