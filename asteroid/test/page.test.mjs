import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";

buildPages();
test.after(closeBrowser);
test("page opens with no errors and draws", async () => {
  for (const f of ["index.html", "light.html"]) {
    const { page, errors } = await open(f);
    await page.evaluate(() => window.__frames(5));
    const r = await page.evaluate(() => ({ ok: !!window.__fig.E.ok, tris: window.__fig.E.triCount }));
    assert.equal(r.ok, true); assert.ok(r.tris > 0, String(r.tris)); assert.deepEqual(errors, []);
    await page.close();
  }
});
