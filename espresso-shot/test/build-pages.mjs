// Build the page in both themes: copy src/ into an Anatomy kit checkout (examples/espresso-shot/), run build.mjs there
// (it imports the kit's iso-kit.mjs and mk2/ from the checkout), and copy index.html and light.html back into espresso-shot/.
// KIT is the kit checkout with this repo's mk2/ copied in (ANATOMY_KIT, test/env.mjs). Run directly (node espresso-shot/test/build-pages.mjs) or
// import buildPages() from a test.
import { cpSync, mkdirSync, readdirSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const FIG = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export { KIT } from "./env.mjs";
import { KIT } from "./env.mjs";

export function buildPages() {
  const out = join(KIT, "examples", "espresso-shot");
  mkdirSync(out, { recursive: true });
  for (const f of readdirSync(join(FIG, "src"))) cpSync(join(FIG, "src", f), join(out, f), { recursive: true });
  const log = [];
  for (const args of [["build.mjs"], ["build.mjs", "--light"]]) log.push(execFileSync(process.execPath, args, { cwd: out, encoding: "utf8" }).trim());
  for (const f of ["index.html", "light.html"]) copyFileSync(join(out, f), join(FIG, f));
  return log;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(buildPages().join("\n"));
