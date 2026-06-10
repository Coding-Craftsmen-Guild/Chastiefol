import { describe, it, expect } from "vitest";
import { TsxProvider } from "./tsx.js";
import type { ScannedFile } from "@chastiefol/core";

const file = (relPath: string): ScannedFile => ({
  path: relPath, relPath, ext: ".tsx", layer: "frontend",
  language: "typescript", hash: "h", size: 0,
});

const SOURCE = `
import { useState, useEffect } from "react";
import { api } from "./client";

export default function OrderList() {
  const [orders, setOrders] = useState([]);
  useEffect(() => {
    fetch("/api/orders/123").then(r => r.json()).then(setOrders);
  }, []);
  return <div className="orders">{orders.length}</div>;
}
`;

describe("TsxProvider", () => {
  const p = new TsxProvider();

  it("supports tsx/ts/jsx/js files", () => {
    expect(p.supports(file("a.tsx"))).toBe(true);
    expect(p.supports({ ...file("a.cs"), ext: ".cs", language: "csharp" })).toBe(false);
  });

  it("detects the component node", () => {
    const frag = p.extract(file("OrderList.tsx"), SOURCE);
    const comp = frag.nodes.find((n) => n.kind === "Component");
    expect(comp?.name).toBe("OrderList");
    expect(comp?.props?.isDefault).toBe(true);
  });

  it("detects hook usage as USES_HOOK unresolved refs", () => {
    const frag = p.extract(file("OrderList.tsx"), SOURCE);
    const hooks = frag.unresolved.filter((u) => u.type === "USES_HOOK").map((u) => u.target);
    expect(hooks).toContain("useState");
    expect(hooks).toContain("useEffect");
  });

  it("detects fetch API call as a REQUESTS_API unresolved ref carrying the url", () => {
    const frag = p.extract(file("OrderList.tsx"), SOURCE);
    const api = frag.unresolved.find((u) => u.type === "REQUESTS_API");
    expect(api?.target).toBe("/api/orders/123");
  });

  it("detects imports", () => {
    const frag = p.extract(file("OrderList.tsx"), SOURCE);
    const imports = frag.unresolved.filter((u) => u.type === "IMPORTS").map((u) => u.target);
    expect(imports).toContain("react");
    expect(imports).toContain("./client");
  });

  it("attributes hooks and API calls to the enclosing component, not the file", () => {
    const frag = p.extract(file("OrderList.tsx"), SOURCE);
    const comp = frag.nodes.find((n) => n.kind === "Component")!;
    const hookRef = frag.unresolved.find((u) => u.type === "USES_HOOK" && u.target === "useState")!;
    const apiRef = frag.unresolved.find((u) => u.type === "REQUESTS_API")!;
    expect(hookRef.fromUid).toBe(comp.uid);
    expect(apiRef.fromUid).toBe(comp.uid);
  });
});

const SOURCE2 = `
import { useState } from "react";
import OrderRow from "./OrderRow";
import { helper } from "./util";

export function useOrders() {
  const [n] = useState(0);
  return helper(n);
}

export default function OrderList() {
  const data = useOrders();
  return <div className="orders panel"><OrderRow /></div>;
}
`;

describe("TsxProvider new emissions", () => {
  const p = new TsxProvider();
  const frag = () => p.extract(file("OrderList.tsx"), SOURCE2);

  it("emits a Hook node for an in-repo custom hook (useOrders)", () => {
    const hook = frag().nodes.find((n) => n.kind === "Hook" && n.name === "useOrders");
    expect(hook).toBeTruthy();
  });
  it("emits EXPORTS refs for exported symbols", () => {
    const exp = frag().unresolved.filter((u) => u.type === "EXPORTS").map((u) => u.target);
    expect(exp).toContain("useOrders");
    expect(exp).toContain("OrderList");
  });
  it("emits a RENDERS ref from the component to a rendered child component", () => {
    const r = frag().unresolved.find((u) => u.type === "RENDERS" && u.target === "OrderRow");
    expect(r).toBeTruthy();
  });
  it("does NOT emit RENDERS for lowercase intrinsic tags", () => {
    const r = frag().unresolved.filter((u) => u.type === "RENDERS").map((u) => u.target);
    expect(r).not.toContain("div");
  });
  it("emits a CALLS ref to an imported function, tagged imported with fromModule", () => {
    const c = frag().unresolved.find((u) => u.type === "CALLS" && u.target === "helper");
    expect(c).toBeTruthy();
    expect(c?.props?.imported).toBe(true);
    expect(c?.props?.fromModule).toBe("./util");
  });
  it("emits STYLES_WITH refs for each className token", () => {
    const s = frag().unresolved.filter((u) => u.type === "STYLES_WITH").map((u) => u.target);
    expect(s).toContain("orders");
    expect(s).toContain("panel");
  });
});
