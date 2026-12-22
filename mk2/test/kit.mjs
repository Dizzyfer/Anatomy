// Shared by the figures built on the house layout: where the tools are, how to load plain-script modules, how to build a
// figure's two pages, and one Chrome (software rendering) whose clock the test steps with window.__frames(n, ms).
// PLAYWRIGHT_DIR: a folder whose node_modules holds Playwright. CHROME: the browser. ANATOMY_KIT: an Anatomy kit checkout.
import { createRequire } from "node:module";
import { cpSync, mkdirSync, copyFileSync, readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const CHROME = process.env.CHROME || "/usr/bin/google-chrome", KIT = resolve(process.env.ANATOMY_KIT || join(ROOT, "..", "kit"));
export const load = (fig, files, names) => new Function(files.map((f) => readFileSync(join(ROOT, fig, "src", f), "utf8")).join("\n") + "\n; return {" + names.join(",") + "};")();
export function buildPages(fig) {
  const out = join(KIT, "examples", fig); mkdirSync(out, { recursive: true }); cpSync(join(ROOT, "mk2"), join(KIT, "mk2"), { recursive: true });
  for (const f of readdirSync(join(ROOT, fig, "src"))) cpSync(join(ROOT, fig, "src", f), join(out, f), { recursive: true });
  for (const a of [["build.mjs"], ["build.mjs", "--light"]]) execFileSync(process.execPath, a, { cwd: out, encoding: "utf8" });
  for (const f of ["index.html", "light.html"]) copyFileSync(join(out, f), join(ROOT, fig, f));
}
const FAKE_RAF = () => {
  let qq = [], t = 0; window.requestAnimationFrame = (f) => { qq.push(f); return qq.length; }; window.cancelAnimationFrame = () => {};
  window.__frames = async (n, ms) => { for (let i = 0; i < n; i++) { t += ms || 1000 / 60; const run = qq; qq = []; for (const f of run) f(t); await new Promise((ok) => setTimeout(ok, 0)); } };
};
let browser = null;
export async function open(fig, file = "index.html", width = 1280, height = 800) {
  if (!browser) { const { chromium } = createRequire(join(resolve(process.env.PLAYWRIGHT_DIR || process.cwd()), "package.json"))("playwright"); browser = await chromium.launch({ executablePath: CHROME, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }); }
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 }), errors = [];
  page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(FAKE_RAF); await page.goto(pathToFileURL(join(ROOT, fig, file)).href, { waitUntil: "load" });
  await page.waitForFunction(() => window.__fig && window.__fig.ok, null, { timeout: 30000, polling: 200 }); await page.evaluate(() => window.__frames(3));
  return { page, errors };
}
export const closeBrowser = async () => { if (browser) await browser.close(); browser = null; };
