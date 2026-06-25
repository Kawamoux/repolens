import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeRepository } from "../core/analyzer.js";
import { renderStandaloneReport } from "../cli/render-html.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "../..");
const webRoot = path.join(projectRoot, "web");
let latestReport = null;

const contentTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"]
]);

function send(response, status, body, contentType = "text/plain; charset=utf-8") {
  response.writeHead(status, {
    "content-type": contentType,
    "cache-control": "no-store"
  });
  response.end(body);
}

function safeLog(message) {
  if (process.env.REPOLENS_LOG !== "1") {
    return;
  }
  try {
    console.log(message);
  } catch {
    // Detached Windows processes can have an invalid stdout handle.
  }
}

async function readJsonBody(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks).toString("utf8");
  return body ? JSON.parse(body) : {};
}

async function serveStatic(requestUrl, response) {
  const routePath = requestUrl.pathname === "/" ? "/index.html" : requestUrl.pathname;
  const requested = path.resolve(webRoot, `.${routePath}`);
  if (!requested.startsWith(webRoot)) {
    send(response, 403, "Forbidden");
    return;
  }

  try {
    const body = await fs.readFile(requested);
    send(response, 200, body, contentTypes.get(path.extname(requested)) ?? "application/octet-stream");
  } catch {
    send(response, 404, "Not found");
  }
}

async function handleApi(request, requestUrl, response) {
  if (requestUrl.pathname === "/api/scan" && request.method === "GET") {
    const target = path.resolve(requestUrl.searchParams.get("path") ?? process.cwd());
    latestReport = await analyzeRepository(target, {
      maxFiles: Number(requestUrl.searchParams.get("maxFiles") ?? 2500)
    });
    send(response, 200, JSON.stringify(latestReport), "application/json; charset=utf-8");
    return;
  }

  if (requestUrl.pathname === "/api/scan" && request.method === "POST") {
    const body = await readJsonBody(request);
    const target = path.resolve(body.path ?? process.cwd());
    latestReport = await analyzeRepository(target, {
      maxFiles: Number(body.maxFiles ?? 2500)
    });
    send(response, 200, JSON.stringify(latestReport), "application/json; charset=utf-8");
    return;
  }

  if (requestUrl.pathname === "/api/export/html" && request.method === "GET") {
    if (!latestReport) {
      const target = path.resolve(requestUrl.searchParams.get("path") ?? process.cwd());
      latestReport = await analyzeRepository(target);
    }
    send(response, 200, await renderStandaloneReport(latestReport), "text/html; charset=utf-8");
    return;
  }

  send(response, 404, JSON.stringify({ error: "Unknown API route" }), "application/json; charset=utf-8");
}

const server = http.createServer(async (request, response) => {
  try {
    const requestUrl = new URL(request.url, `http://${request.headers.host}`);
    if (requestUrl.pathname.startsWith("/api/")) {
      await handleApi(request, requestUrl, response);
      return;
    }
    await serveStatic(requestUrl, response);
  } catch (error) {
    send(response, 500, JSON.stringify({ error: error.message }), "application/json; charset=utf-8");
  }
});

const port = Number(process.env.PORT ?? process.argv.find((arg) => arg.startsWith("--port="))?.split("=")[1] ?? 4177);
server.listen(port, "127.0.0.1", () => {
  safeLog(`RepoLens running at http://127.0.0.1:${port}`);
  safeLog(`Scanning default path: ${process.cwd()}`);
});
