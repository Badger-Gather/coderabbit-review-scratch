// Local dev harness: serves the static site and mounts the Netlify
// function handlers under /.netlify/functions/<name>, translating between
// HTTP and the functions' (event) -> { statusCode, body } shape.
//   node backend/harness.mjs            (port 8940, or $PORT)
// `netlify dev` does the same job with the real platform semantics; this
// harness exists so the Playwright backend tests need no Netlify login.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FUNCTIONS = path.join(ROOT, "netlify", "functions");
const PORT = Number(process.env.PORT || 8940);

const TYPES = {
  ".html": "text/html", ".css": "text/css", ".js": "text/javascript",
  ".mjs": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2",
  ".md": "text/plain", ".txt": "text/plain",
};

async function runFunction(name, req, rawBody) {
  const file = path.join(FUNCTIONS, `${name}.mjs`);
  if (!fs.existsSync(file)) return { statusCode: 404, body: JSON.stringify({ status: "no_such_function" }) };
  const mod = await import(file);
  const url = new URL(req.url, "http://localhost");
  const event = {
    httpMethod: req.method,
    headers: req.headers,
    body: rawBody,
    isBase64Encoded: false,
    queryStringParameters: Object.fromEntries(url.searchParams),
  };
  return mod.handler(event, {});
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", async () => {
    const rawBody = Buffer.concat(chunks).toString("utf8");
    try {
      if (url.pathname.startsWith("/.netlify/functions/")) {
        const name = url.pathname.split("/").pop();
        const out = await runFunction(name, req, rawBody);
        res.writeHead(out.statusCode, out.headers || { "Content-Type": "application/json" });
        res.end(out.isBase64Encoded ? Buffer.from(out.body || "", "base64") : (out.body || ""));
        return;
      }
      // The functions tree is never static content: on Netlify it is
      // function source, and the document store inside it
      // (netlify/functions/_lib/docstore/) must not be reachable by a
      // direct URL — documents are served only by documents-download.
      if (url.pathname.startsWith("/netlify/")) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("not found");
        return;
      }
      let filePath = path.join(ROOT, url.pathname === "/" ? "index.html" : url.pathname);
      if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("not found");
        return;
      }
      res.writeHead(200, { "Content-Type": TYPES[path.extname(filePath)] || "application/octet-stream" });
      res.end(fs.readFileSync(filePath));
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "harness_error", error: String(err?.message || err) }));
    }
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`badger-gather harness on http://127.0.0.1:${PORT}`);
});
