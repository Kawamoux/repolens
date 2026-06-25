import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "../..");

function safeJson(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export async function renderStandaloneReport(report) {
  const [html, css, js] = await Promise.all([
    fs.readFile(path.join(projectRoot, "web", "index.html"), "utf8"),
    fs.readFile(path.join(projectRoot, "web", "styles.css"), "utf8"),
    fs.readFile(path.join(projectRoot, "web", "app.js"), "utf8")
  ]);

  return html
    .replace('<link rel="stylesheet" href="./styles.css">', `<style>${css}</style>`)
    .replace(
      '<script type="module" src="./app.js"></script>',
      `<script>window.__REPOLENS_REPORT__ = ${safeJson(report)};</script>\n<script type="module">${js}</script>`
    );
}
