import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MemoryStore } from "./memory.js";

let root: string;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), "mem-")); });
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("MemoryStore", () => {
  it("init creates an index, then skills can register and be discovered", () => {
    const mem = new MemoryStore(root);
    mem.init();
    mem.registerSkill("code-graph", { graphUri: "bolt://localhost:7687", nodes: 42 });
    const back = new MemoryStore(root);
    expect(back.getSkill("code-graph")).toMatchObject({ graphUri: "bolt://localhost:7687", nodes: 42 });
    expect(back.listSkills()).toContain("code-graph");
  });
});
