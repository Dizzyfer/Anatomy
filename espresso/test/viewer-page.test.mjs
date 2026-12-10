// The model on the page: assets within budget, every part the page needs is there, the cutaway, and the page still
// works when the model will not load.
import test from "node:test";
import assert from "node:assert/strict";
import { statSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buildPages, FIG } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";
import { NAMES } from "./blender-contract.test.mjs";

buildPages();
test.after(closeBrowser);
const man = JSON.parse(readFileSync(join(FIG, "assets", "manifest.json"), "utf8"));
const waitModel = (page) => page.waitForFunction(() => window.__fig.model !== "loading", null, { timeout: 120000, polling: 250 });

test("the model is under 6 MB and the studio under 2 MB", () => {
  const g = statSync(join(FIG, "assets", "machine.glb")).size, h = statSync(join(FIG, "assets", "studio.hdr")).size;
  assert.ok(g < 6e6, String(g)); assert.ok(h < 2e6, String(h)); assert.equal(man.glbBytes, g);
});
test("the viewer loads the model and finds every part, with no errors", async () => {
  const { page, errors } = await open("index.html");
  await waitModel(page); await page.evaluate(() => window.__frames(5));
  const r = await page.evaluate((names) => ({ model: window.__fig.model, err: window.__fig.V.error, missing: names.filter((n) => !window.__fig.V.node(n)), env: !!window.__fig.V.scene.environment }), NAMES);
  assert.equal(r.model, "loaded", r.err); assert.deepEqual(r.missing, []); assert.equal(r.env, true);
  assert.deepEqual(errors, []);
  await page.close();
});
test("the cutaway fades the casing out, and back", async () => {
  const { page } = await open("index.html");
  await waitModel(page);
  const vis = () => page.evaluate((c) => c.map((n) => window.__fig.V.node(n).visible), man.casing);
  assert.deepEqual(await vis(), man.casing.map(() => true));
  await page.evaluate(() => window.__fig.V.setCutaway(true)); await page.evaluate(() => window.__frames(90));
  assert.deepEqual(await vis(), man.casing.map(() => false));
  await page.evaluate(() => window.__fig.V.setCutaway(false)); await page.evaluate(() => window.__frames(90));
  assert.deepEqual(await vis(), man.casing.map(() => true));
  await page.close();
});
test("without the model the page still works and says so", async () => {
  const { page, errors } = await open("index.html", 1280, 900, { route: (p) => p.route("**/machine.glb", (r) => r.fulfill({ status: 404, body: "" })), allow: [/404/, /Failed to load resource/] });
  await waitModel(page); await page.evaluate(() => window.__frames(10));
  const r = await page.evaluate(() => ({ model: window.__fig.model, note: !document.querySelector(".es-note").hidden, t: window.__fig.S.t, frames: window.__fig.three.renderer.info.render.frame }));
  assert.equal(r.model, "failed"); assert.equal(r.note, true); assert.ok(r.t > 0.1 && r.frames > 5, JSON.stringify(r));
  assert.deepEqual(errors, []);
  await page.close();
});
test("a 10 s frame gap counts as a tenth of a second", async () => {
  const { page } = await open("index.html");
  await page.evaluate(() => window.__frames(2)); await page.evaluate(() => window.__frames(1, 10000));
  assert.ok((await page.evaluate(() => window.__fig.S.lastDt)) <= 0.1);
  await page.close();
});
