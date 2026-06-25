const state = {
  report: null,
  activeView: "overview",
  selectedNodeId: null,
  filter: ""
};

const demoReport = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  root: "demo",
  durationMs: 0,
  summary: {
    files: 4,
    sourceFiles: 4,
    loc: 132,
    dependencies: 6,
    internalDependencies: 4,
    externalDependencies: 2,
    unresolvedDependencies: 0,
    languages: 2,
    cycles: 0,
    skipped: {}
  },
  languages: [
    { name: "JavaScript", count: 3 },
    { name: "Python", count: 1 }
  ],
  directories: [{ name: "src", files: 4, loc: 132, complexity: 22 }],
  graph: {
    nodes: [
      { id: "src/index.js", label: "index.js", type: "file", language: "JavaScript", loc: 24, complexity: 4, riskScore: 19, fanIn: 0, fanOut: 3, symbols: ["main"] },
      { id: "src/scanner.js", label: "scanner.js", type: "file", language: "JavaScript", loc: 46, complexity: 8, riskScore: 32, fanIn: 1, fanOut: 2, symbols: ["scanRepository"] },
      { id: "src/report.js", label: "report.js", type: "file", language: "JavaScript", loc: 38, complexity: 6, riskScore: 24, fanIn: 2, fanOut: 0, symbols: ["renderReport"] },
      { id: "src/storage.py", label: "storage.py", type: "file", language: "Python", loc: 24, complexity: 4, riskScore: 17, fanIn: 1, fanOut: 0, symbols: ["save_snapshot"] },
      { id: "external:express", label: "express", type: "external", language: "External" }
    ],
    edges: [
      { source: "src/index.js", target: "src/scanner.js", kind: "internal", specifier: "./scanner.js" },
      { source: "src/index.js", target: "src/report.js", kind: "internal", specifier: "./report.js" },
      { source: "src/index.js", target: "external:express", kind: "external", specifier: "express" },
      { source: "src/scanner.js", target: "src/report.js", kind: "internal", specifier: "./report.js" },
      { source: "src/scanner.js", target: "src/storage.py", kind: "internal", specifier: "./storage.py" }
    ]
  },
  files: [],
  hotspots: [],
  cycles: [],
  insights: [
    { title: "Demo mode", body: "Start the local server or import a JSON report to inspect a real repository." }
  ]
};
demoReport.files = demoReport.graph.nodes.filter((node) => node.type === "file");
demoReport.hotspots = [...demoReport.files].sort((a, b) => b.riskScore - a.riskScore);

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

