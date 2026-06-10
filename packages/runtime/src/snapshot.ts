import { readFileSync, existsSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, extname } from "node:path";
import fg from "fast-glob";
import ignoreFactory, { type Ignore } from "ignore";
import type { Layer } from "@chastiefol/core";

// `ignore` ships its default export as a function merged with a namespace. Under
// NodeNext module resolution the default-import type loses its call signature
// (TS2349), so we narrow it back to the documented factory signature here.
const ignore = ignoreFactory as unknown as (options?: object) => Ignore;

export interface SnapshotFile {
  relPath: string;
  ext: string;
  layer: Layer;
  language: string;
  hash: string;
  size: number;
}
export interface Snapshot {
  root: string;
  files: SnapshotFile[];
  stacks: string[];
}

const MAX_BYTES = 512 * 1024;

const FRONTEND_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".css", ".scss", ".html"]);
const BACKEND_EXT = new Set([".cs"]);

const LANG_BY_EXT: Record<string, string> = {
  ".ts": "typescript", ".tsx": "typescript",
  ".js": "javascript", ".jsx": "javascript",
  ".cs": "csharp", ".html": "html", ".css": "css", ".scss": "scss",
};

function layerFor(ext: string): Layer {
  if (BACKEND_EXT.has(ext)) return "backend";
  if (FRONTEND_EXT.has(ext)) return "frontend";
  return "shared";
}

export function buildSnapshot(root: string): Snapshot {
  const ig = ignore();
  const giPath = join(root, ".gitignore");
  if (existsSync(giPath)) ig.add(readFileSync(giPath, "utf8"));
  ig.add(["node_modules", ".git", "dist", "bin", "obj", ".runtime"]);

  // dot: false intentionally skips hidden dirs (.git, .runtime, .nuxt, etc.);
  // the ig.add list below is defence-in-depth for the common ignored dirs.
  const all = fg.sync("**/*", { cwd: root, dot: false, onlyFiles: true });
  const kept = all.filter((rel) => !ig.ignores(rel));

  const files: SnapshotFile[] = [];
  const stacks = new Set<string>();
  for (const rel of kept) {
    const ext = extname(rel).toLowerCase();
    const lang = LANG_BY_EXT[ext];
    if (!lang) continue;
    const abs = join(root, rel);
    // Skip oversized files (e.g. minified vendor bundles in wwwroot/public/static
    // that carry a code extension but aren't real source). 512 KB threshold.
    let size: number;
    try {
      size = statSync(abs).size;
    } catch {
      continue; // unreadable (broken symlink, perms) — skip
    }
    if (size > MAX_BYTES) continue;
    const buf = readFileSync(abs);
    files.push({
      relPath: rel.split("\\").join("/"),
      ext,
      layer: layerFor(ext),
      language: lang,
      hash: createHash("sha1").update(buf).digest("hex"),
      size,
    });
    stacks.add(lang === "scss" ? "css" : lang);
  }
  return { root, files, stacks: [...stacks].sort() };
}
