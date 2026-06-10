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

const SOURCE2 = `
[ApiController]
[Route("api/orders")]
public class OrdersController : ControllerBase
{
    [HttpGet("{id}")]
    public IActionResult Get(int id) => Ok();
}

[ApiController]
[Route("api/products")]
public class ProductsController : ControllerBase
{
    [HttpPost]
    public IActionResult Create() => Ok();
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

  it("attributes endpoints to the correct controller in a multi-controller file", () => {
    const frag = p.extract(file("Controllers.cs"), SOURCE2);
    const endpoints = frag.nodes.filter((n) => n.kind === "Endpoint");
    const ordersEps = endpoints.filter((e) => e.props?.controller === "OrdersController");
    const productsEps = endpoints.filter((e) => e.props?.controller === "ProductsController");
    expect(ordersEps.length).toBe(1);
    expect(ordersEps[0].props?.route).toBe("api/orders/{id}");
    expect(productsEps.length).toBe(1);
    expect(productsEps[0].props?.route).toBe("api/products");
    // cross-contamination check:
    expect(endpoints.length).toBe(2);
  });

  it("emits a CALLS ref from the controller to the injected service type via _field.Method()", () => {
    const frag = p.extract(file("OrdersController.cs"), SOURCE);
    const call = frag.unresolved.find((u) => u.type === "CALLS" && u.target === "IOrderService");
    expect(call).toBeTruthy();
    expect(call?.props?.method).toBe("Find");
  });
});
