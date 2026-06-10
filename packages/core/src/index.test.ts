import { describe, it, expect } from "vitest";
import * as core from "./index.js";

describe("core barrel", () => {
  it("re-exports the public surface", () => {
    expect(typeof core.uid).toBe("function");
    expect(core.LAYERS.length).toBe(3);
    expect(typeof core.createLogger).toBe("function");
    expect(Array.isArray(core.NODE_KINDS)).toBe(true);
    expect(Array.isArray(core.EDGE_TYPES)).toBe(true);
    expect(core.NODE_KINDS).toContain("Controller");
    expect(core.EDGE_TYPES).toContain("REQUESTS_API");
  });
  it("logger respects level", () => {
    const lines: string[] = [];
    const log = core.createLogger("warn", (l) => lines.push(l));
    log.debug("x");
    log.warn("y");
    expect(lines.some((l) => l.includes("y"))).toBe(true);
    expect(lines.some((l) => l.includes("x"))).toBe(false);
  });
});
