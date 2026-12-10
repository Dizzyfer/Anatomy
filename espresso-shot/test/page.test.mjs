// The page: it loads, three.js draws, nothing errors.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";

buildPages();
test.after(closeBrowser);

test("the page loads, three.js renders a frame, no errors", async () => {
  for (const f of ["index.html", "light.html"]) {
    const { page, errors } = await open(f);
    const r = await page.evaluate(() => { const c = document.querySelector(".mk-stage canvas.es-gl"), s = document.querySelector(".mk-stage").getBoundingClientRect(), b = c.getBoundingClientRect(); return { ok: window.__fig.ok, frames: window.__fig.three.renderer.info.render.frame, cw: b.width, sw: s.width, ch: b.height, sh: s.height }; });
    assert.equal(r.ok, true, f);
    assert.ok(r.frames > 0, "drew " + r.frames);
    assert.ok(Math.abs(r.cw - r.sw) < 2 && Math.abs(r.ch - r.sh) < 2, JSON.stringify(r));
    assert.deepEqual(errors, [], f);
    await page.close();
  }
});
