import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), "../src");

// Load plain-script source files (relative to coal-mine-next/src/) and return the named top-level bindings.
export function load(files, names) {
  const text = files.map((f) => readFileSync(resolve(SRC, f), "utf8")).join("\n");
  return new Function(text + "\n; return {" + names.join(",") + "};")();
}
