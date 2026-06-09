import type { Snapshot } from "./snapshot.js";
import type { Layer } from "@chastiefol/core";

export function summarizeArchitecture(snap: Snapshot): string {
  const byLayer: Record<Layer, number> = { frontend: 0, backend: 0, shared: 0 };
  for (const f of snap.files) byLayer[f.layer]++;

  const entryHints = snap.files
    .filter((f) => /(^|\/)(main|index|Program|Startup)\.(ts|tsx|js|cs)$/.test(f.relPath))
    .map((f) => f.relPath)
    .sort();

  const lines: string[] = [];
  lines.push("# Architecture Summary");
  lines.push("");
  lines.push(`**Detected stacks:** ${snap.stacks.join(", ") || "none"}`);
  lines.push("");
  lines.push("## Layers");
  lines.push(`- frontend: ${byLayer.frontend} files`);
  lines.push(`- backend: ${byLayer.backend} files`);
  lines.push(`- shared: ${byLayer.shared} files`);
  lines.push("");
  lines.push("## Likely entry points");
  if (entryHints.length === 0) lines.push("- (none detected)");
  for (const e of entryHints) lines.push(`- ${e}`);
  lines.push("");
  return lines.join("\n");
}
