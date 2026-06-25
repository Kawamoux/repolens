import path from "node:path";

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function globalPattern(pattern) {
  return pattern.global ? pattern : new RegExp(pattern.source, `${pattern.flags}g`);
}

function matchAll(content, pattern, group = 1) {
  return [...content.matchAll(globalPattern(pattern))].map((match) => match[group]?.trim()).filter(Boolean);
}

function stripQuotes(value) {
  return value?.replace(/^["'`]|["'`]$/g, "");
}

function countMatches(content, pattern) {
  return [...content.matchAll(globalPattern(pattern))].length;
}

function countLines(content) {
  const lines = content.split(/\r?\n/);
  const loc = lines.filter((line) => line.trim().length > 0).length;
  const commentLines = lines.filter((line) => {
    const trimmed = line.trim();
    return trimmed.startsWith("//") || trimmed.startsWith("#") || trimmed.startsWith("*") || trimmed.startsWith("/*");
  }).length;
  return { total: lines.length, loc, commentLines };
}

function extractTodos(content) {
  return matchAll(content, /\b(TODO|FIXME|HACK|XXX)\b[:\s-]*(.{0,90})/gi, 0).slice(0, 20);
}

function extractJavaScript(content) {
  return {
    dependencies: unique([
      ...matchAll(content, /\bimport\s+(?:type\s+)?(?:[^"'`]+?\s+from\s+)?["'`]([^"'`]+)["'`]/g),
      ...matchAll(content, /\bexport\s+[^"'`]*?\s+from\s+["'`]([^"'`]+)["'`]/g),
      ...matchAll(content, /\brequire\s*\(\s*["'`]([^"'`]+)["'`]\s*\)/g),
      ...matchAll(content, /\bimport\s*\(\s*["'`]([^"'`]+)["'`]\s*\)/g)
    ]),
    symbols: unique([
      ...matchAll(content, /\b(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g),
      ...matchAll(content, /\b(?:export\s+)?class\s+([A-Za-z_$][\w$]*)/g),
      ...matchAll(content, /\b(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(?[^=]*?\)?\s*=>/g)
    ]),
    routes: unique([
      ...matchAll(content, /\.(?:get|post|put|patch|delete)\s*\(\s*["'`]([^"'`]+)["'`]/gi),
      ...matchAll(content, /\broute\s*\(\s*["'`]([^"'`]+)["'`]/gi)
    ]),
    packageName: null
  };
}

function extractPython(content) {
  return {
    dependencies: unique([
      ...matchAll(content, /^\s*import\s+([A-Za-z_][\w.]*)(?:\s+as\s+\w+)?/gm),
      ...matchAll(content, /^\s*from\s+([A-Za-z_][\w.]*)\s+import\s+/gm)
    ]),
    symbols: unique([
      ...matchAll(content, /^\s*def\s+([A-Za-z_][\w]*)\s*\(/gm),
      ...matchAll(content, /^\s*class\s+([A-Za-z_][\w]*)\s*[:(]/gm)
    ]),
    routes: unique([
      ...matchAll(content, /@\w+\.route\s*\(\s*["']([^"']+)["']/g),
      ...matchAll(content, /@(get|post|put|patch|delete)\s*\(\s*["']([^"']+)["']/g, 2)
    ]),
    packageName: null
  };
}

function extractJava(content) {
  const packageName = matchAll(content, /^\s*package\s+([\w.]+)\s*;/m)[0] ?? null;
  return {
    dependencies: unique(matchAll(content, /^\s*import\s+(?:static\s+)?([\w.*]+)\s*;/gm)),
    symbols: unique(matchAll(content, /\b(?:class|interface|enum|record)\s+([A-Za-z_][\w]*)/g)),
    routes: unique(matchAll(content, /@(?:GetMapping|PostMapping|PutMapping|PatchMapping|DeleteMapping|RequestMapping)\s*\(\s*(?:"|value\s*=\s*")([^"]+)/g)),
    packageName
  };
}

function extractKotlin(content) {
  const packageName = matchAll(content, /^\s*package\s+([\w.]+)/m)[0] ?? null;
  return {
    dependencies: unique(matchAll(content, /^\s*import\s+([\w.*]+)$/gm)),
    symbols: unique(matchAll(content, /\b(?:class|interface|object|fun|data\s+class)\s+([A-Za-z_][\w]*)/g)),
    routes: unique(matchAll(content, /@(?:GetMapping|PostMapping|PutMapping|PatchMapping|DeleteMapping|RequestMapping)\s*\(\s*"([^"]+)/g)),
    packageName
  };
}

function extractGo(content) {
  const importBlock = matchAll(content, /import\s*\(([\s\S]*?)\)/g);
  const blockImports = importBlock.flatMap((block) => matchAll(block, /"([^"]+)"/g));
  return {
    dependencies: unique([
      ...blockImports,
      ...matchAll(content, /^\s*import\s+"([^"]+)"/gm)
    ]),
    symbols: unique([
      ...matchAll(content, /\bfunc\s+([A-Za-z_][\w]*)\s*\(/g),
      ...matchAll(content, /\btype\s+([A-Za-z_][\w]*)\s+(?:struct|interface)/g)
    ]),
    routes: unique(matchAll(content, /\.(?:GET|POST|PUT|PATCH|DELETE)\s*\(\s*"([^"]+)"/g)),
    packageName: matchAll(content, /^\s*package\s+([A-Za-z_][\w]*)/m)[0] ?? null
  };
}

function extractRust(content) {
  return {
    dependencies: unique([
      ...matchAll(content, /^\s*use\s+([^;]+);/gm),
      ...matchAll(content, /^\s*mod\s+([A-Za-z_][\w]*);/gm)
    ]),
    symbols: unique([
      ...matchAll(content, /\bfn\s+([A-Za-z_][\w]*)\s*\(/g),
      ...matchAll(content, /\b(?:struct|enum|trait)\s+([A-Za-z_][\w]*)/g)
    ]),
    routes: [],
    packageName: null
  };
}

function extractCSharp(content) {
  return {
    dependencies: unique(matchAll(content, /^\s*using\s+([\w.]+)\s*;/gm)),
    symbols: unique(matchAll(content, /\b(?:class|interface|record|struct|enum)\s+([A-Za-z_][\w]*)/g)),
    routes: unique(matchAll(content, /\[(?:HttpGet|HttpPost|HttpPut|HttpPatch|HttpDelete|Route)\s*\(\s*"([^"]+)/g)),
    packageName: matchAll(content, /^\s*namespace\s+([\w.]+)/m)[0] ?? null
  };
}

function extractCss(content) {
  return {
    dependencies: unique(matchAll(content, /@import\s+(?:url\()?["']?([^"')]+)["']?\)?/g)),
    symbols: unique(matchAll(content, /(?:^|[\s,{])([.#][A-Za-z_-][\w-]*)/g)),
    routes: [],
    packageName: null
  };
}

function extractJson(filePath, content) {
  if (path.basename(filePath) !== "package.json") {
    return { dependencies: [], symbols: [], routes: [], packageName: null };
  }

  try {
    const parsed = JSON.parse(content);
    const sections = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];
    const dependencies = sections.flatMap((key) => Object.keys(parsed[key] ?? {}));
    return {
      dependencies: unique(dependencies),
      symbols: parsed.name ? [parsed.name] : [],
      routes: [],
      packageName: parsed.name ?? null
    };
  } catch {
    return { dependencies: [], symbols: [], routes: [], packageName: null };
  }
}

function extractGeneric(content) {
  return {
    dependencies: unique([
      ...matchAll(content, /\b(?:include|source|load)\s+["']([^"']+)["']/gi),
      ...matchAll(content, /\b(?:href|src)=["']([^"']+)["']/gi)
    ]),
    symbols: [],
    routes: [],
    packageName: null
  };
}

export function extractFileFacts(file) {
  const { content, language, path: filePath } = file;
  const lineCounts = countLines(content);
  const controlTerms = countMatches(content, /\b(if|else if|for|while|case|catch|except|switch|match|when|guard|try)\b/g);
  const logicalTerms = countMatches(content, /&&|\|\||\?\s*[^:]+:/g);
  const complexity = Math.max(1, 1 + controlTerms + logicalTerms + Math.floor(lineCounts.loc / 120));
  const todos = extractTodos(content);

  let extracted;
  switch (language) {
    case "JavaScript":
    case "TypeScript":
    case "Vue":
    case "Svelte":
      extracted = extractJavaScript(content);
      break;
    case "Python":
      extracted = extractPython(content);
      break;
    case "Java":
      extracted = extractJava(content);
      break;
    case "Kotlin":
      extracted = extractKotlin(content);
      break;
    case "Go":
      extracted = extractGo(content);
      break;
    case "Rust":
      extracted = extractRust(content);
      break;
    case "C#":
      extracted = extractCSharp(content);
      break;
    case "CSS":
      extracted = extractCss(content);
      break;
    case "JSON":
      extracted = extractJson(filePath, content);
      break;
    default:
      extracted = extractGeneric(content);
      break;
  }

  return {
    ...lineCounts,
    complexity,
    todos,
    dependencies: unique(extracted.dependencies.map(stripQuotes)),
    symbols: unique(extracted.symbols),
    routes: unique(extracted.routes),
    packageName: extracted.packageName
  };
}
