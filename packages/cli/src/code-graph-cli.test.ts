import { describe, it, expect, beforeAll } from "vitest";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const cli = join(process.cwd(), "packages/cli/dist/code-graph-cli.js");
beforeAll(() => { execFileSync("npm", ["run", "build"], { stdio: "ignore", shell: true }); });

describe("code-graph CLI", () => {
  it("prints help listing the four commands", () => {
    const out = execFileSync("node", [cli, "--help"], { encoding: "utf8" });
    for (const cmd of ["init", "index", "watch", "query"]) expect(out).toContain(cmd);
  });
});
