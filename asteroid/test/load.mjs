import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), "../src");

// Load plain-script source files (relative to asteroid/src/) and return the named top-level bindings.
export function load(files, names) {
  const text = files.map((f) => readFileSync(resolve(SRC, f), "utf8")).join("\n");
  return new Function(text + "\n; return {" + names.join(",") + "};")();
}

// The same, with the page's data (D) in scope, as the built page has it.
import * as DATA from "../src/data.mjs";
export function loadD(files, names) {
  const text = files.map((f) => readFileSync(resolve(SRC, f), "utf8")).join("\n");
  return new Function("D", text + "\n; return {" + names.join(",") + "};")({ ...DATA, W: 1200, H: 720 });
}
