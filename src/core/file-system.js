import fs from "node:fs/promises";
import path from "node:path";
import { detectLanguage, isBinaryExtension } from "./languages.js";

const DEFAULT_IGNORES = new Set([
  ".git",
  ".hg",
  ".svn",
  ".idea",
  ".vscode",
  ".cache",
  ".next",
  ".nuxt",
  ".parcel-cache",
  "node_modules",
  "vendor",
  "dist",
  "build",
  "out",
  "target",
  "coverage",
  ".venv",
  "venv",
  "__pycache__",
  ".pytest_cache",
  ".gradle",
  ".mvn",
  ".terraform"
]);

export function toPosixPath(value) {
  return value.split(path.sep).join("/");
}

export async function collectRepositoryFiles(rootPath, options = {}) {
  const root = path.resolve(rootPath);
  const maxFiles = Number(options.maxFiles ?? 2500);
  const maxFileBytes = Number(options.maxFileBytes ?? 600_000);
  const ignored = new Set([...DEFAULT_IGNORES, ...(options.ignore ?? [])]);
  const files = [];
  const skipped = {
    directories: 0,
    largeFiles: 0,
    binaryFiles: 0,
    unreadableFiles: 0,
    maxFilesHit: false
  };

  async function walk(dir) {
    if (files.length >= maxFiles) {
      skipped.maxFilesHit = true;
      return;
    }

    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      skipped.unreadableFiles += 1;
      return;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      if (files.length >= maxFiles) {
        skipped.maxFilesHit = true;
        return;
      }

      if (ignored.has(entry.name)) {
        skipped.directories += entry.isDirectory() ? 1 : 0;
        continue;
      }

      const absolutePath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(absolutePath);
        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      if (isBinaryExtension(entry.name)) {
        skipped.binaryFiles += 1;
        continue;
      }

      let stat;
      try {
        stat = await fs.stat(absolutePath);
      } catch {
        skipped.unreadableFiles += 1;
        continue;
      }

      if (stat.size > maxFileBytes) {
        skipped.largeFiles += 1;
        continue;
      }

      let content;
      try {
        content = await fs.readFile(absolutePath, "utf8");
      } catch {
        skipped.unreadableFiles += 1;
        continue;
      }

      if (content.includes("\u0000")) {
        skipped.binaryFiles += 1;
        continue;
      }

      const relativePath = toPosixPath(path.relative(root, absolutePath));
      files.push({
        absolutePath,
        path: relativePath,
        size: stat.size,
        language: detectLanguage(absolutePath),
        content
      });
    }
  }

  await walk(root);
  return { root, files, skipped };
}
