import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scan } from "./scanner.js";

let root: string;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "scan-"));
  mkdirSync(join(root, "Client"), { recursive: true });
  writeFileSync(join(root, "Client", "App.tsx"), "export default function App(){return null;}");
  writeFileSync(join(root, "OrdersController.cs"), "public class OrdersController {}");
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("scan", () => {
  it("returns ScannedFile records with layer, language, ext and hash", () => {
    const files = scan(root);
    const tsx = files.find((f) => f.relPath === "Client/App.tsx")!;
    expect(tsx.layer).toBe("frontend");
    expect(tsx.language).toBe("typescript");
    expect(tsx.ext).toBe(".tsx");
    expect(tsx.hash).toMatch(/^[0-9a-f]{40}$/);
    const cs = files.find((f) => f.relPath === "OrdersController.cs")!;
    expect(cs.layer).toBe("backend");
    expect(cs.language).toBe("csharp");
  });
});
