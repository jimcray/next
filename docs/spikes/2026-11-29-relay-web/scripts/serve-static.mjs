// Static SPA server for the hosted web build: files from <dir>, everything else -> index.html.
// Usage: node serve-static.mjs <dir> <port> [cert.pem key.pem]  (cert and key serve HTTPS)
import * as NodeHttp from "node:http";
import * as NodeHttps from "node:https";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
const [dir, port, cert, key] = process.argv.slice(2);
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
};
const handler = (req, res) => {
  const url = new URL(req.url, "http://x");
  let file = NodePath.join(dir, decodeURIComponent(url.pathname));
  if (!file.startsWith(dir) || !NodeFS.existsSync(file) || NodeFS.statSync(file).isDirectory())
    file = NodePath.join(dir, "index.html");
  console.log(req.method, url.pathname);
  res.writeHead(200, {
    "content-type": types[NodePath.extname(file)] ?? "application/octet-stream",
  });
  NodeFS.createReadStream(file).pipe(res);
};
(cert
  ? NodeHttps.createServer(
      { cert: NodeFS.readFileSync(cert), key: NodeFS.readFileSync(key) },
      handler,
    )
  : NodeHttp.createServer(handler)
).listen(Number(port), "127.0.0.1", () =>
  console.log("hosted web on", port, cert ? "(https)" : ""),
);
