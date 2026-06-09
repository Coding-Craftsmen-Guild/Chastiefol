import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { artifact, runtimeDir } from "./paths.js";
import { buildSnapshot } from "./snapshot.js";
import { summarizeArchitecture } from "./architecture.js";
import { planCacheBoundaries } from "./cache-plan.js";
import { MemoryStore } from "./memory.js";
import { defaultRoutingTable } from "./routing.js";

const CONTRACT_VERSION = "1";

export interface BootstrapResult {
  runtimeDir: string;
  fileCount: number;
  stacks: string[];
}

function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2));
}
function writeText(path: string, value: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value);
}

/** Pass a fixed timestamp for deterministic/testable runs. */
export function bootstrap(root: string, generatedAt = "unknown"): BootstrapResult {
  mkdirSync(runtimeDir(root), { recursive: true });

  const snapshot = buildSnapshot(root);
  writeJson(artifact(root, "snapshot.json"), snapshot);
  writeText(artifact(root, "architecture.md"), summarizeArchitecture(snapshot));
  writeJson(artifact(root, "cache", "cache-boundaries.json"), planCacheBoundaries(snapshot));
  writeJson(artifact(root, "cache", "cache-manifest.json"), {
    cacheable: ["L0", "L1", "L2"], ttlHint: "until invalidationHash changes",
  });

  new MemoryStore(root).init();
  writeJson(artifact(root, "routing", "routing-table.json"), defaultRoutingTable());

  writeJson(artifact(root, "manifest.json"), {
    contractVersion: CONTRACT_VERSION,
    generatedAt,
    stacks: snapshot.stacks,
    fileCount: snapshot.files.length,
  });

  return { runtimeDir: runtimeDir(root), fileCount: snapshot.files.length, stacks: snapshot.stacks };
}
