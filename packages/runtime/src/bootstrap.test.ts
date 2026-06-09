import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bootstrap } from "./bootstrap.js";
import { artifact } from "./paths.js";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "boot-"));
  writeFileSync(join(root, "main.ts"), "export const x = 1;");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("bootstrap", () => {
  it("writes all runtime artifacts and a manifest", () => {
    const result = bootstrap(root);
    for (const rel of ["manifest.json","snapshot.json","architecture.md","cache/cache-boundaries.json","cache/cache-manifest.json","memory/index.json","memory/project.md","routing/routing-table.json"]) {
      expect(existsSync(artifact(root, ...rel.split("/")))).toBe(true);
    }
    const manifest = JSON.parse(readFileSync(artifact(root, "manifest.json"), "utf8"));
    expect(manifest.contractVersion).toBe("1");
    expect(manifest.stacks).toContain("typescript");
    expect(result.fileCount).toBeGreaterThan(0);
  });
  it("is idempotent: re-running does not throw and keeps artifacts", () => {
    bootstrap(root);
    expect(() => bootstrap(root)).not.toThrow();
    expect(existsSync(artifact(root, "manifest.json"))).toBe(true);
  });
});
