// The built page: both themes build, the page script is valid and LIVE-safe, and it loads in a real browser and draws.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, statSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve, extname } from "node:path";
import { buildPages, FIG, KIT } from "./build-pages.mjs";

const ROOT = resolve(FIG, "..");
const GROUPS = ["belt", "miner", "shuttle", "feeder", "drill", "stoppings", "brattice", "fanW", "fanF", "doors", "skip", "refuge"];
const scriptOf = (html) => {
  const a = html.indexOf('<script type="module">'), b = html.lastIndexOf("</script>");
  assert.ok(a > 0 && b > a, "page has a module script");
  return html.slice(a + '<script type="module">'.length, b);
};

const t0 = Date.now() - 1000;
buildPages();

test("the build writes index.html and light.html", () => {
  for (const f of ["index.html", "light.html"]) {
    const p = join(FIG, f);
    assert.ok(statSync(p).mtimeMs >= t0, f + " was written by this build");
    const html = readFileSync(p, "utf8");
    assert.match(html, /<title>Coal mine/);
    assert.match(html, /Fig 38/);
    assert.ok(!html.includes(String.fromCharCode(0x2014)), f + " has no em dash");
  }
  assert.match(readFileSync(join(FIG, "light.html"), "utf8"), /data-theme="light"/);
});

test("the page script passes node --check", () => {
  const dir = mkdtempSync(join(tmpdir(), "coal-"));
  for (const f of ["index.html", "light.html"]) {
    const p = join(dir, f + ".mjs");
    writeFileSync(p, scriptOf(readFileSync(join(FIG, f), "utf8")));
    execFileSync(process.execPath, ["--check", p]);
  }
});

test("the page's own script has no backtick, dollar-brace or backslash outside __DATA__", () => {
  const engine = readFileSync(join(KIT, "mk2", "engine.mjs"), "utf8").replace(/^export /gm, "");
  for (const f of ["index.html", "light.html"]) {
    const s = scriptOf(readFileSync(join(FIG, f), "utf8"));
    const d = s.indexOf("\nconst D = ");
    assert.ok(d > 0, "has the DATA line");
    assert.equal(s.slice(0, d).trim(), engine.trim(), "everything before DATA is the engine, unchanged");
    const own = s.slice(s.indexOf("\n", d + 1));
    assert.ok(own.length > 2000, "the figure's own code follows DATA");
    for (const [bad, what] of [["`", "backtick"], ["${", "dollar-brace"], [String.fromCharCode(92), "backslash"]]) {
      const i = own.indexOf(bad);
      assert.equal(i, -1, f + ": " + what + " at ..." + own.slice(Math.max(0, i - 60), i + 20));
    }
    assert.ok(own.includes("function buildNet("), "net.js is inlined");
  }
});

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };
function serve() {
  return new Promise((ok) => {
    const srv = createServer((req, res) => {
      const p = join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
      if (!p.startsWith(ROOT)) { res.writeHead(403).end(); return; }
      try { const b = readFileSync(p.endsWith("/") ? p + "index.html" : p); res.writeHead(200, { "content-type": TYPES[extname(p)] || "application/octet-stream" }).end(b); }
      catch { res.writeHead(404).end(); }
    });
    srv.listen(0, "127.0.0.1", () => ok(srv));
  });
}

test("loads in Chrome with no page errors and draws the mine", async () => {
  const require = createRequire("/home/claude/tools/node_modules/");
  const { chromium } = require("playwright");
  const srv = await serve(), base = "http://127.0.0.1:" + srv.address().port;
  const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    for (const f of ["index.html", "light.html"]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      const errs = [];
      page.on("pageerror", (e) => errs.push(e.message));
      page.on("console", (m) => { if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) errs.push(m.text()); });
      page.on("response", (r) => { if (r.status() >= 400 && !r.url().endsWith("/favicon.ico")) errs.push(r.status() + " " + r.url()); });
      await page.goto(base + "/coal-mine/" + f, { waitUntil: "load" });
      await page.waitForFunction(() => window.__fig && window.__fig.E && window.__fig.E.triCount > 0, null, { timeout: 30000 });
      await page.waitForTimeout(800);
      const info = await page.evaluate((names) => {
        const F = window.__fig;
        return { ok: F.E.ok, tris: F.E.triCount, api: ["set", "reset", "marks"].every((k) => typeof F[k] === "function") && typeof F.S === "object",
          missing: names.filter((n) => !F.parts || !F.parts[n]), marks: Array.isArray(F.marks()) };
      }, GROUPS);
      assert.equal(info.ok, true, f + ": WebGL2 engine running");
      assert.ok(info.api && info.marks, f + ": __fig has S, set, reset, marks");
      assert.deepEqual(info.missing, [], f + ": named groups");
      // a non-empty canvas: the stage with the canvas showing differs from the stage with it hidden
      const stage = page.locator(".mk-stage");
      const on = await stage.screenshot();
      await page.evaluate(() => { document.querySelector(".mk-gl").style.visibility = "hidden"; });
      const off = await stage.screenshot();
      await page.evaluate(() => { document.querySelector(".mk-gl").style.visibility = ""; });
      const diff = await page.evaluate(async ([a, b]) => {
        const px = async (s) => { const im = await createImageBitmap(await (await fetch("data:image/png;base64," + s)).blob()); const c = new OffscreenCanvas(im.width, im.height), g = c.getContext("2d"); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height).data; };
        const A = await px(a), B = await px(b); let n = 0;
        for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 24) n++;
        return n / (A.length / 4);
      }, [on.toString("base64"), off.toString("base64")]);
      assert.ok(diff > 0.05, f + ": the canvas draws something (" + (diff * 100).toFixed(1) + "% of the stage)");
      assert.deepEqual(errs, [], f + ": page errors");
      await page.close();
    }
  } finally { await browser.close(); srv.close(); }
});
