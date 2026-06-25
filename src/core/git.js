import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export async function readGitChurn(rootPath) {
  try {
    const { stdout } = await execFileAsync(
      "git",
      ["-C", rootPath, "log", "--since=180 days", "--numstat", "--format=commit:%H"],
      { timeout: 5000, maxBuffer: 8 * 1024 * 1024 }
    );

    const byFile = new Map();
    let currentCommit = null;

    for (const line of stdout.split(/\r?\n/)) {
      if (line.startsWith("commit:")) {
        currentCommit = line.slice("commit:".length);
        continue;
      }

      const match = line.match(/^(\d+|-)\s+(\d+|-)\s+(.+)$/);
      if (!match) {
        continue;
      }

      const added = match[1] === "-" ? 0 : Number(match[1]);
      const deleted = match[2] === "-" ? 0 : Number(match[2]);
      const filePath = match[3].replace(/\\/g, "/");
      const entry = byFile.get(filePath) ?? { churn: 0, commits: new Set() };
      entry.churn += added + deleted;
      if (currentCommit) {
        entry.commits.add(currentCommit);
      }
      byFile.set(filePath, entry);
    }

    return Object.fromEntries(
      [...byFile.entries()].map(([filePath, value]) => [
        filePath,
        { churn: value.churn, commits: value.commits.size }
      ])
    );
  } catch {
    return {};
  }
}
