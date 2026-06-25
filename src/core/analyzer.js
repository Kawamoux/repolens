import path from "node:path";
import { collectRepositoryFiles } from "./file-system.js";
import { extractFileFacts } from "./extractors.js";
import { isSourceLanguage } from "./languages.js";
import { readGitChurn } from "./git.js";

const SOURCE_EXTENSIONS = ["", ".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx", ".py", ".java", ".kt", ".go", ".rs", ".cs", ".css", ".scss", ".html", ".json"];

function posixDirname(filePath) {
  const dir = path.posix.dirname(filePath);
  return dir === "." ? "" : dir;
}

function normalizeSpecifier(specifier) {
  return specifier.replace(/\\/g, "/").replace(/\/+$/, "");
}

function firstPackageSegment(specifier) {
  if (specifier.startsWith("@")) {
    return specifier.split("/").slice(0, 2).join("/");
  }
  return specifier.split(/[/:]/)[0];
}

function makeIndexes(filesWithFacts) {
  const pathSet = new Set(filesWithFacts.map((file) => file.path));
  const byPackageSymbol = new Map();
  const byModulePath = new Map();

  for (const file of filesWithFacts) {
    const withoutExt = file.path.replace(/\.[^.]+$/, "");
    byModulePath.set(withoutExt, file.path);
    byModulePath.set(withoutExt.replace(/\/index$/, ""), file.path);

    if (file.facts.packageName) {
      byModulePath.set(file.facts.packageName.replace(/\./g, "/"), file.path);
    }

    for (const symbol of file.facts.symbols) {
      if (file.facts.packageName) {
        byPackageSymbol.set(`${file.facts.packageName}.${symbol}`, file.path);
      }
    }
  }

  return { pathSet, byPackageSymbol, byModulePath };
}

function resolveRelativeImport(fromPath, specifier, indexes) {
  const base = posixDirname(fromPath);
  const normalized = normalizeSpecifier(path.posix.normalize(path.posix.join(base, specifier)));
  const candidates = [];

  for (const ext of SOURCE_EXTENSIONS) {
    candidates.push(`${normalized}${ext}`);
  }

  for (const ext of SOURCE_EXTENSIONS.filter(Boolean)) {
    candidates.push(`${normalized}/index${ext}`);
  }

  return candidates.find((candidate) => indexes.pathSet.has(candidate)) ?? null;
}

function resolveModuleImport(specifier, indexes) {
  const normalized = normalizeSpecifier(specifier);
  const pathish = normalized.replace(/\./g, "/");
  const directCandidates = [
    normalized,
    pathish,
    normalized.replace(/\.[^.]+$/, ""),
    pathish.replace(/\.[^.]+$/, "")
  ];

  for (const candidate of directCandidates) {
    if (indexes.byModulePath.has(candidate)) {
      return indexes.byModulePath.get(candidate);
    }
  }

  if (indexes.byPackageSymbol.has(normalized)) {
    return indexes.byPackageSymbol.get(normalized);
  }

  return null;
}

function resolveDependency(filePath, specifier, indexes) {
  if (!specifier || specifier.startsWith("http://") || specifier.startsWith("https://")) {
    return { target: `external:${specifier}`, kind: "external" };
  }

  if (specifier.startsWith(".") || specifier.startsWith("/")) {
    const target = resolveRelativeImport(filePath, specifier, indexes);
    return target
      ? { target, kind: "internal" }
      : { target: `missing:${specifier}`, kind: "missing" };
  }

  const internalTarget = resolveModuleImport(specifier, indexes);
  if (internalTarget) {
    return { target: internalTarget, kind: "internal" };
  }

  return { target: `external:${firstPackageSegment(specifier)}`, kind: "external" };
}

