# RepoLens Architecture

RepoLens is intentionally dependency-light. The scanner, HTTP server and report
exporter use only built-in Node.js modules, which makes the project easy to run
inside CI, classrooms, locked-down machines and fresh clones.

## Pipeline

1. `src/core/file-system.js` walks a repository and reads text files.
2. `src/core/extractors.js` extracts imports, symbols, routes, TODO markers and
   heuristic complexity from each file.
3. `src/core/analyzer.js` resolves local dependencies, ranks hotspots and emits
   the report schema.
4. `src/cli/index.js` writes JSON or a standalone HTML report.
5. `src/server/index.js` exposes the same analyzer through a local HTTP API.
6. `web/app.js` renders the report as an interactive repository map.

## Report Schema

The generated report is a plain JSON object:

- `summary`: counts for files, LOC, dependencies, languages and cycles.
- `languages`: language distribution.
- `directories`: top-level directory distribution.
- `graph.nodes`: file, external and missing dependency nodes.
- `graph.edges`: dependency edges with `internal`, `external` or `missing` kind.
- `files`: enriched file metrics.
- `hotspots`: files sorted by risk score.
- `cycles`: internal dependency cycles.
- `insights`: short human-readable observations.

## Risk Score

The risk score is a review-priority heuristic. It combines complexity, fan-in,
fan-out, recent Git churn, TODO markers and file size. It is not a correctness
claim; it is a fast way to decide where a human reviewer should look first.
