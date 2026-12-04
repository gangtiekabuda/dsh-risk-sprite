import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const file = resolve(
  import.meta.dirname,
  "../..",
  "risk-sprite-preview-en.html",
);
const server = createServer((request, response) => {
  if (request.url !== "/" && request.url !== "/index.html") {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(readFileSync(file));
});
server.listen(4173, "127.0.0.1", () =>
  console.log("Preview: http://127.0.0.1:4173"),
);
