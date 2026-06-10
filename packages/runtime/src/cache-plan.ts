import { createHash } from "node:crypto";
import type { Snapshot } from "./snapshot.js";

export interface CacheTier {
  id: "L0" | "L1" | "L2" | "L3";
  label: string;
  stability: "most-stable" | "stable" | "semi-stable" | "volatile";
  invalidationHash: string;
}
export interface CacheBoundaries {
  tiers: CacheTier[];
}

function hashOf(parts: string[]): string {
  return createHash("sha1").update(parts.join("|")).digest("hex");
}

export function planCacheBoundaries(snap: Snapshot): CacheBoundaries {
  const snapshotHash = hashOf(snap.files.map((f) => `${f.relPath}:${f.hash}`).sort());
  const stacksHash = hashOf(snap.stacks);
  return {
    tiers: [
      { id: "L0", label: "system+skill prompts", stability: "most-stable", invalidationHash: "static" },
      { id: "L1", label: "architecture summary", stability: "stable", invalidationHash: stacksHash },
      { id: "L2", label: "repo snapshot + graph schema", stability: "semi-stable", invalidationHash: snapshotHash },
      { id: "L3", label: "task-specific context", stability: "volatile", invalidationHash: "per-task" },
    ],
  };
}
