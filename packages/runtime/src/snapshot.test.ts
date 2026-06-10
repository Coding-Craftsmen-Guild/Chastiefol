import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildSnapshot } from "./snapshot.js";

let root: string;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "snap-"));
  mkdirSync(join(root, "Client"), { recursive: true });
  writeFileSync(join(root, "Client", "main.ts"), "export const x = 1;");
  writeFileSync(join(root, "Program.cs"), "class P {}");
  writeFileSync(join(root, ".gitignore"), "ignored/\n");
  mkdirSync(join(root, "ignored"), { recursive: true });
  writeFileSync(join(root, "ignored", "skip.ts"), "export const y = 2;");
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("buildSnapshot", () => {
  it("lists files with layer tags and hashes, honoring .gitignore", () => {
    const snap = buildSnapshot(root);
    const rels = snap.files.map((f) => f.relPath);
    expect(rels).toContain("Client/main.ts");
    expect(rels).toContain("Program.cs");
    expect(rels).not.toContain("ignored/skip.ts");
    const cs = snap.files.find((f) => f.relPath === "Program.cs")!;
    expect(cs.layer).toBe("backend");
    expect(cs.hash).toMatch(/^[0-9a-f]{40}$/);
    const ts = snap.files.find((f) => f.relPath === "Client/main.ts")!;
    expect(ts.layer).toBe("frontend");
  });
  it("records a stack fingerprint", () => {
    const snap = buildSnapshot(root);
    expect(snap.stacks).toContain("typescript");
    expect(snap.stacks).toContain("csharp");
  });
});
