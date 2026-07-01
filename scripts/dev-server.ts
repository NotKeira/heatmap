import { createReadStream } from "node:fs";
import { access } from "node:fs/promises";
import { createServer, request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const distDir = resolve(root, "dist");
const port = Number(process.env.PORT ?? "5173");
const apiUpstream = new URL(process.env.API_UPSTREAM ?? "http://localhost:8787");

const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".svg": "image/svg+xml"
};

const server = createServer(async (req, res) => {
  const url = req.url ?? "/";
  if (url.startsWith("/api/")) {
    const proxyRequest = (apiUpstream.protocol === "https:" ? httpsRequest : httpRequest)(
      {
        protocol: apiUpstream.protocol,
        hostname: apiUpstream.hostname,
        port: apiUpstream.port,
        method: req.method,
        path: url,
        headers: req.headers
      },
      (proxyResponse) => {
        res.writeHead(proxyResponse.statusCode ?? 502, proxyResponse.headers);
        proxyResponse.pipe(res);
      }
    );
    proxyRequest.on("error", () => {
      res.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: "API upstream is unavailable" }));
    });
    req.pipe(proxyRequest);
    return;
  }

  const safePath = normalize(url.split("?")[0]).replace(/^(\.\.[/\\])+/, "");
  const requested = safePath === "/" ? "index.html" : safePath;
  const filePath = join(distDir, requested);

  try {
    await access(filePath);
    const type = mime[extname(filePath)] ?? "application/octet-stream";
    res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" });
    createReadStream(filePath).pipe(res);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found. Run `pnpm build` first.");
  }
});

server.listen(port, () => {
  process.stdout.write(
    `Heatmap simulator serving at http://localhost:${port} (API upstream: ${apiUpstream.origin})\n`
  );
});
