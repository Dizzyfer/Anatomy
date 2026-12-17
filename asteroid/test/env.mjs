// Where the tests find their tools, from the environment:
// - PLAYWRIGHT_DIR: a folder whose node_modules holds Playwright (default: the folder the tests are run from);
// - CHROME: the Chrome executable Playwright drives (default /usr/bin/google-chrome);
// - ANATOMY_KIT: an Anatomy kit checkout with this repo's mk2/ copied in (default: ../kit beside this repo).
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const CHROME = process.env.CHROME || "/usr/bin/google-chrome";
export const KIT = resolve(process.env.ANATOMY_KIT || process.env.KIT || join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "kit"));
export const playwright = () => createRequire(join(resolve(process.env.PLAYWRIGHT_DIR || process.cwd()), "package.json"))("playwright");
