import { join } from "node:path";
import type { ScannedFile } from "@chastiefol/core";
import { buildSnapshot } from "@chastiefol/runtime";

export function scan(root: string): ScannedFile[] {
  const snap = buildSnapshot(root);
  return snap.files.map((f) => ({
    path: join(root, f.relPath),
    relPath: f.relPath,
    ext: f.ext,
    layer: f.layer,
    language: f.language,
    hash: f.hash,
    size: f.size,
  }));
}
