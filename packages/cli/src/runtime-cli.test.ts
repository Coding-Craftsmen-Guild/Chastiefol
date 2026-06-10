import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let root: string;
const cli = join(process.cwd(), "packages/cli/dist/runtime-cli.js");
beforeAll(() => {
  execFileSync("npm", ["run", "build"], { stdio: "ignore", shell: true });
  root = mkdtempSync(join(tmpdir(), "rtcli-"));
  writeFileSync(join(root, "main.ts"), "export const x=1;");
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("runtime CLI", () => {
  it("bootstrap writes .runtime and prints JSON status", () => {
    const out = execFileSync("node", [cli, "bootstrap", root], { encoding: "utf8" });
    expect(existsSync(join(root, ".runtime", "manifest.json"))).toBe(true);
    const parsed = JSON.parse(out);
    expect(parsed.fileCount).toBeGreaterThan(0);
  });
});
