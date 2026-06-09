import { describe, it, expect } from "vitest";
import { runtimeDir, artifact } from "./paths.js";

describe("runtime paths", () => {
  it("computes the .runtime dir under a root", () => {
    expect(runtimeDir("/repo")).toMatch(/[/\\]\.runtime$/);
  });
  it("builds artifact paths under .runtime", () => {
    expect(artifact("/repo", "snapshot.json")).toMatch(/[/\\]\.runtime[/\\]snapshot\.json$/);
    expect(artifact("/repo", "memory", "index.json")).toMatch(/memory[/\\]index\.json$/);
  });
});
