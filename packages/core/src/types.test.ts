import { describe, it, expect } from "vitest";
import { LAYERS, NODE_KINDS, EDGE_TYPES } from "./types.js";

describe("graph vocabulary", () => {
  it("defines the three layers", () => {
    expect(LAYERS).toEqual(["frontend", "backend", "shared"]);
  });
  it("includes the spec node kinds", () => {
    for (const k of ["Project","Folder","File","Module","Component","Hook","Function","Class","Controller","Service","Endpoint","Template","StyleFile","ExternalDependency"]) {
      expect(NODE_KINDS).toContain(k);
    }
  });
  it("includes the spec edge types", () => {
    for (const e of ["IMPORTS","EXPORTS","CALLS","RENDERS","USES_HOOK","STYLES_WITH","REQUESTS_API","HANDLED_BY","DEPENDS_ON","EXTENDS","IMPLEMENTS","CONTAINS"]) {
      expect(EDGE_TYPES).toContain(e);
    }
  });
});
