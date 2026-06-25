import fs from "node:fs/promises";
import path from "node:path";
import { renderSummary } from "./ui/report.js";

const interestingExtensions = new Set([".js", ".ts", ".py", ".go"]);

export async function scanRepository(root) {
  const files = [];

  async function walk(directory) {
    const entries = await fs.readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === "node_modules" || entry.name === ".git") {
        continue;
      }

      const absolutePath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        await walk(absolutePath);
      } else if (interestingExtensions.has(path.extname(entry.name))) {
        const content = await fs.readFile(absolutePath, "utf8");
        files.push({
          path: path.relative(root, absolutePath),
          loc: content.split(/\r?\n/).filter(Boolean).length,
          preview: content.slice(0, 120)
        });
      }
    }
  }

  await walk(root);

  return {
    root,
    files,
    summary: renderSummary({ files })
  };
}
