import { describe, it, expect } from "vitest";
import { planCacheBoundaries } from "./cache-plan.js";
import type { Snapshot } from "./snapshot.js";

const snap: Snapshot = {
  root: "/repo", stacks: ["typescript"],
  files: [{ relPath: "a.ts", ext: ".ts", layer: "frontend", language: "typescript", hash: "h1", size: 1 }],
};

describe("planCacheBoundaries", () => {
  it("emits 4 ordered tiers L0..L3, most-stable first", () => {
    const plan = planCacheBoundaries(snap);
    expect(plan.tiers.map((t) => t.id)).toEqual(["L0", "L1", "L2", "L3"]);
    expect(plan.tiers[0].stability).toBe("most-stable");
  });
  it("L2 invalidation hash changes when snapshot content changes", () => {
    const a = planCacheBoundaries(snap);
    const snap2 = { ...snap, files: [{ ...snap.files[0], hash: "h2" }] };
    const b = planCacheBoundaries(snap2);
    const l2a = a.tiers.find((t) => t.id === "L2")!.invalidationHash;
    const l2b = b.tiers.find((t) => t.id === "L2")!.invalidationHash;
    expect(l2a).not.toEqual(l2b);
  });
});
