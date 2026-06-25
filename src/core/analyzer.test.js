import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeRepository } from "./analyzer.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "../..");
const demoRoot = path.join(projectRoot, "examples", "demo-repo");

const report = await analyzeRepository(demoRoot);

assert.equal(report.schemaVersion, 1);
assert.ok(report.summary.files >= 5, "demo repo should include several files");
assert.ok(report.summary.loc > 20, "demo repo should have meaningful LOC");
assert.ok(report.graph.nodes.some((node) => node.type === "file"), "file nodes should be present");
assert.ok(report.graph.edges.length > 0, "dependency edges should be present");
assert.ok(report.hotspots.length > 0, "hotspots should be ranked");
assert.ok(report.insights.length >= 3, "insights should be generated");

const indexNode = report.files.find((file) => file.path.endsWith("index.js"));
assert.ok(indexNode, "index.js should be present");
assert.ok(indexNode.fanOut >= 1, "index.js should point at local modules");

console.log("RepoLens analyzer tests passed.");
