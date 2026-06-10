import { describe, it, expect } from "vitest";
import { uid } from "./uid.js";

describe("uid", () => {
  it("is deterministic for the same inputs", () => {
    expect(uid("backend","Service","src/OrderService.cs","OrderService"))
      .toEqual(uid("backend","Service","src/OrderService.cs","OrderService"));
  });
  it("differs when any component differs", () => {
    const a = uid("backend","Service","src/OrderService.cs","OrderService");
    const b = uid("backend","Service","src/OrderService.cs","UserService");
    expect(a).not.toEqual(b);
  });
  it("returns a 40-char hex sha1", () => {
    expect(uid("frontend","Component","a.tsx","A")).toMatch(/^[0-9a-f]{40}$/);
  });
  it("differs when layer differs", () => {
    expect(uid("frontend","Service","src/A.cs","A"))
      .not.toEqual(uid("backend","Service","src/A.cs","A"));
  });
  it("differs when kind differs", () => {
    expect(uid("backend","Service","src/A.cs","A"))
      .not.toEqual(uid("backend","Controller","src/A.cs","A"));
  });
});
