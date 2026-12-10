// One Chrome (swiftshader) for a test file. Pages open from disk with a fake requestAnimationFrame clock that the test
// steps with window.__frames(n, ms). open(file, width, height) returns { page, errors }.
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { FIG } from "./build-pages.mjs";
import { playwright, CHROME } from "./env.mjs";

const FAKE_RAF = () => {
  let q = [], t = 0;
  window.requestAnimationFrame = (f) => { q.push(f); return q.length; };
  window.cancelAnimationFrame = () => {};
  window.__frames = async (n, ms) => { for (let i = 0; i < n; i++) { t += ms || 1000 / 60; const run = q; q = []; for (const f of run) f(t); await new Promise((ok) => setTimeout(ok, 0)); } };
};
let browser = null;
export async function open(file, width = 1280, height = 900) {
  if (!browser) {
    const { chromium } = playwright();
    browser = await chromium.launch({ executablePath: CHROME, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  }
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: width < 600 ? 2 : 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(FAKE_RAF);
  await page.goto(pathToFileURL(join(FIG, file)).href, { waitUntil: "load" });
  await page.waitForFunction(() => window.__fig && window.__fig.E.ok, null, { timeout: 30000 });
  await page.evaluate(() => window.__frames(3));
  return { page, errors };
}
export async function closeBrowser() { if (browser) await browser.close(); browser = null; }
export const scriptOf = (html) => { const a = html.indexOf('<script type="module">'), b = html.lastIndexOf("</script>"); return a > 0 && b > a ? html.slice(a + '<script type="module">'.length, b) : ""; };