function formatNumber(value) {
  return new Intl.NumberFormat().format(value ?? 0);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function filteredFiles() {
  const report = state.report;
  if (!report) {
    return [];
  }
  const query = state.filter.trim().toLowerCase();
  if (!query) {
    return report.files;
  }
  return report.files.filter((file) => {
    const haystack = [
      file.path,
      file.language,
      ...(file.symbols ?? []),
      ...(file.routes ?? [])
    ].join(" ").toLowerCase();
    return haystack.includes(query);
  });
}

function filteredNodeIds() {
  const ids = new Set(filteredFiles().map((file) => file.id));
  if (!state.filter.trim()) {
    return new Set(state.report?.graph.nodes.map((node) => node.id) ?? []);
  }
  for (const edge of state.report?.graph.edges ?? []) {
    if (ids.has(edge.source)) {
      ids.add(edge.target);
    }
    if (ids.has(edge.target)) {
      ids.add(edge.source);
    }
  }
  return ids;
}

function riskClass(score) {
  if (score >= 40) {
    return "high";
  }
  if (score >= 24) {
    return "medium";
  }
  return "";
}

function setStatus(message) {
  $("#status-line").textContent = message;
}

function setReport(report) {
  state.report = report;
  state.selectedNodeId = report.hotspots?.[0]?.id ?? report.files?.[0]?.id ?? null;
  $("#repo-subtitle").textContent = report.root ?? "Repository intelligence map";
  render();
}

function renderSummary() {
  const summary = state.report?.summary;
  const metrics = [
    ["Files", summary?.files],
    ["LOC", summary?.loc],
    ["Deps", summary?.dependencies],
    ["Cycles", summary?.cycles],
    ["External", summary?.externalDependencies],
    ["Unresolved", summary?.unresolvedDependencies]
  ];

  $("#summary-grid").innerHTML = metrics
    .map(([label, value]) => `
      <div class="metric">
        <strong>${formatNumber(value)}</strong>
        <span>${label}</span>
      </div>
    `)
    .join("");
}

function renderSelection() {
  const report = state.report;
  const node = report?.graph.nodes.find((entry) => entry.id === state.selectedNodeId);
  if (!node) {
    $("#selection-panel").innerHTML = `
      <h2>No selection</h2>
      <p>Select a file or dependency node in the graph.</p>
    `;
    return;
  }

  const outgoing = report.graph.edges.filter((edge) => edge.source === node.id);
  const incoming = report.graph.edges.filter((edge) => edge.target === node.id);
  const tags = [
    node.language,
    node.type,
    node.loc ? `${node.loc} LOC` : null,
    node.complexity ? `C${node.complexity}` : null,
    node.riskScore ? `Risk ${node.riskScore}` : null
  ].filter(Boolean);

  $("#selection-panel").innerHTML = `
    <h2>${escapeHtml(node.label ?? node.id)}</h2>
    <p>${escapeHtml(node.path ?? node.id)}</p>
    <div class="tag-list">${tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}</div>
    <p><strong>${incoming.length}</strong> incoming, <strong>${outgoing.length}</strong> outgoing</p>
    ${(node.symbols?.length ?? 0) > 0 ? `<div class="tag-list">${node.symbols.slice(0, 10).map((item) => `<span class="tag">${escapeHtml(item)}</span>`).join("")}</div>` : ""}
    ${(node.routes?.length ?? 0) > 0 ? `<p>Routes: ${node.routes.map(escapeHtml).join(", ")}</p>` : ""}
    ${(node.todos?.length ?? 0) > 0 ? `<p>Markers: ${node.todos.map(escapeHtml).join(", ")}</p>` : ""}
  `;
}

function renderBars(items, valueKey = "count") {
  const max = Math.max(1, ...items.map((item) => item[valueKey] ?? 0));
  return `
    <div class="bar-list">
      ${items.map((item, index) => `
        <div class="bar-row">
          <span>${escapeHtml(item.name)}</span>
          <div class="bar-track"><div class="bar-fill" style="width: ${Math.max(4, ((item[valueKey] ?? 0) / max) * 100)}%; background: ${["#2563eb", "#0f766e", "#b45309", "#be123c", "#6d28d9"][index % 5]}"></div></div>
          <strong>${formatNumber(item[valueKey])}</strong>
        </div>
      `).join("")}
    </div>
  `;
}

function renderOverview() {
  const report = state.report;
  $("#overview-view").innerHTML = `
    <div class="overview-grid">
      <section class="panel">
        <div class="panel-header"><h2>Dependency Map</h2><span>${formatNumber(report.graph.nodes.length)} nodes</span></div>
        <div class="panel-body">${renderGraph()}</div>
      </section>
      <section class="panel">
        <div class="panel-header"><h2>Insights</h2><span>${formatNumber(report.durationMs)}ms</span></div>
        <div class="panel-body insight-list">
          ${report.insights.map((insight) => `
            <div class="insight">
              <strong>${escapeHtml(insight.title)}</strong>
              <span>${escapeHtml(insight.body)}</span>
            </div>
          `).join("")}
        </div>
      </section>
      <section class="panel">
        <div class="panel-header"><h2>Languages</h2><span>${formatNumber(report.summary.languages)}</span></div>
        <div class="panel-body">${renderBars(report.languages.slice(0, 10))}</div>
      </section>
      <section class="panel">
        <div class="panel-header"><h2>Directories</h2><span>Top areas</span></div>
        <div class="panel-body">${renderBars(report.directories.slice(0, 10), "files")}</div>
      </section>
    </div>
  `;
}

function nodeRadius(node) {
  if (node.type !== "file") {
    return 8;
  }
  return Math.max(7, Math.min(22, 7 + (node.riskScore ?? 0) / 5));
}

function layoutGraph(nodes, width, height) {
  const centerX = width / 2;
  const centerY = height / 2;
  const fileNodes = nodes.filter((node) => node.type === "file");
  const otherNodes = nodes.filter((node) => node.type !== "file");
  const maxRisk = Math.max(1, ...fileNodes.map((node) => node.riskScore ?? 0));

  const positions = new Map();
  fileNodes.forEach((node, index) => {
    const angle = (Math.PI * 2 * index) / Math.max(1, fileNodes.length) - Math.PI / 2;
    const riskPull = 1 - ((node.riskScore ?? 0) / maxRisk) * 0.35;
    const radius = Math.min(width, height) * (0.27 + (index % 3) * 0.06) * riskPull;
    positions.set(node.id, {
      x: centerX + Math.cos(angle) * radius,
      y: centerY + Math.sin(angle) * radius
    });
  });

  otherNodes.forEach((node, index) => {
    const angle = (Math.PI * 2 * index) / Math.max(1, otherNodes.length) + Math.PI / 5;
    const radius = Math.min(width, height) * 0.44;
    positions.set(node.id, {
      x: centerX + Math.cos(angle) * radius,
      y: centerY + Math.sin(angle) * radius
    });
  });

  return positions;
}

function renderGraph() {
  const report = state.report;
  if (!report) {
    return `<div class="empty-state">No report loaded.</div>`;
  }

  const allowedIds = filteredNodeIds();
  const nodes = report.graph.nodes.filter((node) => allowedIds.has(node.id)).slice(0, 160);
  const nodeSet = new Set(nodes.map((node) => node.id));
  const edges = report.graph.edges.filter((edge) => nodeSet.has(edge.source) && nodeSet.has(edge.target)).slice(0, 320);
  const width = 1200;
  const height = 760;
  const positions = layoutGraph(nodes, width, height);

  if (nodes.length === 0) {
    return `<div class="empty-state">No graph nodes match this filter.</div>`;
  }

  return `
    <div class="graph-wrap">
      <svg class="graph-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Repository dependency graph">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#9aa8b8"></path>
          </marker>
        </defs>
        ${edges.map((edge) => {
          const source = positions.get(edge.source);
          const target = positions.get(edge.target);
          if (!source || !target) {
            return "";
          }
          return `<line class="edge ${edge.kind}" x1="${source.x}" y1="${source.y}" x2="${target.x}" y2="${target.y}" marker-end="url(#arrow)"><title>${escapeHtml(edge.source)} -> ${escapeHtml(edge.specifier)}</title></line>`;
        }).join("")}
        ${nodes.map((node) => {
          const point = positions.get(node.id);
          const radius = nodeRadius(node);
          const selected = node.id === state.selectedNodeId ? " is-selected" : "";
          return `
            <g>
              <circle class="node ${node.type}${selected}" data-node-id="${escapeHtml(node.id)}" cx="${point.x}" cy="${point.y}" r="${radius}">
                <title>${escapeHtml(node.id)}</title>
              </circle>
              <text class="node-label" x="${point.x + radius + 4}" y="${point.y + 4}">${escapeHtml(node.label ?? node.id).slice(0, 34)}</text>
            </g>
          `;
        }).join("")}
      </svg>
    </div>
  `;
}

function renderGraphView() {
  $("#graph-view").innerHTML = `
    <section class="panel">
      <div class="panel-header"><h2>Interactive Graph</h2><span>Click nodes for details</span></div>
      <div class="panel-body">${renderGraph()}</div>
    </section>
  `;
}

function renderHotspots() {
  const queryIds = new Set(filteredFiles().map((file) => file.id));
  const hotspots = state.report.hotspots.filter((file) => queryIds.has(file.id));
  $("#hotspots-view").innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Risk</th>
            <th>File</th>
            <th>Language</th>
            <th>Complexity</th>
            <th>Fan in</th>
            <th>Fan out</th>
            <th>Churn</th>
          </tr>
        </thead>
        <tbody>
          ${hotspots.map((file) => `
            <tr data-select-file="${escapeHtml(file.id)}">
              <td class="risk ${riskClass(file.riskScore)}">${formatNumber(file.riskScore)}</td>
              <td>${escapeHtml(file.path)}</td>
              <td>${escapeHtml(file.language)}</td>
              <td>${formatNumber(file.complexity)}</td>
              <td>${formatNumber(file.fanIn)}</td>
              <td>${formatNumber(file.fanOut)}</td>
              <td>${formatNumber(file.churn)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderFiles() {
  const files = filteredFiles().sort((a, b) => a.path.localeCompare(b.path));
  $("#files-view").innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>File</th>
            <th>Language</th>
            <th>LOC</th>
            <th>Risk</th>
            <th>Symbols</th>
          </tr>
        </thead>
        <tbody>
          ${files.map((file) => `
            <tr data-select-file="${escapeHtml(file.id)}">
              <td>${escapeHtml(file.path)}</td>
              <td>${escapeHtml(file.language)}</td>
              <td>${formatNumber(file.loc)}</td>
              <td class="risk ${riskClass(file.riskScore)}">${formatNumber(file.riskScore)}</td>
              <td>${escapeHtml((file.symbols ?? []).slice(0, 6).join(", "))}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function bindDynamicEvents() {
  $$(".node").forEach((node) => {
    node.addEventListener("click", () => {
      state.selectedNodeId = node.dataset.nodeId;
      render();
    });
  });

  $$("[data-select-file]").forEach((row) => {
    row.addEventListener("click", () => {
      state.selectedNodeId = row.dataset.selectFile;
      state.activeView = "graph";
      render();
    });
  });
}

function render() {
  if (!state.report) {
    return;
  }

  renderSummary();
  renderSelection();
  renderOverview();
  renderGraphView();
  renderHotspots();
  renderFiles();

  $$(".view").forEach((view) => view.classList.toggle("is-active", view.id === `${state.activeView}-view`));
  $$(".tab").forEach((tab) => tab.classList.toggle("is-active", tab.dataset.view === state.activeView));

  setStatus(`Report generated ${new Date(state.report.generatedAt).toLocaleString()} from ${state.report.root}`);
  bindDynamicEvents();
}

async function scanPath(pathValue) {
  const button = $("#scan-button");
  button.disabled = true;
  setStatus(`Scanning ${pathValue}...`);
  try {
    const response = await fetch("/api/scan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: pathValue })
    });
    if (!response.ok) {
      throw new Error(await response.text());
    }
    setReport(await response.json());
  } catch (error) {
    setStatus(`Could not scan from browser: ${error.message}`);
  } finally {
    button.disabled = false;
  }
}

function bindStaticEvents() {
  $("#scan-form").addEventListener("submit", (event) => {
    event.preventDefault();
    scanPath($("#path-input").value || ".");
  });

  $$(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      state.activeView = tab.dataset.view;
      render();
    });
  });

  $("#filter-input").addEventListener("input", (event) => {
    state.filter = event.target.value;
    render();
  });

  $("#import-input").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    const text = await file.text();
    setReport(JSON.parse(text));
  });

  $("#download-json").addEventListener("click", () => {
    if (!state.report) {
      return;
    }
    download("repolens-report.json", `${JSON.stringify(state.report, null, 2)}\n`, "application/json");
  });

  $("#download-html").addEventListener("click", async () => {
    if (!state.report) {
      return;
    }
    try {
      const response = await fetch("/api/export/html");
      if (!response.ok) {
        throw new Error("server export unavailable");
      }
      download("repolens-report.html", await response.text(), "text/html");
    } catch {
      setStatus("Use the CLI --html option to create a standalone HTML export.");
    }
  });
}

async function boot() {
  bindStaticEvents();
  if (window.__REPOLENS_REPORT__) {
    setReport(window.__REPOLENS_REPORT__);
    return;
  }

  if (location.protocol.startsWith("http")) {
    try {
      const response = await fetch("/api/scan?path=.");
      if (response.ok) {
        setReport(await response.json());
        return;
      }
    } catch {
      // Fall through to demo report.
    }
  }

  setReport(demoReport);
  setStatus("Demo report loaded. Start the server or import a JSON report for real data.");
}

boot();
