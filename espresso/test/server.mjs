// A static file server over the repo root, for page tests: module scripts and fetch do not work from file://.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".glb": "model/gltf-binary", ".hdr": "application/octet-stream", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg" };
export function startServer(root = ROOT) {
  return new Promise((ok) => {
    const srv = createServer(async (req, res) => {
      if (req.url === "/favicon.ico") { res.writeHead(204); res.end(); return; }
      const p = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([.][.][/\\])+/, "");
      try { const body = await readFile(join(root, p)); res.writeHead(200, { "content-type": TYPES[extname(p)] || "application/octet-stream" }); res.end(body); }
      catch { res.writeHead(404); res.end("not found"); }
    });
    srv.listen(0, "127.0.0.1", () => ok({ url: "http://127.0.0.1:" + srv.address().port, close: () => new Promise((d) => srv.close(d)), srv }));
  });
}
