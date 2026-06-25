import path from "node:path";

export const LANGUAGE_BY_EXTENSION = new Map([
  [".js", "JavaScript"],
  [".jsx", "JavaScript"],
  [".mjs", "JavaScript"],
  [".cjs", "JavaScript"],
  [".ts", "TypeScript"],
  [".tsx", "TypeScript"],
  [".py", "Python"],
  [".java", "Java"],
  [".kt", "Kotlin"],
  [".kts", "Kotlin"],
  [".go", "Go"],
  [".rs", "Rust"],
  [".cs", "C#"],
  [".php", "PHP"],
  [".rb", "Ruby"],
  [".swift", "Swift"],
  [".c", "C"],
  [".h", "C/C++"],
  [".cpp", "C++"],
  [".hpp", "C++"],
  [".cc", "C++"],
  [".css", "CSS"],
  [".scss", "CSS"],
  [".sass", "CSS"],
  [".html", "HTML"],
  [".vue", "Vue"],
  [".svelte", "Svelte"],
  [".json", "JSON"],
  [".yaml", "YAML"],
  [".yml", "YAML"],
  [".toml", "TOML"],
  [".md", "Markdown"],
  [".sql", "SQL"],
  [".sh", "Shell"],
  [".ps1", "PowerShell"],
  [".bat", "Batch"]
]);

export const BINARY_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".pdf",
  ".zip",
  ".gz",
  ".tar",
  ".jar",
  ".class",
  ".dll",
  ".exe",
  ".so",
  ".dylib",
  ".ttf",
  ".woff",
  ".woff2",
  ".mp3",
  ".mp4",
  ".mov",
  ".avi"
]);

export const SOURCE_LANGUAGES = new Set([
  "JavaScript",
  "TypeScript",
  "Python",
  "Java",
  "Kotlin",
  "Go",
  "Rust",
  "C#",
  "PHP",
  "Ruby",
  "Swift",
  "C",
  "C++",
  "C/C++",
  "CSS",
  "HTML",
  "Vue",
  "Svelte",
  "SQL",
  "Shell",
  "PowerShell"
]);

export function detectLanguage(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return LANGUAGE_BY_EXTENSION.get(ext) ?? "Text";
}

export function isBinaryExtension(filePath) {
  return BINARY_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

export function isSourceLanguage(language) {
  return SOURCE_LANGUAGES.has(language);
}
