#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { analyzeRepository } from "../core/analyzer.js";
import { renderStandaloneReport } from "./render-html.js";

function printHelp() {
  console.log(`
RepoLens

Usage:
  repolens scan <path> [--out report.json] [--html report.html] [--max-files 2500]
  repolens help

Examples:
  node ./src/cli/index.js scan ./examples/demo-repo --out demo.json --html demo.html
  node ./src/cli/index.js scan .. --max-files 1200 --html architecture.html
`);
}

function parseArgs(argv) {
  const [command = "help", ...rest] = argv.slice(2);
  const positionals = [];
  const flags = {};

  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];
    if (!token.startsWith("--")) {
      positionals.push(token);
      continue;
    }

    const key = token.slice(2);
    const next = rest[index + 1];
    if (next && !next.startsWith("--")) {
      flags[key] = next;
      index += 1;
    } else {
      flags[key] = true;
    }
  }

  return { command, positionals, flags };
}

async function writeJson(filePath, report) {
  await fs.mkdir(path.dirname(path.resolve(filePath)), { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
}

async function writeHtml(filePath, report) {
  await fs.mkdir(path.dirname(path.resolve(filePath)), { recursive: true });
  const html = await renderStandaloneReport(report);
  await fs.writeFile(filePath, html, "utf8");
}

function printSummary(report) {
  console.log(`RepoLens scanned ${report.summary.files} files in ${report.durationMs}ms`);
  console.log(`LOC: ${report.summary.loc}`);
  console.log(`Dependencies: ${report.summary.dependencies} (${report.summary.internalDependencies} internal, ${report.summary.externalDependencies} external)`);
  console.log(`Hotspot: ${report.hotspots[0]?.path ?? "none"}`);
}

async function run() {
  const { command, positionals, flags } = parseArgs(process.argv);

  if (command === "help" || flags.help) {
    printHelp();
    return;
  }

  if (command !== "scan") {
    console.error(`Unknown command: ${command}`);
    printHelp();
    process.exitCode = 1;
    return;
  }

  const targetPath = path.resolve(positionals[0] ?? ".");
  const maxFiles = Number(flags["max-files"] ?? 2500);
  const report = await analyzeRepository(targetPath, { maxFiles });

  if (flags.out) {
    await writeJson(flags.out, report);
    console.log(`JSON report written to ${path.resolve(flags.out)}`);
  }

  if (flags.html) {
    await writeHtml(flags.html, report);
    console.log(`HTML report written to ${path.resolve(flags.html)}`);
  }

  if (!flags.out && !flags.html) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printSummary(report);
  }
}

run().catch((error) => {
  console.error(error.stack ?? error.message);
  process.exitCode = 1;
});
