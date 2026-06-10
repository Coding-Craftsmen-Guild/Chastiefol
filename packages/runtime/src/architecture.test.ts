import { describe, it, expect } from "vitest";
import { summarizeArchitecture } from "./architecture.js";
import type { Snapshot } from "./snapshot.js";

const snap: Snapshot = {
  root: "/repo",
  stacks: ["csharp", "typescript"],
  files: [
    { relPath: "Client/main.ts", ext: ".ts", layer: "frontend", language: "typescript", hash: "a", size: 10 },
    { relPath: "Program.cs", ext: ".cs", layer: "backend", language: "csharp", hash: "b", size: 20 },
  ],
};

describe("summarizeArchitecture", () => {
  it("produces deterministic markdown with stacks and layer counts", () => {
    const md = summarizeArchitecture(snap);
    expect(md).toContain("# Architecture Summary");
    expect(md).toContain("typescript");
    expect(md).toContain("csharp");
    expect(md).toContain("frontend");
    expect(md).toContain("backend");
    expect(summarizeArchitecture(snap)).toEqual(md);
  });
});