function tally(items, keyFn) {
  const map = new Map();
  for (const item of items) {
    const key = keyFn(item);
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function detectCycles(nodes, edges) {
  const graph = new Map(nodes.map((node) => [node.id, []]));
  for (const edge of edges.filter((edge) => edge.kind === "internal")) {
    graph.get(edge.source)?.push(edge.target);
  }

  const cycles = [];
  const visiting = new Set();
  const visited = new Set();
  const stack = [];

  function visit(node) {
    if (cycles.length >= 20) {
      return;
    }
    if (visiting.has(node)) {
      const cycleStart = stack.indexOf(node);
      if (cycleStart >= 0) {
        cycles.push([...stack.slice(cycleStart), node]);
      }
      return;
    }
    if (visited.has(node)) {
      return;
    }

    visiting.add(node);
    stack.push(node);
    for (const next of graph.get(node) ?? []) {
      visit(next);
    }
    stack.pop();
    visiting.delete(node);
    visited.add(node);
  }

  for (const node of nodes.map((entry) => entry.id)) {
    visit(node);
  }

  return cycles;
}

function topDirectories(files) {
  const counts = new Map();
  for (const file of files) {
    const first = file.path.includes("/") ? file.path.split("/")[0] : ".";
    const current = counts.get(first) ?? { files: 0, loc: 0, complexity: 0 };
    current.files += 1;
    current.loc += file.facts.loc;
    current.complexity += file.facts.complexity;
    counts.set(first, current);
  }
  return [...counts.entries()]
    .map(([name, value]) => ({ name, ...value }))
    .sort((a, b) => b.files - a.files || b.loc - a.loc)
    .slice(0, 12);
}

function createInsights({ files, edges, cycles, languages, hotspots }) {
  const insights = [];
  const sourceFiles = files.filter((file) => isSourceLanguage(file.language));
  const externalEdges = edges.filter((edge) => edge.kind === "external");
  const missingEdges = edges.filter((edge) => edge.kind === "missing");
  const highestComplexity = [...files].sort((a, b) => b.facts.complexity - a.facts.complexity)[0];

  insights.push({
    title: "Architecture map ready",
    body: `RepoLens scanned ${files.length} files and mapped ${edges.length} dependency edges across ${languages.length} languages.`
  });

  if (sourceFiles.length > 0) {
    insights.push({
      title: "Source surface",
      body: `${sourceFiles.length} files look like source code. The rest are docs, config or support files.`
    });
  }

  if (highestComplexity) {
    insights.push({
      title: "Most complex file",
      body: `${highestComplexity.path} has heuristic complexity ${highestComplexity.facts.complexity}.`
    });
  }

  if (hotspots[0]) {
    insights.push({
      title: "Review first",
      body: `${hotspots[0].path} is the top risk hotspot because it combines complexity, fan-in, fan-out, churn or TODO markers.`
    });
  }

  if (cycles.length > 0) {
    insights.push({
      title: "Cycle warning",
      body: `${cycles.length} internal dependency cycle${cycles.length === 1 ? "" : "s"} detected. Cycles make refactors and tests harder.`
    });
  }

  if (missingEdges.length > 0) {
    insights.push({
      title: "Unresolved imports",
      body: `${missingEdges.length} relative import${missingEdges.length === 1 ? "" : "s"} could not be resolved to a local file.`
    });
  }

  if (externalEdges.length > 0) {
    const topExternal = tally(externalEdges, (edge) => edge.target.replace("external:", ""))[0];
    insights.push({
      title: "External gravity",
      body: `${topExternal.name} is the most referenced external dependency in the scanned files.`
    });
  }

  return insights;
}

export async function analyzeRepository(rootPath, options = {}) {
  const startedAt = Date.now();
  const collected = await collectRepositoryFiles(rootPath, options);
  const gitChurn = await readGitChurn(collected.root);

  const files = collected.files.map((file) => ({
    ...file,
    facts: extractFileFacts(file)
  }));

  const indexes = makeIndexes(files);
  const edges = [];
  const externalNodes = new Map();
  const missingNodes = new Map();

  for (const file of files) {
    for (const dependency of file.facts.dependencies) {
      const resolved = resolveDependency(file.path, dependency, indexes);
      edges.push({
        source: file.path,
        target: resolved.target,
        kind: resolved.kind,
        specifier: dependency
      });

      if (resolved.kind === "external") {
        externalNodes.set(resolved.target, {
          id: resolved.target,
          label: resolved.target.replace("external:", ""),
          type: "external",
          language: "External"
        });
      }

      if (resolved.kind === "missing") {
        missingNodes.set(resolved.target, {
          id: resolved.target,
          label: resolved.target.replace("missing:", ""),
          type: "missing",
          language: "Missing"
        });
      }
    }
  }

  const fanIn = new Map();
  const fanOut = new Map();
  for (const edge of edges) {
    fanOut.set(edge.source, (fanOut.get(edge.source) ?? 0) + 1);
    fanIn.set(edge.target, (fanIn.get(edge.target) ?? 0) + 1);
  }

  const fileNodes = files.map((file) => {
    const churn = gitChurn[file.path]?.churn ?? 0;
    const commits = gitChurn[file.path]?.commits ?? 0;
    const normalizedChurn = Math.min(30, Math.log10(churn + 1) * 8);
    const riskScore = Math.round(
      file.facts.complexity * 2.2 +
        (fanIn.get(file.path) ?? 0) * 1.4 +
        (fanOut.get(file.path) ?? 0) * 1.1 +
        normalizedChurn +
        file.facts.todos.length * 4 +
        Math.min(18, file.facts.loc / 80)
    );

    return {
      id: file.path,
      label: path.posix.basename(file.path),
      type: "file",
      path: file.path,
      language: file.language,
      loc: file.facts.loc,
      size: file.size,
      complexity: file.facts.complexity,
      churn,
      commits,
      fanIn: fanIn.get(file.path) ?? 0,
      fanOut: fanOut.get(file.path) ?? 0,
      riskScore,
      symbols: file.facts.symbols.slice(0, 20),
      routes: file.facts.routes,
      todos: file.facts.todos
    };
  });

  const nodes = [
    ...fileNodes,
    ...externalNodes.values(),
    ...missingNodes.values()
  ];

  const internalFileNodes = fileNodes.map((node) => ({ id: node.id }));
  const cycles = detectCycles(internalFileNodes, edges);
  const languages = tally(files, (file) => file.language);
  const directories = topDirectories(files);
  const hotspots = [...fileNodes]
    .sort((a, b) => b.riskScore - a.riskScore || b.complexity - a.complexity)
    .slice(0, 25);

  const report = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    root: collected.root,
    summary: {
      files: files.length,
      sourceFiles: files.filter((file) => isSourceLanguage(file.language)).length,
      loc: files.reduce((sum, file) => sum + file.facts.loc, 0),
      dependencies: edges.length,
      internalDependencies: edges.filter((edge) => edge.kind === "internal").length,
      externalDependencies: edges.filter((edge) => edge.kind === "external").length,
      unresolvedDependencies: edges.filter((edge) => edge.kind === "missing").length,
      languages: languages.length,
      cycles: cycles.length,
      skipped: collected.skipped
    },
    languages,
    directories,
    graph: {
      nodes,
      edges
    },
    files: fileNodes,
    hotspots,
    cycles,
    insights: []
  };

  report.insights = createInsights({
    files,
    edges,
    cycles,
    languages,
    hotspots
  });

  return report;
}
