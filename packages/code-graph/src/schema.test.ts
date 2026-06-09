import { describe, it, expect } from "vitest";
import { SCHEMA_STATEMENTS, labelsFor } from "./schema.js";

describe("schema", () => {
  it("includes the uid uniqueness constraint", () => {
    expect(SCHEMA_STATEMENTS.some((s) => /CONSTRAINT/.test(s) && /uid IS UNIQUE/.test(s))).toBe(true);
  });
  it("builds additive labels including :Node, kind, and capitalized layer", () => {
    expect(labelsFor("File", "backend")).toBe("Node:File:Backend");
    expect(labelsFor("Component", "frontend")).toBe("Node:Component:Frontend");
  });
});
