# RepoLens

RepoLens turns a code repository into an interactive architecture map. It scans
files, resolves dependencies, ranks risky hotspots and exports a shareable HTML
report that looks good in a GitHub README, PR discussion or technical demo.

It runs with Node.js only. No database, no build step and no required npm
dependencies.

## Features

- Repository scan from a CLI or local web UI.
- Dependency graph with file, external and unresolved import nodes.
- Hotspot ranking based on complexity, fan-in, fan-out, churn and TODO markers.
- Language and directory distribution.
- Route and symbol extraction for common languages.
- Standalone HTML export that can be opened without a server.
- JSON report export for automation or CI.

## Quick Start

```bash
npm run demo
npm run serve
```

Open `http://127.0.0.1:4177` and scan `./examples/demo-repo`, or import the
generated `examples/demo-report.json`.

## CLI

```bash
node ./src/cli/index.js scan ./examples/demo-repo \
  --out ./examples/demo-report.json \
  --html ./examples/demo-report.html
```

Scan another project:

```bash
node ./src/cli/index.js scan ../my-project --html architecture.html
```

## Local Web App

```bash
npm run serve
```

The web app can scan local paths through the built-in server. It can also import
any RepoLens JSON report, which makes it useful for reports generated in CI.

## Why This Is GitHub-Friendly

RepoLens is visual, useful and easy to demonstrate. A strong GitHub repo can
include:

- screenshots of the graph and hotspot table;
- an example standalone HTML report;
- a short GIF showing scan, filter and node selection;
- CI that runs `npm test` and generates a report artifact.

## Project Layout

```text
src/core/      scanner, extractors, graph and scoring logic
src/cli/       command line entry point and HTML exporter
src/server/    local HTTP server
web/           interactive report UI
examples/      demo repository and generated reports
docs/          architecture notes
```

## Supported Signals

RepoLens extracts useful signals from JavaScript, TypeScript, Python, Java,
Kotlin, Go, Rust, C#, CSS, HTML and JSON package manifests. Other text files are
still counted and can appear in the report.

## Limitations

RepoLens uses fast static heuristics rather than full language compilers. That
keeps it portable and quick, but some dynamic imports or framework conventions
will be approximate.
