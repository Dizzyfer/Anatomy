// One Chrome (swiftshader) per test file, pages served over http by server.mjs, with a fake requestAnimationFrame clock
// the test steps with window.__frames(n, ms). open(file, width, height, opts) returns { page, errors }.
import { startServer } from "./server.mjs";
import { playwright, CHROME } from "./env.mjs";

const FAKE_RAF = () => {
  let q = [], t = 0;
  window.requestAnimationFrame = (f) => { q.push(f); return q.length; };
  window.cancelAnimationFrame = () => {};
  window.__frames = async (n, ms) => { for (let i = 0; i < n; i++) { t += ms || 1000 / 60; const run = q; q = []; for (const f of run) f(t); await new Promise((ok) => setTimeout(ok, 0)); } };
};
let browser = null, server = null;
export async function open(file, width = 1280, height = 900, opts = {}) {
  if (!server) server = await startServer();
  if (!browser) {
    const { chromium } = playwright();
    browser = await chromium.launch({ executablePath: CHROME, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  }
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width < 600 ? 2 : 1, hasTouch: !!opts.touch, isMobile: !!opts.touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !(opts.allow || []).some((r) => r.test(m.text()))) errors.push(m.text()); });
  if (opts.route) await opts.route(page);
  await page.addInitScript(FAKE_RAF);
  await page.goto(server.url + "/espresso-shot/" + file, { waitUntil: "load" });
  await page.waitForFunction(() => window.__fig && (window.__fig.ok || window.__fig.failed), null, { timeout: 60000 });
  await page.evaluate(() => window.__frames(3));
  return { page, errors };
}
export async function closeBrowser() { if (browser) await browser.close(); browser = null; if (server) await server.close(); server = null; }
export const scriptOf = (html) => { const a = html.indexOf('<script type="module">'), b = html.lastIndexOf("</script>"); return a > 0 && b > a ? html.slice(a + '<script type="module">'.length, b) : ""; };
