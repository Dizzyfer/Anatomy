// The built page: both themes build, the script is valid and LIVE-safe, and it loads in Chrome with no errors.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildPages, FIG, KIT } from "./build-pages.mjs";
import { open, closeBrowser, scriptOf } from "./browser.mjs";

buildPages();
test.after(closeBrowser);

test("the build writes both themes, with no em dash and no tool named", () => {
  for (const f of ["index.html", "light.html"]) {
    const html = readFileSync(join(FIG, f), "utf8");
    assert.match(html, /<title>Grid collapse/);
    assert.match(html, /Fig 39/);
    assert.ok(!html.includes(String.fromCharCode(0x2014)), f + " has no em dash");
    const TOOL = new RegExp(String.fromCharCode(99, 108, 97, 117, 100, 101), "i");
    assert.ok(!TOOL.test(html.replace(/https:\/\/github\.com\/wheresryan22\/anatomy/g, "")), f + " names no tool");
  }
  assert.match(readFileSync(join(FIG, "light.html"), "utf8"), /data-theme="light"/);
});

test("the page script passes node --check and is LIVE-safe after the engine", () => {
  const dir = mkdtempSync(join(tmpdir(), "grid-"));
  const engine = readFileSync(join(KIT, "mk2", "engine.mjs"), "utf8").replace(/^export /gm, "");
  for (const f of ["index.html", "light.html"]) {
    const s = scriptOf(readFileSync(join(FIG, f), "utf8"));
    const p = join(dir, f + ".mjs"); writeFileSync(p, s); execFileSync(process.execPath, ["--check", p]);
    const d = s.indexOf("\nconst D = ");
    assert.ok(d > 0, "has the DATA line");
    assert.equal(s.slice(0, d).trim(), engine.trim(), "everything before DATA is the engine");
    const own = s.slice(s.indexOf("\n", d + 1));
    for (const bad of ["`", "${", String.fromCharCode(92)]) assert.equal(own.indexOf(bad), -1, f + " has " + bad);
  }
});

for (const file of ["index.html", "light.html"]) {
  test(file + " loads with no console errors and draws something", async () => {
    const { page, errors } = await open(file);
    await page.evaluate(() => window.__frames(10));
    const tris = await page.evaluate(() => window.__fig.E.triCount);
    assert.ok(tris > 0, "something is drawn");
    assert.deepEqual(errors, []);
    await page.close();
  });
}
