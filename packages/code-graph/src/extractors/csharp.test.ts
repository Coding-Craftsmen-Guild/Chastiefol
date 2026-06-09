import { describe, it, expect } from "vitest";
import { CSharpProvider } from "./csharp.js";
import type { ScannedFile } from "@chastiefol/core";

const file = (relPath: string): ScannedFile => ({
  path: relPath, relPath, ext: ".cs", layer: "backend",
  language: "csharp", hash: "h", size: 0,
});

const SOURCE = `
[ApiController]
[Route("api/orders")]
public class OrdersController : ControllerBase
{
    private readonly IOrderService _service;
    public OrdersController(IOrderService service) { _service = service; }

    [HttpGet("{id}")]
    public IActionResult Get(int id) => Ok(_service.Find(id));
}
`;

describe("CSharpProvider", () => {
  const p = new CSharpProvider();

  it("supports .cs only", () => {
    expect(p.supports(file("a.cs"))).toBe(true);
    expect(p.supports({ ...file("a.tsx"), ext: ".tsx", language: "typescript" })).toBe(false);
  });

  it("detects a controller with its route prefix", () => {
    const frag = p.extract(file("OrdersController.cs"), SOURCE);
    const ctrl = frag.nodes.find((n) => n.kind === "Controller");
    expect(ctrl?.name).toBe("OrdersController");
    expect(ctrl?.props?.routePrefix).toBe("api/orders");
  });

  it("detects an endpoint node with method and full route", () => {
    const frag = p.extract(file("OrdersController.cs"), SOURCE);
    const ep = frag.nodes.find((n) => n.kind === "Endpoint");
    expect(ep?.props?.method).toBe("GET");
    expect(ep?.props?.route).toBe("api/orders/{id}");
  });

  it("detects DI dependency on the injected service as DEPENDS_ON", () => {
    const frag = p.extract(file("OrdersController.cs"), SOURCE);
    const dep = frag.unresolved.find((u) => u.type === "DEPENDS_ON");
    expect(dep?.target).toBe("IOrderService");
  });

  it("detects base class as EXTENDS", () => {
    const frag = p.extract(file("OrdersController.cs"), SOURCE);
    const ext = frag.unresolved.find((u) => u.type === "EXTENDS");
    expect(ext?.target).toBe("ControllerBase");
  });
});
