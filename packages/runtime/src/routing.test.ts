import { describe, it, expect } from "vitest";
import { defaultRoutingTable, routeIntent } from "./routing.js";

describe("routing", () => {
  it("routes dependency questions to the code-graph skill, not file reads", () => {
    const table = defaultRoutingTable();
    expect(routeIntent(table, "what depends on OrderService")).toBe("code-graph");
  });
  it("falls back to file-read for unknown intents", () => {
    const table = defaultRoutingTable();
    expect(routeIntent(table, "rename a variable in one file")).toBe("file-read");
  });
});
