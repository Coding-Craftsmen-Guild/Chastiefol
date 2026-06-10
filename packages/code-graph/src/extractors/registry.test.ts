import { describe, it, expect } from "vitest";
import { pickProvider, PROVIDERS } from "./registry.js";
import type { ScannedFile } from "@chastiefol/core";

const mk = (ext: string, language: string): ScannedFile => ({
  path: "f" + ext, relPath: "f" + ext, ext, layer: "frontend", language, hash: "h", size: 0,
});

describe("provider registry", () => {
  it("picks the right provider per extension", () => {
    expect(pickProvider(mk(".tsx", "typescript"))?.name).toBe("tsx");
    expect(pickProvider(mk(".cs", "csharp"))?.name).toBe("csharp");
    expect(pickProvider(mk(".html", "html"))?.name).toBe("html");
    expect(pickProvider(mk(".scss", "scss"))?.name).toBe("css");
    expect(pickProvider(mk(".css", "css"))?.name).toBe("css");
  });
  it("html extractor finds a Template node and script/link refs", () => {
    const html = PROVIDERS.find((p) => p.name === "html")!;
    const frag = html.extract(mk(".html", "html"),
      `<link rel="stylesheet" href="main.css"><script src="app.js"></script><div class="hero"></div>`);
    expect(frag.nodes.some((n) => n.kind === "Template")).toBe(true);
    expect(frag.unresolved.some((u) => u.type === "IMPORTS" && u.target === "app.js")).toBe(true);
    expect(frag.unresolved.some((u) => u.type === "STYLES_WITH" && u.target === "main.css")).toBe(true);
  });
  it("css extractor finds a StyleFile node and class selectors", () => {
    const css = PROVIDERS.find((p) => p.name === "css")!;
    const frag = css.extract(mk(".css", "css"), `.hero { color: red; } .btn-primary { padding: 1px; }`);
    expect(frag.nodes.some((n) => n.kind === "StyleFile")).toBe(true);
    const classes = frag.nodes.filter((n) => n.kind === "StyleFile")[0].props?.classes as string[];
    expect(classes).toContain("hero");
    expect(classes).toContain("btn-primary");
  });
  it("html extractor emits STYLES_WITH for class usage in markup", () => {
    const html = PROVIDERS.find((p) => p.name === "html")!;
    const frag = html.extract(mk(".html", "html"), `<div class="hero big"></div>`);
    const styles = frag.unresolved.filter((u) => u.type === "STYLES_WITH").map((u) => u.target);
    expect(styles).toContain("hero");
    expect(styles).toContain("big");
  });
});
