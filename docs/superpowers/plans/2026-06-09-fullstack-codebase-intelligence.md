# Full-Stack Codebase Intelligence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a three-skill monorepo that installs into any repo, bootstraps a reusable `.runtime/` OS layer, and constructs a deterministic full-stack Neo4j code-intelligence graph (React/TS/JS/C#/HTML/CSS) with JSON-only Claude tools.

**Architecture:** npm-workspaces monorepo. `packages/core` defines shared interfaces (`GraphStore`, `ExtractorProvider`) and types. `packages/runtime` generates `.runtime/` artifacts. `packages/code-graph` scans → extracts → resolves cross-layer → loads to Neo4j. `packages/cli` exposes `runtime` and `code-graph` bins. `skills/*` are markdown skills invoking those bins. Built in dependency order: core → runtime → code-graph → cli → skills.

**Tech Stack:** Node.js 18+, TypeScript 5.6, Vitest (test runner), `neo4j-driver` 6.x (bolt), TypeScript Compiler API (TS/JS/React extraction), `commander` (CLI), `chokidar` (watch), `fast-glob` + `ignore` (scanner).

---

## File Structure

```
packages/core/src/
  types.ts            # GraphNode, GraphEdge, RawGraphFragment, ScannedFile, Layer, NodeKind, EdgeType
  graph-store.ts      # GraphStore interface
  extractor.ts        # ExtractorProvider interface
  uid.ts              # stable uid(layer,kind,path,name) -> sha1
  logger.ts           # tiny leveled logger
  index.ts            # re-exports

packages/runtime/src/
  snapshot.ts         # buildSnapshot(root) -> Snapshot
  architecture.ts     # summarizeArchitecture(snapshot) -> markdown
  cache-plan.ts       # planCacheBoundaries(snapshot) -> CacheBoundaries
  memory.ts           # MemoryStore: read/write .runtime/memory/*
  routing.ts          # defaultRoutingTable() -> RoutingTable
  bootstrap.ts        # bootstrap(root) orchestrates all of the above -> writes .runtime/
  paths.ts            # runtimeDir(root), artifact path helpers
  index.ts

packages/code-graph/src/
  scanner.ts          # scan(root, snapshot?) -> ScannedFile[]
  extractors/
    tsx.ts            # TsxProvider (TS/JS/React via ts compiler API)
    csharp.ts         # CSharpProvider (structural)
    html.ts           # HtmlProvider
    css.ts            # CssProvider
    registry.ts       # ordered provider list + pickProvider(file)
  resolver.ts         # resolveCrossLayer(fragments) -> GraphEdge[] (REQUESTS_API->HANDLED_BY)
  neo4j-client.ts     # Neo4jClient: runQuery/createNode/createRelationship
  graph-builder.ts    # GraphBuilder: upsertNode/upsertEdge/batchInsert/clearGraph/incrementalUpdate
  schema.ts           # constraint + index Cypher, label helpers
  indexer.ts          # indexRepo(root) end-to-end pipeline
  tools/
    index.ts          # the 6 Claude tools, JSON-only
  config.ts           # load .code-graph.json (neo4j uri/user/pass)
  index.ts

packages/cli/src/
  runtime-cli.ts      # `runtime` bin (commander)
  code-graph-cli.ts   # `code-graph` bin (commander)

skills/runtime-orchestrator-skill/   # markdown (Phase 6)
skills/code-graph-skill/             # markdown (Phase 6)
skills/graph-test-bootstrapper-skill/# markdown (Phase 6)

fixtures/sample-fullstack/           # mini React + C# repo (Phase 5)
```

---

## Phase 0: Monorepo scaffold

### Task 0.1: Root workspace + tooling

**Files:**
- Create: `package.json`
- Create: `tsconfig.base.json`
- Create: `vitest.config.ts`
- Create: `packages/core/package.json`
- Create: `packages/core/tsconfig.json`

- [ ] **Step 1: Create root `package.json`**

```json
{
  "name": "chastiefol",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "workspaces": ["packages/*"],
  "engines": { "node": ">=18" },
  "scripts": {
    "build": "tsc --build",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "devDependencies": {
    "typescript": "^5.6.0",
    "vitest": "^2.1.0",
    "@types/node": "^22.0.0"
  }
}
```

- [ ] **Step 2: Create `tsconfig.base.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "declaration": true,
    "composite": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "outDir": "dist",
    "rootDir": "src"
  }
}
```

- [ ] **Step 3: Create `vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/**/*.test.ts"],
    environment: "node",
  },
});
```

- [ ] **Step 4: Create `packages/core/package.json`**

```json
{
  "name": "@chastiefol/core",
  "version": "0.1.0",
  "type": "module",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "exports": { ".": "./dist/index.js" }
}
```

- [ ] **Step 5: Create `packages/core/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "outDir": "dist", "rootDir": "src" },
  "include": ["src/**/*"]
}
```

- [ ] **Step 6: Install and verify**

Run: `npm install`
Expected: installs without error; `node_modules/` and `package-lock.json` created.

- [ ] **Step 7: Commit**

```bash
git add package.json tsconfig.base.json vitest.config.ts packages/core/package.json packages/core/tsconfig.json package-lock.json
git commit -m "chore: scaffold npm-workspaces monorepo with vitest"
```

---

## Phase 1: Core interfaces & types (`packages/core`)

### Task 1.1: Shared types

**Files:**
- Create: `packages/core/src/types.ts`
- Test: `packages/core/src/types.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/core/src/types.test.ts`
Expected: FAIL — cannot find module `./types.js`.

- [ ] **Step 3: Write minimal implementation**

```ts
export const LAYERS = ["frontend", "backend", "shared"] as const;
export type Layer = (typeof LAYERS)[number];

export const NODE_KINDS = [
  "Project","Folder","File","Module","Component","Hook","Function",
  "Class","Controller","Service","Endpoint","Template","StyleFile","ExternalDependency",
] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

export const EDGE_TYPES = [
  "IMPORTS","EXPORTS","CALLS","RENDERS","USES_HOOK","STYLES_WITH",
  "REQUESTS_API","HANDLED_BY","DEPENDS_ON","EXTENDS","IMPLEMENTS","CONTAINS",
] as const;
export type EdgeType = (typeof EDGE_TYPES)[number];

export interface GraphNode {
  uid: string;
  kind: NodeKind;
  layer: Layer;
  name: string;
  path: string;
  props?: Record<string, string | number | boolean | string[]>;
}

export interface GraphEdge {
  type: EdgeType;
  fromUid: string;
  toUid: string;
  props?: Record<string, string | number | boolean>;
}

/** An edge whose target is not yet resolved to a uid (e.g. an API URL literal). */
export interface UnresolvedRef {
  type: EdgeType;
  fromUid: string;
  /** raw target hint: import specifier, called name, API url, css class, etc. */
  target: string;
  props?: Record<string, string | number | boolean>;
}

export interface RawGraphFragment {
  file: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  unresolved: UnresolvedRef[];
}

export interface ScannedFile {
  path: string;        // absolute
  relPath: string;     // relative to repo root, posix separators
  ext: string;         // lowercased, includes dot, e.g. ".tsx"
  layer: Layer;
  language: string;    // "typescript" | "javascript" | "csharp" | "html" | "css" | "scss" | "unknown"
  hash: string;        // sha1 of contents
  size: number;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/core/src/types.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/types.ts packages/core/src/types.test.ts
git commit -m "feat(core): graph vocabulary and shared types"
```

### Task 1.2: Stable uid

**Files:**
- Create: `packages/core/src/uid.ts`
- Test: `packages/core/src/uid.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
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
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/core/src/uid.test.ts`
Expected: FAIL — cannot find module `./uid.js`.

- [ ] **Step 3: Write minimal implementation**

```ts
import { createHash } from "node:crypto";

export function uid(layer: string, kind: string, path: string, name: string): string {
  return createHash("sha1")
    .update(`${layer}:${kind}:${path}:${name}`)
    .digest("hex");
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/core/src/uid.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/uid.ts packages/core/src/uid.test.ts
git commit -m "feat(core): stable sha1 uid for idempotent merges"
```

### Task 1.3: GraphStore & ExtractorProvider interfaces + logger + barrel

**Files:**
- Create: `packages/core/src/graph-store.ts`
- Create: `packages/core/src/extractor.ts`
- Create: `packages/core/src/logger.ts`
- Create: `packages/core/src/index.ts`
- Test: `packages/core/src/index.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import * as core from "./index.js";

describe("core barrel", () => {
  it("re-exports the public surface", () => {
    expect(typeof core.uid).toBe("function");
    expect(core.LAYERS.length).toBe(3);
    expect(typeof core.createLogger).toBe("function");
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/core/src/index.test.ts`
Expected: FAIL — cannot find module `./index.js`.

- [ ] **Step 3: Write `graph-store.ts`**

```ts
import type { GraphNode, GraphEdge } from "./types.js";

export interface GraphStore {
  /** Apply schema (constraints/indexes). Idempotent. */
  initSchema(): Promise<void>;
  upsertNode(node: GraphNode): Promise<void>;
  upsertEdge(edge: GraphEdge): Promise<void>;
  batchInsert(nodes: GraphNode[], edges: GraphEdge[]): Promise<void>;
  /** Remove all graph data for this project. */
  clearGraph(): Promise<void>;
  /** Replace all nodes/edges originating from the given files, then insert fresh. */
  incrementalUpdate(changedFiles: string[], nodes: GraphNode[], edges: GraphEdge[]): Promise<void>;
  /** Run a read query, returning plain JSON rows. */
  runQuery(cypher: string, params?: Record<string, unknown>): Promise<Record<string, unknown>[]>;
  close(): Promise<void>;
}
```

- [ ] **Step 4: Write `extractor.ts`**

```ts
import type { ScannedFile, RawGraphFragment } from "./types.js";

export interface ExtractorProvider {
  readonly name: string;
  readonly languages: string[];
  supports(file: ScannedFile): boolean;
  extract(file: ScannedFile, contents: string): RawGraphFragment;
}
```

- [ ] **Step 5: Write `logger.ts`**

```ts
export type LogLevel = "debug" | "info" | "warn" | "error";
const ORDER: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 };

export interface Logger {
  debug(msg: string): void;
  info(msg: string): void;
  warn(msg: string): void;
  error(msg: string): void;
}

export function createLogger(
  level: LogLevel = "info",
  sink: (line: string) => void = (l) => process.stderr.write(l + "\n"),
): Logger {
  const at = (lvl: LogLevel, msg: string) => {
    if (ORDER[lvl] >= ORDER[level]) sink(`[${lvl}] ${msg}`);
  };
  return {
    debug: (m) => at("debug", m),
    info: (m) => at("info", m),
    warn: (m) => at("warn", m),
    error: (m) => at("error", m),
  };
}
```

- [ ] **Step 6: Write `index.ts` barrel**

```ts
export * from "./types.js";
export * from "./uid.js";
export * from "./graph-store.js";
export * from "./extractor.js";
export * from "./logger.js";
```

- [ ] **Step 7: Run test to verify it passes**

Run: `npx vitest run packages/core/src/index.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 8: Commit**

```bash
git add packages/core/src/graph-store.ts packages/core/src/extractor.ts packages/core/src/logger.ts packages/core/src/index.ts packages/core/src/index.test.ts
git commit -m "feat(core): GraphStore + ExtractorProvider interfaces, logger, barrel"
```

---

## Phase 2: Runtime Orchestrator (`packages/runtime`)

### Task 2.0: Package setup

**Files:**
- Create: `packages/runtime/package.json`
- Create: `packages/runtime/tsconfig.json`

- [ ] **Step 1: Create `packages/runtime/package.json`**

```json
{
  "name": "@chastiefol/runtime",
  "version": "0.1.0",
  "type": "module",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "exports": { ".": "./dist/index.js" },
  "dependencies": {
    "@chastiefol/core": "0.1.0",
    "fast-glob": "^3.3.0",
    "ignore": "^6.0.0"
  }
}
```

- [ ] **Step 2: Create `packages/runtime/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "outDir": "dist", "rootDir": "src" },
  "references": [{ "path": "../core" }],
  "include": ["src/**/*"]
}
```

- [ ] **Step 3: Install**

Run: `npm install`
Expected: links `@chastiefol/core`, installs `fast-glob`, `ignore`.

- [ ] **Step 4: Commit**

```bash
git add packages/runtime/package.json packages/runtime/tsconfig.json package-lock.json
git commit -m "chore(runtime): package setup"
```

### Task 2.1: Paths helper

**Files:**
- Create: `packages/runtime/src/paths.ts`
- Test: `packages/runtime/src/paths.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { runtimeDir, artifact } from "./paths.js";

describe("runtime paths", () => {
  it("computes the .runtime dir under a root", () => {
    expect(runtimeDir("/repo")).toMatch(/[/\\]\.runtime$/);
  });
  it("builds artifact paths under .runtime", () => {
    expect(artifact("/repo", "snapshot.json")).toMatch(/[/\\]\.runtime[/\\]snapshot\.json$/);
    expect(artifact("/repo", "memory", "index.json")).toMatch(/memory[/\\]index\.json$/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/runtime/src/paths.test.ts`
Expected: FAIL — cannot find module `./paths.js`.

- [ ] **Step 3: Write minimal implementation**

```ts
import { join } from "node:path";

export function runtimeDir(root: string): string {
  return join(root, ".runtime");
}

export function artifact(root: string, ...parts: string[]): string {
  return join(runtimeDir(root), ...parts);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/runtime/src/paths.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add packages/runtime/src/paths.ts packages/runtime/src/paths.test.ts
git commit -m "feat(runtime): .runtime path helpers"
```

### Task 2.2: Snapshot builder

**Files:**
- Create: `packages/runtime/src/snapshot.ts`
- Test: `packages/runtime/src/snapshot.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildSnapshot } from "./snapshot.js";

let root: string;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "snap-"));
  mkdirSync(join(root, "Client"), { recursive: true });
  writeFileSync(join(root, "Client", "main.ts"), "export const x = 1;");
  writeFileSync(join(root, "Program.cs"), "class P {}");
  writeFileSync(join(root, ".gitignore"), "ignored/\n");
  mkdirSync(join(root, "ignored"), { recursive: true });
  writeFileSync(join(root, "ignored", "skip.ts"), "export const y = 2;");
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("buildSnapshot", () => {
  it("lists files with layer tags and hashes, honoring .gitignore", () => {
    const snap = buildSnapshot(root);
    const rels = snap.files.map((f) => f.relPath);
    expect(rels).toContain("Client/main.ts");
    expect(rels).toContain("Program.cs");
    expect(rels).not.toContain("ignored/skip.ts");
    const cs = snap.files.find((f) => f.relPath === "Program.cs")!;
    expect(cs.layer).toBe("backend");
    expect(cs.hash).toMatch(/^[0-9a-f]{40}$/);
    const ts = snap.files.find((f) => f.relPath === "Client/main.ts")!;
    expect(ts.layer).toBe("frontend");
  });
  it("records a stack fingerprint", () => {
    const snap = buildSnapshot(root);
    expect(snap.stacks).toContain("typescript");
    expect(snap.stacks).toContain("csharp");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/runtime/src/snapshot.test.ts`
Expected: FAIL — cannot find module `./snapshot.js`.

- [ ] **Step 3: Write minimal implementation**

```ts
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, extname } from "node:path";
import fg from "fast-glob";
import ignore from "ignore";
import type { Layer } from "@chastiefol/core";

export interface SnapshotFile {
  relPath: string;
  ext: string;
  layer: Layer;
  language: string;
  hash: string;
  size: number;
}
export interface Snapshot {
  root: string;
  files: SnapshotFile[];
  stacks: string[];
}

const FRONTEND_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".css", ".scss", ".html"]);
const BACKEND_EXT = new Set([".cs"]);

const LANG_BY_EXT: Record<string, string> = {
  ".ts": "typescript", ".tsx": "typescript",
  ".js": "javascript", ".jsx": "javascript",
  ".cs": "csharp", ".html": "html", ".css": "css", ".scss": "scss",
};

function layerFor(ext: string): Layer {
  if (BACKEND_EXT.has(ext)) return "backend";
  if (FRONTEND_EXT.has(ext)) return "frontend";
  return "shared";
}

export function buildSnapshot(root: string): Snapshot {
  const ig = ignore();
  const giPath = join(root, ".gitignore");
  if (existsSync(giPath)) ig.add(readFileSync(giPath, "utf8"));
  ig.add(["node_modules", ".git", "dist", "bin", "obj", ".runtime"]);

  const all = fg.sync("**/*", { cwd: root, dot: false, onlyFiles: true });
  const kept = all.filter((rel) => !ig.ignores(rel));

  const files: SnapshotFile[] = [];
  const stacks = new Set<string>();
  for (const rel of kept) {
    const ext = extname(rel).toLowerCase();
    const lang = LANG_BY_EXT[ext];
    if (!lang) continue;
    const abs = join(root, rel);
    const buf = readFileSync(abs);
    files.push({
      relPath: rel.split("\\").join("/"),
      ext,
      layer: layerFor(ext),
      language: lang,
      hash: createHash("sha1").update(buf).digest("hex"),
      size: buf.length,
    });
    stacks.add(lang === "scss" ? "css" : lang);
  }
  return { root, files, stacks: [...stacks].sort() };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/runtime/src/snapshot.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add packages/runtime/src/snapshot.ts packages/runtime/src/snapshot.test.ts
git commit -m "feat(runtime): repo snapshot with layer tags, hashes, gitignore"
```

### Task 2.3: Architecture summarizer

**Files:**
- Create: `packages/runtime/src/architecture.ts`
- Test: `packages/runtime/src/architecture.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { summarizeArchitecture } from "./architecture.js";
import type { Snapshot } from "./snapshot.js";

const snap: Snapshot = {
  root: "/repo",
  stacks: ["csharp", "typescript"],
  files: [
    { relPath: "Client/main.ts", ext: ".ts", layer: "frontend", language: "typescript", hash: "a", size: 10 },
    { relPath: "Program.cs", ext: ".cs", layer: "backend", language: "csharp", hash: "b", size: 20 },
  ],
};

describe("summarizeArchitecture", () => {
  it("produces deterministic markdown with stacks and layer counts", () => {
    const md = summarizeArchitecture(snap);
    expect(md).toContain("# Architecture Summary");
    expect(md).toContain("typescript");
    expect(md).toContain("csharp");
    expect(md).toContain("frontend");
    expect(md).toContain("backend");
    // deterministic: same input -> same output
    expect(summarizeArchitecture(snap)).toEqual(md);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/runtime/src/architecture.test.ts`
Expected: FAIL — cannot find module `./architecture.js`.

- [ ] **Step 3: Write minimal implementation**

```ts
import type { Snapshot } from "./snapshot.js";
import type { Layer } from "@chastiefol/core";

export function summarizeArchitecture(snap: Snapshot): string {
  const byLayer: Record<Layer, number> = { frontend: 0, backend: 0, shared: 0 };
  for (const f of snap.files) byLayer[f.layer]++;

  const entryHints = snap.files
    .filter((f) => /(^|\/)(main|index|Program|Startup)\.(ts|tsx|js|cs)$/.test(f.relPath))
    .map((f) => f.relPath)
    .sort();

  const lines: string[] = [];
  lines.push("# Architecture Summary");
  lines.push("");
  lines.push(`**Detected stacks:** ${snap.stacks.join(", ") || "none"}`);
  lines.push("");
  lines.push("## Layers");
  lines.push(`- frontend: ${byLayer.frontend} files`);
  lines.push(`- backend: ${byLayer.backend} files`);
  lines.push(`- shared: ${byLayer.shared} files`);
  lines.push("");
  lines.push("## Likely entry points");
  if (entryHints.length === 0) lines.push("- (none detected)");
  for (const e of entryHints) lines.push(`- ${e}`);
  lines.push("");
  return lines.join("\n");
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/runtime/src/architecture.test.ts`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
git add packages/runtime/src/architecture.ts packages/runtime/src/architecture.test.ts
git commit -m "feat(runtime): deterministic architecture summarizer"
```

### Task 2.4: Cache boundary planner

**Files:**
- Create: `packages/runtime/src/cache-plan.ts`
- Test: `packages/runtime/src/cache-plan.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { planCacheBoundaries } from "./cache-plan.js";
import type { Snapshot } from "./snapshot.js";

const snap: Snapshot = {
  root: "/repo", stacks: ["typescript"],
  files: [{ relPath: "a.ts", ext: ".ts", layer: "frontend", language: "typescript", hash: "h1", size: 1 }],
};

describe("planCacheBoundaries", () => {
  it("emits 4 ordered tiers L0..L3, most-stable first", () => {
    const plan = planCacheBoundaries(snap);
    expect(plan.tiers.map((t) => t.id)).toEqual(["L0", "L1", "L2", "L3"]);
    expect(plan.tiers[0].stability).toBe("most-stable");
  });
  it("L2 invalidation hash changes when snapshot content changes", () => {
    const a = planCacheBoundaries(snap);
    const snap2 = { ...snap, files: [{ ...snap.files[0], hash: "h2" }] };
    const b = planCacheBoundaries(snap2);
    const l2a = a.tiers.find((t) => t.id === "L2")!.invalidationHash;
    const l2b = b.tiers.find((t) => t.id === "L2")!.invalidationHash;
    expect(l2a).not.toEqual(l2b);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/runtime/src/cache-plan.test.ts`
Expected: FAIL — cannot find module `./cache-plan.js`.

- [ ] **Step 3: Write minimal implementation**

```ts
import { createHash } from "node:crypto";
import type { Snapshot } from "./snapshot.js";

export interface CacheTier {
  id: "L0" | "L1" | "L2" | "L3";
  label: string;
  stability: "most-stable" | "stable" | "semi-stable" | "volatile";
  invalidationHash: string;
}
export interface CacheBoundaries {
  tiers: CacheTier[];
}

function hashOf(parts: string[]): string {
  return createHash("sha1").update(parts.join("|")).digest("hex");
}

export function planCacheBoundaries(snap: Snapshot): CacheBoundaries {
  const snapshotHash = hashOf(snap.files.map((f) => `${f.relPath}:${f.hash}`).sort());
  const stacksHash = hashOf(snap.stacks);
  return {
    tiers: [
      { id: "L0", label: "system+skill prompts", stability: "most-stable", invalidationHash: "static" },
      { id: "L1", label: "architecture summary", stability: "stable", invalidationHash: stacksHash },
      { id: "L2", label: "repo snapshot + graph schema", stability: "semi-stable", invalidationHash: snapshotHash },
      { id: "L3", label: "task-specific context", stability: "volatile", invalidationHash: "per-task" },
    ],
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/runtime/src/cache-plan.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add packages/runtime/src/cache-plan.ts packages/runtime/src/cache-plan.test.ts
git commit -m "feat(runtime): 4-tier cache boundary planner with content-hash invalidation"
```

### Task 2.5: Memory store

**Files:**
- Create: `packages/runtime/src/memory.ts`
- Test: `packages/runtime/src/memory.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MemoryStore } from "./memory.js";

let root: string;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), "mem-")); });
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("MemoryStore", () => {
  it("init creates an index, then skills can register and be discovered", () => {
    const mem = new MemoryStore(root);
    mem.init();
    mem.registerSkill("code-graph", { graphUri: "bolt://localhost:7687", nodes: 42 });
    const back = new MemoryStore(root); // fresh instance reads from disk
    expect(back.getSkill("code-graph")).toMatchObject({ graphUri: "bolt://localhost:7687", nodes: 42 });
    expect(back.listSkills()).toContain("code-graph");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/runtime/src/memory.test.ts`
Expected: FAIL — cannot find module `./memory.js`.

- [ ] **Step 3: Write minimal implementation**

```ts
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { artifact } from "./paths.js";

interface MemoryIndex {
  contractVersion: string;
  skills: string[];
}

export class MemoryStore {
  constructor(private root: string) {}

  private indexPath() { return artifact(this.root, "memory", "index.json"); }
  private skillPath(name: string) { return artifact(this.root, "memory", "skills", `${name}.json`); }

  init(): void {
    mkdirSync(artifact(this.root, "memory", "skills"), { recursive: true });
    if (!existsSync(this.indexPath())) {
      this.writeIndex({ contractVersion: "1", skills: [] });
    }
    const projPath = artifact(this.root, "memory", "project.md");
    if (!existsSync(projPath)) writeFileSync(projPath, "# Project memory\n");
  }

  private readIndex(): MemoryIndex {
    if (!existsSync(this.indexPath())) return { contractVersion: "1", skills: [] };
    return JSON.parse(readFileSync(this.indexPath(), "utf8"));
  }
  private writeIndex(idx: MemoryIndex): void {
    writeFileSync(this.indexPath(), JSON.stringify(idx, null, 2));
  }

  registerSkill(name: string, data: Record<string, unknown>): void {
    mkdirSync(artifact(this.root, "memory", "skills"), { recursive: true });
    writeFileSync(this.skillPath(name), JSON.stringify(data, null, 2));
    const idx = this.readIndex();
    if (!idx.skills.includes(name)) { idx.skills.push(name); this.writeIndex(idx); }
  }

  getSkill(name: string): Record<string, unknown> | null {
    if (!existsSync(this.skillPath(name))) return null;
    return JSON.parse(readFileSync(this.skillPath(name), "utf8"));
  }

  listSkills(): string[] { return this.readIndex().skills; }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/runtime/src/memory.test.ts`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
git add packages/runtime/src/memory.ts packages/runtime/src/memory.test.ts
git commit -m "feat(runtime): memory hierarchy with peer-skill registry"
```

### Task 2.6: Routing table

**Files:**
- Create: `packages/runtime/src/routing.ts`
- Test: `packages/runtime/src/routing.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/runtime/src/routing.test.ts`
Expected: FAIL — cannot find module `./routing.js`.

- [ ] **Step 3: Write minimal implementation**

```ts
export interface RoutingRule {
  intent: string;
  pattern: string; // case-insensitive regex source
  target: string;  // skill or tool name
}
export interface RoutingTable {
  rules: RoutingRule[];
  fallback: string;
}

export function defaultRoutingTable(): RoutingTable {
  return {
    rules: [
      { intent: "dependency", pattern: "depend|caller|impact|who calls|uses ", target: "code-graph" },
      { intent: "api-flow", pattern: "api|endpoint|fetch|controller|frontend.?to.?backend", target: "code-graph" },
      { intent: "architecture", pattern: "architecture|overview|structure", target: "runtime-architecture" },
    ],
    fallback: "file-read",
  };
}

export function routeIntent(table: RoutingTable, text: string): string {
  const lower = text.toLowerCase();
  for (const r of table.rules) {
    if (new RegExp(r.pattern, "i").test(lower)) return r.target;
  }
  return table.fallback;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/runtime/src/routing.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add packages/runtime/src/routing.ts packages/runtime/src/routing.test.ts
git commit -m "feat(runtime): intent routing table"
```

### Task 2.7: Bootstrap orchestrator + barrel

**Files:**
- Create: `packages/runtime/src/bootstrap.ts`
- Create: `packages/runtime/src/index.ts`
- Test: `packages/runtime/src/bootstrap.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bootstrap } from "./bootstrap.js";
import { artifact } from "./paths.js";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "boot-"));
  writeFileSync(join(root, "main.ts"), "export const x = 1;");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("bootstrap", () => {
  it("writes all runtime artifacts and a manifest", () => {
    const result = bootstrap(root);
    for (const rel of ["manifest.json","snapshot.json","architecture.md","cache/cache-boundaries.json","memory/index.json","routing/routing-table.json"]) {
      expect(existsSync(artifact(root, ...rel.split("/")))).toBe(true);
    }
    const manifest = JSON.parse(readFileSync(artifact(root, "manifest.json"), "utf8"));
    expect(manifest.contractVersion).toBe("1");
    expect(manifest.stacks).toContain("typescript");
    expect(result.fileCount).toBeGreaterThan(0);
  });
  it("is idempotent: re-running does not throw and keeps artifacts", () => {
    bootstrap(root);
    expect(() => bootstrap(root)).not.toThrow();
    expect(existsSync(artifact(root, "manifest.json"))).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/runtime/src/bootstrap.test.ts`
Expected: FAIL — cannot find module `./bootstrap.js`.

- [ ] **Step 3: Write `bootstrap.ts`**

```ts
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { artifact, runtimeDir } from "./paths.js";
import { buildSnapshot } from "./snapshot.js";
import { summarizeArchitecture } from "./architecture.js";
import { planCacheBoundaries } from "./cache-plan.js";
import { MemoryStore } from "./memory.js";
import { defaultRoutingTable } from "./routing.js";

const CONTRACT_VERSION = "1";

export interface BootstrapResult {
  runtimeDir: string;
  fileCount: number;
  stacks: string[];
}

function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2));
}
function writeText(path: string, value: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value);
}

/** Pass a fixed timestamp for deterministic/testable runs. */
export function bootstrap(root: string, generatedAt = "unknown"): BootstrapResult {
  mkdirSync(runtimeDir(root), { recursive: true });

  const snapshot = buildSnapshot(root);
  writeJson(artifact(root, "snapshot.json"), snapshot);
  writeText(artifact(root, "architecture.md"), summarizeArchitecture(snapshot));
  writeJson(artifact(root, "cache", "cache-boundaries.json"), planCacheBoundaries(snapshot));
  writeJson(artifact(root, "cache", "cache-manifest.json"), {
    cacheable: ["L0", "L1", "L2"], ttlHint: "until invalidationHash changes",
  });

  new MemoryStore(root).init();
  writeJson(artifact(root, "routing", "routing-table.json"), defaultRoutingTable());

  writeJson(artifact(root, "manifest.json"), {
    contractVersion: CONTRACT_VERSION,
    generatedAt,
    stacks: snapshot.stacks,
    fileCount: snapshot.files.length,
  });

  return { runtimeDir: runtimeDir(root), fileCount: snapshot.files.length, stacks: snapshot.stacks };
}
```

- [ ] **Step 4: Write `index.ts` barrel**

```ts
export * from "./paths.js";
export * from "./snapshot.js";
export * from "./architecture.js";
export * from "./cache-plan.js";
export * from "./memory.js";
export * from "./routing.js";
export * from "./bootstrap.js";
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run packages/runtime/src/bootstrap.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 6: Commit**

```bash
git add packages/runtime/src/bootstrap.ts packages/runtime/src/index.ts packages/runtime/src/bootstrap.test.ts
git commit -m "feat(runtime): bootstrap orchestrator writing full .runtime/ artifact set"
```

---

## Phase 3: Code Graph — extraction (`packages/code-graph`)

### Task 3.0: Package setup

**Files:**
- Create: `packages/code-graph/package.json`
- Create: `packages/code-graph/tsconfig.json`

- [ ] **Step 1: Create `packages/code-graph/package.json`**

```json
{
  "name": "@chastiefol/code-graph",
  "version": "0.1.0",
  "type": "module",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "exports": { ".": "./dist/index.js" },
  "dependencies": {
    "@chastiefol/core": "0.1.0",
    "@chastiefol/runtime": "0.1.0",
    "neo4j-driver": "^6.0.0",
    "typescript": "^5.6.0",
    "fast-glob": "^3.3.0"
  }
}
```

- [ ] **Step 2: Create `packages/code-graph/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "outDir": "dist", "rootDir": "src" },
  "references": [{ "path": "../core" }, { "path": "../runtime" }],
  "include": ["src/**/*"]
}
```

- [ ] **Step 3: Install**

Run: `npm install`
Expected: installs `neo4j-driver`, links workspaces.

- [ ] **Step 4: Commit**

```bash
git add packages/code-graph/package.json packages/code-graph/tsconfig.json package-lock.json
git commit -m "chore(code-graph): package setup"
```

### Task 3.1: Scanner

**Files:**
- Create: `packages/code-graph/src/scanner.ts`
- Test: `packages/code-graph/src/scanner.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/code-graph/src/scanner.test.ts`
Expected: FAIL — cannot find module `./scanner.js`.

- [ ] **Step 3: Write minimal implementation**

```ts
import { join } from "node:path";
import type { ScannedFile } from "@chastiefol/core";
import { buildSnapshot } from "@chastiefol/runtime";

export function scan(root: string): ScannedFile[] {
  const snap = buildSnapshot(root);
  return snap.files.map((f) => ({
    path: join(root, f.relPath),
    relPath: f.relPath,
    ext: f.ext,
    layer: f.layer,
    language: f.language,
    hash: f.hash,
    size: f.size,
  }));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/code-graph/src/scanner.test.ts`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
git add packages/code-graph/src/scanner.ts packages/code-graph/src/scanner.test.ts
git commit -m "feat(code-graph): scanner reusing runtime snapshot"
```

### Task 3.2: TSX/React extractor

**Files:**
- Create: `packages/code-graph/src/extractors/tsx.ts`
- Test: `packages/code-graph/src/extractors/tsx.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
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
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/code-graph/src/extractors/tsx.test.ts`
Expected: FAIL — cannot find module `./tsx.js`.

- [ ] **Step 3: Write minimal implementation**

```ts
import ts from "typescript";
import type { ExtractorProvider, ScannedFile, RawGraphFragment, GraphNode, UnresolvedRef } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const HOOK_RE = /^use[A-Z]/;

function returnsJsx(node: ts.Node): boolean {
  let found = false;
  const visit = (n: ts.Node) => {
    if (found) return;
    if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n)) { found = true; return; }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
}

export class TsxProvider implements ExtractorProvider {
  readonly name = "tsx";
  readonly languages = ["typescript", "javascript"];

  supports(file: ScannedFile): boolean {
    return [".ts", ".tsx", ".js", ".jsx"].includes(file.ext);
  }

  extract(file: ScannedFile, contents: string): RawGraphFragment {
    const sf = ts.createSourceFile(file.relPath, contents, ts.ScriptTarget.Latest, true,
      file.ext.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

    const nodes: GraphNode[] = [];
    const unresolved: UnresolvedRef[] = [];

    const fileUid = uid(file.layer, "File", file.relPath, file.relPath);
    nodes.push({ uid: fileUid, kind: "File", layer: file.layer, name: file.relPath, path: file.relPath });

    const addComponent = (name: string, isDefault: boolean, body: ts.Node) => {
      if (!returnsJsx(body)) return false;
      const u = uid(file.layer, "Component", file.relPath, name);
      nodes.push({ uid: u, kind: "Component", layer: file.layer, name, path: file.relPath, props: { isDefault } });
      return true;
    };
    const addFunction = (name: string) => {
      const u = uid(file.layer, "Function", file.relPath, name);
      nodes.push({ uid: u, kind: "Function", layer: file.layer, name, path: file.relPath });
    };

    const visit = (node: ts.Node) => {
      // imports
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        unresolved.push({ type: "IMPORTS", fromUid: fileUid, target: node.moduleSpecifier.text });
      }
      // function declarations
      if (ts.isFunctionDeclaration(node) && node.name) {
        const name = node.name.text;
        const isDefault = !!node.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);
        if (!addComponent(name, isDefault, node)) addFunction(name);
      }
      // const X = () => {...}
      if (ts.isVariableStatement(node)) {
        for (const decl of node.declarationList.declarations) {
          if (ts.isIdentifier(decl.name) && decl.initializer &&
              (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer))) {
            if (!addComponent(decl.name.text, false, decl.initializer)) addFunction(decl.name.text);
          }
        }
      }
      // call expressions: hooks + fetch + axios
      if (ts.isCallExpression(node)) {
        const expr = node.expression;
        if (ts.isIdentifier(expr) && HOOK_RE.test(expr.text)) {
          unresolved.push({ type: "USES_HOOK", fromUid: fileUid, target: expr.text });
        }
        const isFetch = ts.isIdentifier(expr) && expr.text === "fetch";
        const isAxios = ts.isPropertyAccessExpression(expr) && ts.isIdentifier(expr.expression) && expr.expression.text === "axios";
        if (isFetch || isAxios) {
          const arg = node.arguments[0];
          if (arg && ts.isStringLiteral(arg)) {
            unresolved.push({ type: "REQUESTS_API", fromUid: fileUid, target: arg.text,
              props: isAxios && ts.isPropertyAccessExpression(expr) ? { method: expr.name.text } : {} });
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);

    return { file: file.relPath, nodes, edges: [], unresolved };
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/code-graph/src/extractors/tsx.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add packages/code-graph/src/extractors/tsx.ts packages/code-graph/src/extractors/tsx.test.ts
git commit -m "feat(code-graph): TSX/React extractor (components, hooks, imports, API calls)"
```

### Task 3.3: C# extractor

**Files:**
- Create: `packages/code-graph/src/extractors/csharp.ts`
- Test: `packages/code-graph/src/extractors/csharp.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/code-graph/src/extractors/csharp.test.ts`
Expected: FAIL — cannot find module `./csharp.js`.

- [ ] **Step 3: Write minimal implementation**

```ts
import type { ExtractorProvider, ScannedFile, RawGraphFragment, GraphNode, UnresolvedRef } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const CLASS_RE = /(?:\[(?<attrs>[^\]]*)\]\s*)*(?:public|internal|abstract|sealed|\s)*class\s+(?<name>\w+)\s*(?::\s*(?<bases>[\w\s,<>]+))?\s*\{/g;
const ROUTE_RE = /\[Route\("(?<route>[^"]+)"\)\]/;
const HTTP_RE = /\[Http(?<verb>Get|Post|Put|Delete|Patch)(?:\("(?<sub>[^"]*)"\))?\]/g;
const CTOR_PARAM_RE = /\(([^)]*)\)/;

function attrsBlockBefore(source: string, classIndex: number): string {
  // capture the contiguous attribute lines immediately preceding the class keyword
  const head = source.slice(0, classIndex);
  const m = head.match(/((?:\s*\[[^\]]*\]\s*)*)$/);
  return m ? m[1] : "";
}

export class CSharpProvider implements ExtractorProvider {
  readonly name = "csharp";
  readonly languages = ["csharp"];

  supports(file: ScannedFile): boolean {
    return file.ext === ".cs";
  }

  extract(file: ScannedFile, contents: string): RawGraphFragment {
    const nodes: GraphNode[] = [];
    const unresolved: UnresolvedRef[] = [];

    const fileUid = uid(file.layer, "File", file.relPath, file.relPath);
    nodes.push({ uid: fileUid, kind: "File", layer: file.layer, name: file.relPath, path: file.relPath });

    let cm: RegExpExecArray | null;
    CLASS_RE.lastIndex = 0;
    while ((cm = CLASS_RE.exec(contents)) !== null) {
      const name = cm.groups!.name;
      const bases = (cm.groups!.bases ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      const attrs = attrsBlockBefore(contents, cm.index);
      const isController = /\[ApiController\]/.test(attrs) || /Controller$/.test(name) || bases.some((b) => /Controller/.test(b));
      const isService = /Service$/.test(name);
      const kind = isController ? "Controller" : isService ? "Service" : "Class";

      const routeMatch = attrs.match(ROUTE_RE);
      const routePrefix = routeMatch?.groups?.route ?? "";

      const classUid = uid(file.layer, kind, file.relPath, name);
      nodes.push({
        uid: classUid, kind: kind as GraphNode["kind"], layer: file.layer, name, path: file.relPath,
        props: isController ? { routePrefix } : {},
      });

      // EXTENDS / IMPLEMENTS: first base is class, rest interfaces (heuristic: I-prefixed => interface)
      for (const b of bases) {
        const isInterface = /^I[A-Z]/.test(b);
        unresolved.push({ type: isInterface ? "IMPLEMENTS" : "EXTENDS", fromUid: classUid, target: b });
      }

      // constructor DI: find `ClassName(...)` param list
      const ctorRe = new RegExp(`${name}\\s*\\(([^)]*)\\)`);
      const ctor = contents.match(ctorRe);
      if (ctor) {
        const params = ctor[1].split(",").map((s) => s.trim()).filter(Boolean);
        for (const param of params) {
          const typeName = param.split(/\s+/)[0];
          if (typeName) unresolved.push({ type: "DEPENDS_ON", fromUid: classUid, target: typeName });
        }
      }

      // endpoints (controllers only): scan HTTP attributes in the class body
      if (isController) {
        let hm: RegExpExecArray | null;
        HTTP_RE.lastIndex = 0;
        while ((hm = HTTP_RE.exec(contents)) !== null) {
          const verb = hm.groups!.verb.toUpperCase();
          const sub = hm.groups!.sub ?? "";
          const route = [routePrefix, sub].filter(Boolean).join("/");
          const epUid = uid(file.layer, "Endpoint", file.relPath, `${verb} ${route}`);
          nodes.push({
            uid: epUid, kind: "Endpoint", layer: file.layer, name: `${verb} ${route}`, path: file.relPath,
            props: { method: verb, route, controller: name },
          });
          unresolved.push({ type: "HANDLED_BY", fromUid: epUid, target: name });
        }
      }
    }

    return { file: file.relPath, nodes, edges: [], unresolved };
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/code-graph/src/extractors/csharp.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add packages/code-graph/src/extractors/csharp.ts packages/code-graph/src/extractors/csharp.test.ts
git commit -m "feat(code-graph): C# structural extractor (controllers, endpoints, services, DI)"
```

### Task 3.4: HTML & CSS extractors + registry

**Files:**
- Create: `packages/code-graph/src/extractors/html.ts`
- Create: `packages/code-graph/src/extractors/css.ts`
- Create: `packages/code-graph/src/extractors/registry.ts`
- Test: `packages/code-graph/src/extractors/registry.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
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
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/code-graph/src/extractors/registry.test.ts`
Expected: FAIL — cannot find module `./registry.js`.

- [ ] **Step 3: Write `html.ts`**

```ts
import type { ExtractorProvider, ScannedFile, RawGraphFragment, GraphNode, UnresolvedRef } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const SCRIPT_RE = /<script[^>]*\bsrc=["']([^"']+)["']/gi;
const LINK_RE = /<link[^>]*\bhref=["']([^"']+)["']/gi;

export class HtmlProvider implements ExtractorProvider {
  readonly name = "html";
  readonly languages = ["html"];
  supports(file: ScannedFile): boolean { return file.ext === ".html"; }

  extract(file: ScannedFile, contents: string): RawGraphFragment {
    const nodes: GraphNode[] = [];
    const unresolved: UnresolvedRef[] = [];
    const u = uid(file.layer, "Template", file.relPath, file.relPath);
    nodes.push({ uid: u, kind: "Template", layer: file.layer, name: file.relPath, path: file.relPath });
    let m: RegExpExecArray | null;
    SCRIPT_RE.lastIndex = 0;
    while ((m = SCRIPT_RE.exec(contents))) unresolved.push({ type: "IMPORTS", fromUid: u, target: m[1] });
    LINK_RE.lastIndex = 0;
    while ((m = LINK_RE.exec(contents))) unresolved.push({ type: "STYLES_WITH", fromUid: u, target: m[1] });
    return { file: file.relPath, nodes, edges: [], unresolved };
  }
}
```

- [ ] **Step 4: Write `css.ts`**

```ts
import type { ExtractorProvider, ScannedFile, RawGraphFragment, GraphNode } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const CLASS_RE = /\.([a-zA-Z_][\w-]*)/g;

export class CssProvider implements ExtractorProvider {
  readonly name = "css";
  readonly languages = ["css", "scss"];
  supports(file: ScannedFile): boolean { return file.ext === ".css" || file.ext === ".scss"; }

  extract(file: ScannedFile, contents: string): RawGraphFragment {
    const classes = new Set<string>();
    let m: RegExpExecArray | null;
    CLASS_RE.lastIndex = 0;
    while ((m = CLASS_RE.exec(contents))) classes.add(m[1]);
    const u = uid(file.layer, "StyleFile", file.relPath, file.relPath);
    const node: GraphNode = {
      uid: u, kind: "StyleFile", layer: file.layer, name: file.relPath, path: file.relPath,
      props: { classes: [...classes].sort() },
    };
    return { file: file.relPath, nodes: [node], edges: [], unresolved: [] };
  }
}
```

- [ ] **Step 5: Write `registry.ts`**

```ts
import type { ExtractorProvider, ScannedFile } from "@chastiefol/core";
import { TsxProvider } from "./tsx.js";
import { CSharpProvider } from "./csharp.js";
import { HtmlProvider } from "./html.js";
import { CssProvider } from "./css.js";

export const PROVIDERS: ExtractorProvider[] = [
  new TsxProvider(),
  new CSharpProvider(),
  new HtmlProvider(),
  new CssProvider(),
];

export function pickProvider(file: ScannedFile): ExtractorProvider | undefined {
  return PROVIDERS.find((p) => p.supports(file));
}
```

- [ ] **Step 6: Run test to verify it passes**

Run: `npx vitest run packages/code-graph/src/extractors/registry.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 7: Commit**

```bash
git add packages/code-graph/src/extractors/html.ts packages/code-graph/src/extractors/css.ts packages/code-graph/src/extractors/registry.ts packages/code-graph/src/extractors/registry.test.ts
git commit -m "feat(code-graph): HTML + CSS extractors and provider registry"
```

---

## Phase 4: Code Graph — resolution, schema, graph layer, tools

### Task 4.1: Cross-layer resolver

**Files:**
- Create: `packages/code-graph/src/resolver.ts`
- Test: `packages/code-graph/src/resolver.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { resolveCrossLayer } from "./resolver.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const compUid = uid("frontend", "Component", "OrderList.tsx", "OrderList");
const epUid = uid("backend", "Endpoint", "OrdersController.cs", "GET api/orders/{id}");

const frontend: RawGraphFragment = {
  file: "OrderList.tsx",
  nodes: [{ uid: compUid, kind: "Component", layer: "frontend", name: "OrderList", path: "OrderList.tsx" }],
  edges: [],
  unresolved: [{ type: "REQUESTS_API", fromUid: compUid, target: "/api/orders/123" }],
};
const backend: RawGraphFragment = {
  file: "OrdersController.cs",
  nodes: [{ uid: epUid, kind: "Endpoint", layer: "backend", name: "GET api/orders/{id}", path: "OrdersController.cs",
            props: { method: "GET", route: "api/orders/{id}", controller: "OrdersController" } }],
  edges: [],
  unresolved: [],
};

describe("resolveCrossLayer", () => {
  it("matches a frontend API url to a backend endpoint route template (REQUESTS_API edge)", () => {
    const edges = resolveCrossLayer([frontend, backend]);
    const link = edges.find((e) => e.type === "REQUESTS_API");
    expect(link?.fromUid).toBe(compUid);
    expect(link?.toUid).toBe(epUid);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/code-graph/src/resolver.test.ts`
Expected: FAIL — cannot find module `./resolver.js`.

- [ ] **Step 3: Write minimal implementation**

```ts
import type { RawGraphFragment, GraphEdge, GraphNode } from "@chastiefol/core";

/** Convert a concrete url path or a route template to a comparable segment pattern. */
function normalizeRoute(path: string): string[] {
  return path
    .replace(/^https?:\/\/[^/]+/, "")
    .split("?")[0]
    .split("/")
    .filter(Boolean)
    .map((seg) => (/^\{.+\}$/.test(seg) || /^\d+$/.test(seg) ? "*" : seg.toLowerCase()));
}

function routeMatches(urlPath: string, template: string): boolean {
  const a = normalizeRoute(urlPath);
  const b = normalizeRoute(template);
  if (a.length !== b.length) return false;
  return a.every((seg, i) => seg === b[i] || seg === "*" || b[i] === "*");
}

export function resolveCrossLayer(fragments: RawGraphFragment[]): GraphEdge[] {
  const endpoints: GraphNode[] = [];
  for (const f of fragments) for (const n of f.nodes) if (n.kind === "Endpoint") endpoints.push(n);

  const edges: GraphEdge[] = [];
  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type !== "REQUESTS_API") continue;
      const match = endpoints.find((ep) => routeMatches(ref.target, String(ep.props?.route ?? "")));
      if (match) {
        edges.push({ type: "REQUESTS_API", fromUid: ref.fromUid, toUid: match.uid, props: { url: ref.target } });
      }
    }
  }
  return edges;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/code-graph/src/resolver.test.ts`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
git add packages/code-graph/src/resolver.ts packages/code-graph/src/resolver.test.ts
git commit -m "feat(code-graph): cross-layer resolver matching API urls to C# routes"
```

### Task 4.2: Within-fragment ref resolution (imports, hooks, DI, handled_by)

**Files:**
- Create: `packages/code-graph/src/resolve-local.ts`
- Test: `packages/code-graph/src/resolve-local.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { resolveLocalRefs } from "./resolve-local.js";
import type { RawGraphFragment } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const epUid = uid("backend", "Endpoint", "OrdersController.cs", "GET api/orders");
const ctrlUid = uid("backend", "Controller", "OrdersController.cs", "OrdersController");
const svcUid = uid("backend", "Service", "OrderService.cs", "OrderService");

const frags: RawGraphFragment[] = [
  {
    file: "OrdersController.cs",
    nodes: [
      { uid: ctrlUid, kind: "Controller", layer: "backend", name: "OrdersController", path: "OrdersController.cs", props: { routePrefix: "api/orders" } },
      { uid: epUid, kind: "Endpoint", layer: "backend", name: "GET api/orders", path: "OrdersController.cs", props: { method: "GET", route: "api/orders", controller: "OrdersController" } },
    ],
    edges: [],
    unresolved: [
      { type: "HANDLED_BY", fromUid: epUid, target: "OrdersController" },
      { type: "DEPENDS_ON", fromUid: ctrlUid, target: "IOrderService" },
    ],
  },
  {
    file: "OrderService.cs",
    nodes: [{ uid: svcUid, kind: "Service", layer: "backend", name: "OrderService", path: "OrderService.cs" }],
    edges: [],
    unresolved: [{ type: "IMPLEMENTS", fromUid: svcUid, target: "IOrderService" }],
  },
];

describe("resolveLocalRefs", () => {
  it("resolves HANDLED_BY endpoint->controller by name", () => {
    const edges = resolveLocalRefs(frags);
    expect(edges.some((e) => e.type === "HANDLED_BY" && e.fromUid === epUid && e.toUid === ctrlUid)).toBe(true);
  });
  it("resolves DEPENDS_ON to the implementing service via interface name", () => {
    const edges = resolveLocalRefs(frags);
    expect(edges.some((e) => e.type === "DEPENDS_ON" && e.fromUid === ctrlUid && e.toUid === svcUid)).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/code-graph/src/resolve-local.test.ts`
Expected: FAIL — cannot find module `./resolve-local.js`.

- [ ] **Step 3: Write minimal implementation**

```ts
import type { RawGraphFragment, GraphEdge, GraphNode } from "@chastiefol/core";

export function resolveLocalRefs(fragments: RawGraphFragment[]): GraphEdge[] {
  const allNodes: GraphNode[] = fragments.flatMap((f) => f.nodes);
  const byName = new Map<string, GraphNode[]>();
  for (const n of allNodes) {
    const list = byName.get(n.name) ?? [];
    list.push(n);
    byName.set(n.name, list);
  }
  // map interface name -> implementing class via IMPLEMENTS refs
  const implementorByInterface = new Map<string, string>();
  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type === "IMPLEMENTS") implementorByInterface.set(ref.target, ref.fromUid);
    }
  }

  const edges: GraphEdge[] = [];
  for (const f of fragments) {
    for (const ref of f.unresolved) {
      if (ref.type === "IMPLEMENTS" || ref.type === "REQUESTS_API") continue; // handled elsewhere
      let toUid: string | undefined;
      if (ref.type === "DEPENDS_ON") {
        toUid = implementorByInterface.get(ref.target) ?? byName.get(ref.target)?.[0]?.uid;
      } else {
        toUid = byName.get(ref.target)?.[0]?.uid;
      }
      if (toUid) edges.push({ type: ref.type, fromUid: ref.fromUid, toUid, props: ref.props });
    }
  }
  return edges;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/code-graph/src/resolve-local.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add packages/code-graph/src/resolve-local.ts packages/code-graph/src/resolve-local.test.ts
git commit -m "feat(code-graph): local ref resolution (handled_by, depends_on via interface)"
```

### Task 4.3: Schema Cypher

**Files:**
- Create: `packages/code-graph/src/schema.ts`
- Test: `packages/code-graph/src/schema.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/code-graph/src/schema.test.ts`
Expected: FAIL — cannot find module `./schema.js`.

- [ ] **Step 3: Write minimal implementation**

```ts
import type { NodeKind, Layer } from "@chastiefol/core";

export const SCHEMA_STATEMENTS: string[] = [
  "CREATE CONSTRAINT node_uid IF NOT EXISTS FOR (n:Node) REQUIRE n.uid IS UNIQUE",
  "CREATE INDEX file_path IF NOT EXISTS FOR (f:File) ON (f.path)",
  "CREATE INDEX endpoint_rt IF NOT EXISTS FOR (e:Endpoint) ON (e.route)",
  "CREATE INDEX comp_name IF NOT EXISTS FOR (c:Component) ON (c.name)",
  "CREATE INDEX fn_name IF NOT EXISTS FOR (fn:Function) ON (fn.name)",
];

export function labelsFor(kind: NodeKind, layer: Layer): string {
  const layerLabel = layer.charAt(0).toUpperCase() + layer.slice(1);
  return `Node:${kind}:${layerLabel}`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/code-graph/src/schema.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add packages/code-graph/src/schema.ts packages/code-graph/src/schema.test.ts
git commit -m "feat(code-graph): Neo4j schema statements and additive label helper"
```

### Task 4.4: Neo4jClient + GraphBuilder (unit-tested via a fake driver)

**Files:**
- Create: `packages/code-graph/src/neo4j-client.ts`
- Create: `packages/code-graph/src/graph-builder.ts`
- Test: `packages/code-graph/src/graph-builder.test.ts`

- [ ] **Step 1: Write the failing test (uses an injected fake session to avoid a live DB)**

```ts
import { describe, it, expect } from "vitest";
import { GraphBuilder } from "./graph-builder.js";
import type { GraphNode, GraphEdge } from "@chastiefol/core";

// Fake GraphStore-compatible recorder
class FakeStore {
  queries: { cypher: string; params?: Record<string, unknown> }[] = [];
  async initSchema() {}
  async runQuery(cypher: string, params?: Record<string, unknown>) {
    this.queries.push({ cypher, params });
    return [];
  }
  async close() {}
}

const node: GraphNode = { uid: "u1", kind: "Service", layer: "backend", name: "OrderService", path: "OrderService.cs" };
const edge: GraphEdge = { type: "DEPENDS_ON", fromUid: "u1", toUid: "u2" };

describe("GraphBuilder", () => {
  it("upsertNode issues a MERGE on uid with additive labels", async () => {
    const store = new FakeStore();
    const gb = new GraphBuilder(store as any);
    await gb.upsertNode(node);
    const q = store.queries.at(-1)!;
    expect(q.cypher).toMatch(/MERGE/);
    expect(q.cypher).toMatch(/uid/);
    expect(q.params?.uid).toBe("u1");
  });
  it("upsertEdge issues a MERGE relationship between two uids", async () => {
    const store = new FakeStore();
    const gb = new GraphBuilder(store as any);
    await gb.upsertEdge(edge);
    const q = store.queries.at(-1)!;
    expect(q.cypher).toMatch(/DEPENDS_ON/);
    expect(q.params?.from).toBe("u1");
    expect(q.params?.to).toBe("u2");
  });
  it("clearGraph deletes all :Node", async () => {
    const store = new FakeStore();
    const gb = new GraphBuilder(store as any);
    await gb.clearGraph();
    expect(store.queries.at(-1)!.cypher).toMatch(/DETACH DELETE/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/code-graph/src/graph-builder.test.ts`
Expected: FAIL — cannot find module `./graph-builder.js`.

- [ ] **Step 3: Write `neo4j-client.ts`**

```ts
import neo4j, { type Driver } from "neo4j-driver";
import type { GraphStore, GraphNode, GraphEdge } from "@chastiefol/core";
import { SCHEMA_STATEMENTS } from "./schema.js";
import { GraphBuilder } from "./graph-builder.js";

export interface Neo4jConfig { uri: string; user: string; password: string; }

export class Neo4jClient implements GraphStore {
  private driver: Driver;
  private builder: GraphBuilder;

  constructor(cfg: Neo4jConfig) {
    this.driver = neo4j.driver(cfg.uri, neo4j.auth.basic(cfg.user, cfg.password));
    this.builder = new GraphBuilder(this);
  }

  async runQuery(cypher: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>[]> {
    const session = this.driver.session();
    try {
      const res = await session.run(cypher, params);
      return res.records.map((r) => r.toObject() as Record<string, unknown>);
    } finally {
      await session.close();
    }
  }

  async createNode(node: GraphNode): Promise<void> { await this.builder.upsertNode(node); }
  async createRelationship(edge: GraphEdge): Promise<void> { await this.builder.upsertEdge(edge); }

  async initSchema(): Promise<void> {
    for (const stmt of SCHEMA_STATEMENTS) await this.runQuery(stmt);
  }
  async upsertNode(node: GraphNode) { return this.builder.upsertNode(node); }
  async upsertEdge(edge: GraphEdge) { return this.builder.upsertEdge(edge); }
  async batchInsert(nodes: GraphNode[], edges: GraphEdge[]) { return this.builder.batchInsert(nodes, edges); }
  async clearGraph() { return this.builder.clearGraph(); }
  async incrementalUpdate(changedFiles: string[], nodes: GraphNode[], edges: GraphEdge[]) {
    return this.builder.incrementalUpdate(changedFiles, nodes, edges);
  }
  async close(): Promise<void> { await this.driver.close(); }
}
```

- [ ] **Step 4: Write `graph-builder.ts`**

```ts
import type { GraphNode, GraphEdge } from "@chastiefol/core";
import { labelsFor } from "./schema.js";

/** Minimal surface GraphBuilder needs from a store. */
export interface QueryRunner {
  runQuery(cypher: string, params?: Record<string, unknown>): Promise<Record<string, unknown>[]>;
}

export class GraphBuilder {
  constructor(private store: QueryRunner) {}

  async upsertNode(node: GraphNode): Promise<void> {
    const labels = labelsFor(node.kind, node.layer);
    const props = { uid: node.uid, name: node.name, path: node.path, layer: node.layer, ...(node.props ?? {}) };
    await this.store.runQuery(
      `MERGE (n:${labels} {uid: $uid}) SET n += $props`,
      { uid: node.uid, props },
    );
  }

  async upsertEdge(edge: GraphEdge): Promise<void> {
    await this.store.runQuery(
      `MATCH (a:Node {uid: $from}) MATCH (b:Node {uid: $to})
       MERGE (a)-[r:${edge.type}]->(b) SET r += $props`,
      { from: edge.fromUid, to: edge.toUid, props: edge.props ?? {} },
    );
  }

  async batchInsert(nodes: GraphNode[], edges: GraphEdge[]): Promise<void> {
    for (const n of nodes) await this.upsertNode(n);
    for (const e of edges) await this.upsertEdge(e);
  }

  async clearGraph(): Promise<void> {
    await this.store.runQuery(`MATCH (n:Node) DETACH DELETE n`);
  }

  async incrementalUpdate(changedFiles: string[], nodes: GraphNode[], edges: GraphEdge[]): Promise<void> {
    if (changedFiles.length > 0) {
      await this.store.runQuery(
        `MATCH (n:Node) WHERE n.path IN $paths DETACH DELETE n`,
        { paths: changedFiles },
      );
    }
    await this.batchInsert(nodes, edges);
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run packages/code-graph/src/graph-builder.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 6: Commit**

```bash
git add packages/code-graph/src/neo4j-client.ts packages/code-graph/src/graph-builder.ts packages/code-graph/src/graph-builder.test.ts
git commit -m "feat(code-graph): Neo4j client + idempotent graph builder"
```

### Task 4.5: Indexer pipeline + config + barrel

**Files:**
- Create: `packages/code-graph/src/config.ts`
- Create: `packages/code-graph/src/indexer.ts`
- Create: `packages/code-graph/src/index.ts`
- Test: `packages/code-graph/src/indexer.test.ts`

- [ ] **Step 1: Write the failing test (drives the pipeline against a fake store)**

```ts
import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildGraph } from "./indexer.js";
import type { GraphNode, GraphEdge } from "@chastiefol/core";

class FakeStore {
  nodes: GraphNode[] = []; edges: GraphEdge[] = [];
  async initSchema() {}
  async upsertNode(n: GraphNode) { this.nodes.push(n); }
  async upsertEdge(e: GraphEdge) { this.edges.push(e); }
  async batchInsert(n: GraphNode[], e: GraphEdge[]) { this.nodes.push(...n); this.edges.push(...e); }
  async clearGraph() { this.nodes = []; this.edges = []; }
  async incrementalUpdate() {}
  async runQuery() { return []; }
  async close() {}
}

let root: string;
function setup() {
  root = mkdtempSync(join(tmpdir(), "idx-"));
  writeFileSync(join(root, "OrderList.tsx"),
    `export default function OrderList(){ fetch("/api/orders/1"); return <div/>; }`);
  writeFileSync(join(root, "OrdersController.cs"),
    `[ApiController][Route("api/orders")] public class OrdersController : ControllerBase { private readonly IOrderService _s; public OrdersController(IOrderService s){_s=s;} [HttpGet("{id}")] public IActionResult Get(int id)=>Ok(); }`);
  writeFileSync(join(root, "OrderService.cs"),
    `public class OrderService : IOrderService { }`);
}

describe("buildGraph pipeline", () => {
  it("produces the full React->API->C# chain in the store", async () => {
    setup();
    const store = new FakeStore();
    try {
      await buildGraph(root, store as any);
      // component exists
      expect(store.nodes.some((n) => n.kind === "Component" && n.name === "OrderList")).toBe(true);
      // endpoint exists
      const ep = store.nodes.find((n) => n.kind === "Endpoint");
      expect(ep).toBeTruthy();
      // REQUESTS_API edge from component to endpoint
      const comp = store.nodes.find((n) => n.kind === "Component")!;
      expect(store.edges.some((e) => e.type === "REQUESTS_API" && e.fromUid === comp.uid && e.toUid === ep!.uid)).toBe(true);
      // HANDLED_BY endpoint -> controller
      const ctrl = store.nodes.find((n) => n.kind === "Controller")!;
      expect(store.edges.some((e) => e.type === "HANDLED_BY" && e.fromUid === ep!.uid && e.toUid === ctrl.uid)).toBe(true);
      // DEPENDS_ON controller -> service
      const svc = store.nodes.find((n) => n.kind === "Service")!;
      expect(store.edges.some((e) => e.type === "DEPENDS_ON" && e.fromUid === ctrl.uid && e.toUid === svc.uid)).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/code-graph/src/indexer.test.ts`
Expected: FAIL — cannot find module `./indexer.js`.

- [ ] **Step 3: Write `config.ts`**

```ts
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { Neo4jConfig } from "./neo4j-client.js";

export function loadConfig(root: string): Neo4jConfig {
  const path = join(root, ".code-graph.json");
  const fromEnv: Neo4jConfig = {
    uri: process.env.NEO4J_URI ?? "bolt://localhost:7687",
    user: process.env.NEO4J_USER ?? "neo4j",
    password: process.env.NEO4J_PASSWORD ?? "neo4j",
  };
  if (existsSync(path)) {
    const file = JSON.parse(readFileSync(path, "utf8"));
    return { ...fromEnv, ...file };
  }
  return fromEnv;
}
```

- [ ] **Step 4: Write `indexer.ts`**

```ts
import { readFileSync } from "node:fs";
import type { GraphStore, RawGraphFragment, GraphNode, GraphEdge } from "@chastiefol/core";
import { scan } from "./scanner.js";
import { pickProvider } from "./extractors/registry.js";
import { resolveLocalRefs } from "./resolve-local.js";
import { resolveCrossLayer } from "./resolver.js";

export function extractAll(root: string): RawGraphFragment[] {
  const fragments: RawGraphFragment[] = [];
  for (const file of scan(root)) {
    const provider = pickProvider(file);
    if (!provider) continue;
    const contents = readFileSync(file.path, "utf8");
    fragments.push(provider.extract(file, contents));
  }
  return fragments;
}

export function assemble(fragments: RawGraphFragment[]): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes = fragments.flatMap((f) => f.nodes);
  const edges = [
    ...fragments.flatMap((f) => f.edges),
    ...resolveLocalRefs(fragments),
    ...resolveCrossLayer(fragments),
  ];
  return { nodes, edges };
}

export async function buildGraph(root: string, store: GraphStore): Promise<{ nodeCount: number; edgeCount: number }> {
  await store.initSchema();
  await store.clearGraph();
  const fragments = extractAll(root);
  const { nodes, edges } = assemble(fragments);
  await store.batchInsert(nodes, edges);
  return { nodeCount: nodes.length, edgeCount: edges.length };
}
```

- [ ] **Step 5: Write `index.ts` barrel**

```ts
export * from "./scanner.js";
export * from "./resolver.js";
export * from "./resolve-local.js";
export * from "./schema.js";
export * from "./neo4j-client.js";
export * from "./graph-builder.js";
export * from "./indexer.js";
export * from "./config.js";
export * from "./extractors/registry.js";
export * from "./tools/index.js";
```

- [ ] **Step 6: Run test to verify it passes**

Run: `npx vitest run packages/code-graph/src/indexer.test.ts`
Expected: PASS (1 test) — proves the full cross-layer chain end-to-end without a live DB.

Note: this Step references `./tools/index.js` in the barrel; create a stub now to keep the build green, fleshed out in Task 4.6:

```ts
// packages/code-graph/src/tools/index.ts (temporary stub)
export {};
```

- [ ] **Step 7: Commit**

```bash
git add packages/code-graph/src/config.ts packages/code-graph/src/indexer.ts packages/code-graph/src/index.ts packages/code-graph/src/tools/index.ts packages/code-graph/src/indexer.test.ts
git commit -m "feat(code-graph): end-to-end indexer pipeline (extract->resolve->assemble)"
```

### Task 4.6: Claude tools (JSON-only)

**Files:**
- Modify: `packages/code-graph/src/tools/index.ts` (replace stub)
- Test: `packages/code-graph/src/tools/index.test.ts`

- [ ] **Step 1: Write the failing test (fake store returns canned rows)**

```ts
import { describe, it, expect } from "vitest";
import { getDependencies, getCallers, getImpactAnalysis, getFrontendToBackendChain, getApiFlow, analyzeRepository } from "./index.js";

class FakeStore {
  constructor(private rows: Record<string, unknown>[]) {}
  async runQuery() { return this.rows; }
  async initSchema() {} async upsertNode() {} async upsertEdge() {}
  async batchInsert() {} async clearGraph() {} async incrementalUpdate() {} async close() {}
}

describe("claude tools", () => {
  it("getDependencies returns JSON-serializable object", async () => {
    const store = new FakeStore([{ name: "OrderService", kind: "Service" }]);
    const out = await getDependencies(store as any, "OrdersController");
    expect(() => JSON.stringify(out)).not.toThrow();
    expect(out.symbol).toBe("OrdersController");
    expect(Array.isArray(out.dependencies)).toBe(true);
  });
  it("getImpactAnalysis returns impacted array", async () => {
    const store = new FakeStore([{ name: "OrdersController", kind: "Controller" }]);
    const out = await getImpactAnalysis(store as any, "OrderService");
    expect(out.symbol).toBe("OrderService");
    expect(Array.isArray(out.impacted)).toBe(true);
  });
  it("getFrontendToBackendChain returns chain array", async () => {
    const store = new FakeStore([{ path: ["OrderList", "GET api/orders", "OrdersController", "OrderService"] }]);
    const out = await getFrontendToBackendChain(store as any, "OrderList");
    expect(out.component).toBe("OrderList");
    expect(Array.isArray(out.chains)).toBe(true);
  });
  it("analyzeRepository returns counts object", async () => {
    const store = new FakeStore([{ label: "Component", count: 3 }]);
    const out = await analyzeRepository(store as any);
    expect(Array.isArray(out.nodeCounts)).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/code-graph/src/tools/index.test.ts`
Expected: FAIL — exported tool functions not found.

- [ ] **Step 3: Write implementation (replace the stub)**

```ts
import type { GraphStore } from "@chastiefol/core";

export interface DependenciesResult { symbol: string; dependencies: Record<string, unknown>[]; }
export interface CallersResult { symbol: string; callers: Record<string, unknown>[]; }
export interface ImpactResult { symbol: string; impacted: Record<string, unknown>[]; }
export interface ChainResult { component: string; chains: Record<string, unknown>[]; }
export interface ApiFlowResult { endpoint: string; flow: Record<string, unknown>[]; }
export interface RepoResult { nodeCounts: Record<string, unknown>[]; }

export async function getDependencies(store: GraphStore, symbol: string): Promise<DependenciesResult> {
  const rows = await store.runQuery(
    `MATCH (n:Node {name: $symbol})-[r:CALLS|IMPORTS|DEPENDS_ON|USES_HOOK|REQUESTS_API]->(m:Node)
     RETURN DISTINCT m.name AS name, head(labels(m)) AS kind, type(r) AS via`,
    { symbol },
  );
  return { symbol, dependencies: rows };
}

export async function getCallers(store: GraphStore, symbol: string): Promise<CallersResult> {
  const rows = await store.runQuery(
    `MATCH (n:Node)-[r:CALLS|IMPORTS|DEPENDS_ON|RENDERS|REQUESTS_API]->(m:Node {name: $symbol})
     RETURN DISTINCT n.name AS name, head(labels(n)) AS kind, type(r) AS via`,
    { symbol },
  );
  return { symbol, callers: rows };
}

export async function getImpactAnalysis(store: GraphStore, symbol: string): Promise<ImpactResult> {
  const rows = await store.runQuery(
    `MATCH (m:Node {name: $symbol})<-[:CALLS|DEPENDS_ON|HANDLED_BY|REQUESTS_API|RENDERS*1..6]-(n:Node)
     RETURN DISTINCT n.name AS name, head(labels(n)) AS kind`,
    { symbol },
  );
  return { symbol, impacted: rows };
}

export async function getFrontendToBackendChain(store: GraphStore, component: string): Promise<ChainResult> {
  const rows = await store.runQuery(
    `MATCH p = (c:Component {name: $component})-[:REQUESTS_API]->(:Endpoint)-[:HANDLED_BY]->(:Controller)-[:DEPENDS_ON*0..3]->(:Service)
     RETURN [n IN nodes(p) | n.name] AS path`,
    { component },
  );
  return { component, chains: rows };
}

export async function getApiFlow(store: GraphStore, endpoint: string): Promise<ApiFlowResult> {
  const rows = await store.runQuery(
    `MATCH (e:Endpoint {route: $endpoint})-[:HANDLED_BY]->(ctrl:Controller)
     OPTIONAL MATCH (ctrl)-[:DEPENDS_ON*0..3]->(svc:Service)
     RETURN ctrl.name AS controller, collect(DISTINCT svc.name) AS services`,
    { endpoint },
  );
  return { endpoint, flow: rows };
}

export async function analyzeRepository(store: GraphStore): Promise<RepoResult> {
  const rows = await store.runQuery(
    `MATCH (n:Node) RETURN head(labels(n)) AS label, count(*) AS count ORDER BY count DESC`,
  );
  return { nodeCounts: rows };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/code-graph/src/tools/index.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Full build + full test run**

Run: `npm run build && npm test`
Expected: build succeeds; all unit tests pass.

- [ ] **Step 6: Commit**

```bash
git add packages/code-graph/src/tools/index.ts packages/code-graph/src/tools/index.test.ts
git commit -m "feat(code-graph): JSON-only Claude tool interface (6 tools)"
```

---

## Phase 5: CLI + live Neo4j integration test

### Task 5.0: CLI package setup

**Files:**
- Create: `packages/cli/package.json`
- Create: `packages/cli/tsconfig.json`

- [ ] **Step 1: Create `packages/cli/package.json`**

```json
{
  "name": "@chastiefol/cli",
  "version": "0.1.0",
  "type": "module",
  "bin": {
    "code-graph": "dist/code-graph-cli.js",
    "runtime": "dist/runtime-cli.js"
  },
  "dependencies": {
    "@chastiefol/core": "0.1.0",
    "@chastiefol/runtime": "0.1.0",
    "@chastiefol/code-graph": "0.1.0",
    "commander": "^12.0.0",
    "chokidar": "^4.0.0"
  }
}
```

- [ ] **Step 2: Create `packages/cli/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "outDir": "dist", "rootDir": "src" },
  "references": [{ "path": "../core" }, { "path": "../runtime" }, { "path": "../code-graph" }],
  "include": ["src/**/*"]
}
```

- [ ] **Step 3: Install**

Run: `npm install`
Expected: installs `commander`, `chokidar`.

- [ ] **Step 4: Commit**

```bash
git add packages/cli/package.json packages/cli/tsconfig.json package-lock.json
git commit -m "chore(cli): package setup with code-graph + runtime bins"
```

### Task 5.1: `runtime` CLI

**Files:**
- Create: `packages/cli/src/runtime-cli.ts`
- Test: `packages/cli/src/runtime-cli.test.ts`

- [ ] **Step 1: Write the failing test (invokes the built CLI as a child process)**

```ts
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let root: string;
const cli = join(process.cwd(), "packages/cli/dist/runtime-cli.js");
beforeAll(() => {
  execFileSync("npm", ["run", "build"], { stdio: "ignore", shell: true });
  root = mkdtempSync(join(tmpdir(), "rtcli-"));
  writeFileSync(join(root, "main.ts"), "export const x=1;");
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("runtime CLI", () => {
  it("bootstrap writes .runtime and prints JSON status", () => {
    const out = execFileSync("node", [cli, "bootstrap", root], { encoding: "utf8" });
    expect(existsSync(join(root, ".runtime", "manifest.json"))).toBe(true);
    const parsed = JSON.parse(out);
    expect(parsed.fileCount).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/cli/src/runtime-cli.test.ts`
Expected: FAIL — `runtime-cli.js` not found / not built.

- [ ] **Step 3: Write minimal implementation**

```ts
#!/usr/bin/env node
import { Command } from "commander";
import { resolve } from "node:path";
import { bootstrap, buildSnapshot, summarizeArchitecture, planCacheBoundaries } from "@chastiefol/runtime";

const program = new Command();
program.name("runtime").description("Runtime Orchestrator: generate the .runtime/ OS layer").version("0.1.0");

program.command("bootstrap").argument("[path]", "repo root", ".").action((path) => {
  const result = bootstrap(resolve(path));
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
});
program.command("init").argument("[path]", "repo root", ".").action((path) => {
  const result = bootstrap(resolve(path));
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
});
program.command("snapshot").argument("[path]", "repo root", ".").action((path) => {
  process.stdout.write(JSON.stringify(buildSnapshot(resolve(path)), null, 2) + "\n");
});
program.command("summarize").argument("[path]", "repo root", ".").action((path) => {
  process.stdout.write(summarizeArchitecture(buildSnapshot(resolve(path))) + "\n");
});
program.command("cache").command("plan").argument("[path]", "repo root", ".").action((path) => {
  process.stdout.write(JSON.stringify(planCacheBoundaries(buildSnapshot(resolve(path))), null, 2) + "\n");
});

program.parse();
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run build && npx vitest run packages/cli/src/runtime-cli.test.ts`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
git add packages/cli/src/runtime-cli.ts packages/cli/src/runtime-cli.test.ts
git commit -m "feat(cli): runtime CLI (bootstrap/init/snapshot/summarize/cache plan)"
```

### Task 5.2: `code-graph` CLI

**Files:**
- Create: `packages/cli/src/code-graph-cli.ts`
- Test: covered by Task 5.3 integration (requires live Neo4j). Add a `--help` smoke test here.
- Test: `packages/cli/src/code-graph-cli.test.ts`

- [ ] **Step 1: Write the failing smoke test**

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const cli = join(process.cwd(), "packages/cli/dist/code-graph-cli.js");
beforeAll(() => { execFileSync("npm", ["run", "build"], { stdio: "ignore", shell: true }); });

describe("code-graph CLI", () => {
  it("prints help listing the four commands", () => {
    const out = execFileSync("node", [cli, "--help"], { encoding: "utf8" });
    for (const cmd of ["init", "index", "watch", "query"]) expect(out).toContain(cmd);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/cli/src/code-graph-cli.test.ts`
Expected: FAIL — `code-graph-cli.js` not found.

- [ ] **Step 3: Write minimal implementation**

```ts
#!/usr/bin/env node
import { Command } from "commander";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import chokidar from "chokidar";
import { bootstrap, MemoryStore } from "@chastiefol/runtime";
import {
  loadConfig, Neo4jClient, buildGraph,
  getDependencies, getCallers, getImpactAnalysis,
  getFrontendToBackendChain, getApiFlow, analyzeRepository,
} from "@chastiefol/code-graph";

const program = new Command();
program.name("code-graph").description("Deterministic full-stack code intelligence graph").version("0.1.0");

function client(root: string) { return new Neo4jClient(loadConfig(root)); }

program.command("init").argument("[path]", "repo root", ".").action(async (path) => {
  const root = resolve(path);
  if (!existsSync(`${root}/.runtime/manifest.json`)) bootstrap(root);
  const store = client(root);
  try { await store.initSchema(); process.stdout.write(JSON.stringify({ initialized: true }, null, 2) + "\n"); }
  finally { await store.close(); }
});

program.command("index").argument("[path]", "repo root", ".").action(async (path) => {
  const root = resolve(path);
  if (!existsSync(`${root}/.runtime/manifest.json`)) bootstrap(root);
  const store = client(root);
  try {
    const result = await buildGraph(root, store);
    new MemoryStore(root).registerSkill("code-graph", {
      graphUri: loadConfig(root).uri, ...result,
    });
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  } finally { await store.close(); }
});

program.command("watch").argument("[path]", "repo root", ".").action(async (path) => {
  const root = resolve(path);
  const store = client(root);
  const watcher = chokidar.watch(root, { ignored: /(node_modules|\.git|\.runtime|dist|bin|obj)/, ignoreInitial: true });
  const rebuild = async () => { const r = await buildGraph(root, store); process.stdout.write(JSON.stringify(r) + "\n"); };
  watcher.on("add", rebuild).on("change", rebuild).on("unlink", rebuild);
  process.stdout.write(JSON.stringify({ watching: root }) + "\n");
});

const query = program.command("query").argument("[path]", "repo root", ".");
query.option("--tool <name>", "tool name").option("--symbol <s>", "symbol").option("--cypher <c>", "raw cypher");
query.action(async (path, opts) => {
  const root = resolve(path);
  const store = client(root);
  try {
    let out: unknown;
    if (opts.cypher) out = await store.runQuery(opts.cypher);
    else switch (opts.tool) {
      case "analyzeRepository": out = await analyzeRepository(store); break;
      case "getDependencies": out = await getDependencies(store, opts.symbol); break;
      case "getCallers": out = await getCallers(store, opts.symbol); break;
      case "getImpactAnalysis": out = await getImpactAnalysis(store, opts.symbol); break;
      case "getFrontendToBackendChain": out = await getFrontendToBackendChain(store, opts.symbol); break;
      case "getApiFlow": out = await getApiFlow(store, opts.symbol); break;
      default: out = { error: "unknown tool", tool: opts.tool };
    }
    process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  } finally { await store.close(); }
});

program.parse();
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run build && npx vitest run packages/cli/src/code-graph-cli.test.ts`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
git add packages/cli/src/code-graph-cli.ts packages/cli/src/code-graph-cli.test.ts
git commit -m "feat(cli): code-graph CLI (init/index/watch/query)"
```

### Task 5.3: Live Neo4j integration test + fixture repo

**Files:**
- Create: `fixtures/sample-fullstack/OrderList.tsx`
- Create: `fixtures/sample-fullstack/OrdersController.cs`
- Create: `fixtures/sample-fullstack/OrderService.cs`
- Create: `docker-compose.yml`
- Test: `packages/code-graph/src/integration.neo4j.test.ts`

- [ ] **Step 1: Create the fixture files**

`fixtures/sample-fullstack/OrderList.tsx`:
```tsx
import { useState, useEffect } from "react";
export default function OrderList() {
  const [orders, setOrders] = useState([]);
  useEffect(() => { fetch("/api/orders/123").then(r => r.json()).then(setOrders); }, []);
  return <div className="orders">{orders.length}</div>;
}
```

`fixtures/sample-fullstack/OrdersController.cs`:
```csharp
[ApiController]
[Route("api/orders")]
public class OrdersController : ControllerBase
{
    private readonly IOrderService _service;
    public OrdersController(IOrderService service) { _service = service; }
    [HttpGet("{id}")]
    public IActionResult Get(int id) => Ok(_service.Find(id));
}
```

`fixtures/sample-fullstack/OrderService.cs`:
```csharp
public class OrderService : IOrderService
{
    public object Find(int id) => new { id };
}
```

- [ ] **Step 2: Create `docker-compose.yml`**

```yaml
services:
  neo4j:
    image: neo4j:5
    ports: ["7474:7474", "7687:7687"]
    environment:
      NEO4J_AUTH: neo4j/testpassword
    volumes:
      - ./neo4j/data:/data
```

- [ ] **Step 3: Write the integration test (skips cleanly without a live DB)**

```ts
import { describe, it, expect } from "vitest";
import { resolve } from "node:path";
import { buildGraph, Neo4jClient, getFrontendToBackendChain } from "./index.js";

const hasDb = !!process.env.NEO4J_URI || !!process.env.NEO4J_TEST;
const d = hasDb ? describe : describe.skip;

d("live Neo4j integration", () => {
  it("indexes the fixture repo and traces the React->API->C# chain", async () => {
    const store = new Neo4jClient({
      uri: process.env.NEO4J_URI ?? "bolt://localhost:7687",
      user: process.env.NEO4J_USER ?? "neo4j",
      password: process.env.NEO4J_PASSWORD ?? "testpassword",
    });
    try {
      await buildGraph(resolve("fixtures/sample-fullstack"), store);
      const chain = await getFrontendToBackendChain(store, "OrderList");
      expect(chain.chains.length).toBeGreaterThan(0);
      const path = chain.chains[0].path as string[];
      expect(path).toContain("OrderList");
      expect(path.some((p) => p.includes("OrdersController"))).toBe(true);
      expect(path).toContain("OrderService");
    } finally {
      await store.close();
    }
  });
});
```

- [ ] **Step 4: Run without DB (verify skip) then with DB (verify pass)**

Run (skip path): `npx vitest run packages/code-graph/src/integration.neo4j.test.ts`
Expected: test suite SKIPPED (0 failures).

Run (live path):
```bash
docker compose up -d
NEO4J_URI=bolt://localhost:7687 NEO4J_PASSWORD=testpassword npx vitest run packages/code-graph/src/integration.neo4j.test.ts
```
Expected: PASS — chain `OrderList → ... → OrdersController → OrderService` found.

- [ ] **Step 5: Commit**

```bash
git add fixtures/sample-fullstack docker-compose.yml packages/code-graph/src/integration.neo4j.test.ts
git commit -m "test(code-graph): live Neo4j integration + sample full-stack fixture"
```

---

## Phase 6: The three skills (markdown) + README

### Task 6.1: Runtime Orchestrator Skill markdown

**Files:**
- Create: `skills/runtime-orchestrator-skill/SKILL.md`
- Create: `skills/runtime-orchestrator-skill/cache-strategy.md`
- Create: `skills/runtime-orchestrator-skill/routing-rules.md`
- Create: `skills/runtime-orchestrator-skill/context-compression.md`
- Create: `skills/runtime-orchestrator-skill/memory-hierarchy.md`
- Create: `skills/runtime-orchestrator-skill/execution-modes.md`
- Create: `skills/runtime-orchestrator-skill/token-budget.md`

- [ ] **Step 1: Write `SKILL.md`** with YAML frontmatter (`name`, `description`) and these enforced rules, plus a "Bootstrap the runtime" section documenting the single instruction *"Set up the Runtime Orchestrator Skill by following SKILL.md"* and the commands:

```
node packages/cli/dist/runtime-cli.js bootstrap .
```

Body must state the contract: always bootstrap before heavy work; reuse `.runtime/` if `manifest.json` exists and snapshot hash matches; plan queries against snapshot/memory before reading files; respect cache tier ordering; stay within execution-mode budget; degrade by dropping L3 before L2. Link to the five companion docs.

- [ ] **Step 2: Write the five companion docs** — each ≤1 page, content mirroring the spec §2.2 table rows (cache-strategy → tiers + ordering; routing-rules → query-planning decision procedure; context-compression → prefer graph/snapshot over reads; memory-hierarchy → `.runtime/memory/` contract; execution-modes → index/incremental/query/bootstrap; token-budget → per-mode budgets + degradation).

- [ ] **Step 3: Verify presence**

Run: `node -e "const fs=require('fs');['SKILL.md','cache-strategy.md','routing-rules.md','context-compression.md','memory-hierarchy.md','execution-modes.md','token-budget.md'].forEach(f=>{if(!fs.existsSync('skills/runtime-orchestrator-skill/'+f))throw new Error('missing '+f)});console.log('ok')"`
Expected: prints `ok`.

- [ ] **Step 4: Commit**

```bash
git add skills/runtime-orchestrator-skill
git commit -m "docs(runtime-skill): SKILL.md + companion strategy docs"
```

### Task 6.2: Code Graph Skill markdown

**Files:**
- Create: `skills/code-graph-skill/SKILL.md`
- Create: `skills/code-graph-skill/neo4j-schema.md`
- Create: `skills/code-graph-skill/cypher-cookbook.md`
- Create: `skills/code-graph-skill/analyzers/README.md`
- Create: `skills/code-graph-skill/tools/README.md`

- [ ] **Step 1: Write `SKILL.md`** with frontmatter and the graph-truth enforcement rules verbatim from spec §3.8: always query the graph BEFORE reading files; never guess dependencies; prefer graph truth over heuristics; if graph missing data → request re-index; minimize context; deterministic reasoning only. Include install/usage:

```
node packages/cli/dist/code-graph-cli.js init .
node packages/cli/dist/code-graph-cli.js index .
node packages/cli/dist/code-graph-cli.js query . --tool getFrontendToBackendChain --symbol OrderList
```

- [ ] **Step 2: Write `neo4j-schema.md`** — the node labels table, relationship list, idempotency uid rule, and the constraint/index Cypher from spec §4 (copy `SCHEMA_STATEMENTS`).

- [ ] **Step 3: Write `cypher-cookbook.md`** — the four example workflows from spec §7 as runnable Cypher + the matching tool call:
  - index a repo
  - trace React→API→C# (`getFrontendToBackendChain`)
  - impact analysis (`getImpactAnalysis`)
  - dead code: `MATCH (n:Node) WHERE NOT ()-[:CALLS|RENDERS|IMPORTS|REQUESTS_API]->(n) AND n:Function OR n:Component RETURN n.name`

- [ ] **Step 4: Write `analyzers/README.md`** (one paragraph per extractor: TSX, C#, HTML, CSS — what each detects) and `tools/README.md` (one entry per tool with its JSON output shape).

- [ ] **Step 5: Verify presence**

Run: `node -e "const fs=require('fs');['SKILL.md','neo4j-schema.md','cypher-cookbook.md','analyzers/README.md','tools/README.md'].forEach(f=>{if(!fs.existsSync('skills/code-graph-skill/'+f))throw new Error('missing '+f)});console.log('ok')"`
Expected: prints `ok`.

- [ ] **Step 6: Commit**

```bash
git add skills/code-graph-skill
git commit -m "docs(code-graph-skill): SKILL.md, schema, cypher cookbook, analyzer/tool docs"
```

### Task 6.3: Graph Test Bootstrapper Skill markdown

**Files:**
- Create: `skills/graph-test-bootstrapper-skill/SKILL.md`

- [ ] **Step 1: Write `SKILL.md`** with frontmatter and the four-step procedure from spec §5: (1) read `.runtime/snapshot.json` + query the graph to discover real cross-layer chains; (2) generate repo-specific assertions using the repo's own test runner; (3) run them and confirm pass; (4) record success in `.runtime/memory/skills/graph-test.json` so downstream agents trust the graph. Include an explicit example: "discover one Component→Service chain via `getFrontendToBackendChain`, write a test asserting it, run it."

- [ ] **Step 2: Verify presence**

Run: `node -e "require('fs').existsSync('skills/graph-test-bootstrapper-skill/SKILL.md')||process.exit(1);console.log('ok')"`
Expected: prints `ok`.

- [ ] **Step 3: Commit**

```bash
git add skills/graph-test-bootstrapper-skill
git commit -m "docs(test-bootstrapper-skill): SKILL.md self-test bootstrap procedure"
```

### Task 6.4: Root README (one-line install) + final verification

**Files:**
- Create: `README.md`

- [ ] **Step 1: Write `README.md`** covering: what it is (deterministic full-stack code intelligence, NOT RAG); the three skills; quick start (`npm install && npm run build`, `docker compose up -d`, `node packages/cli/dist/runtime-cli.js bootstrap .`, `node packages/cli/dist/code-graph-cli.js init . && index .`); and the single-instruction install line *"Set up the Runtime Orchestrator Skill by following SKILL.md"*.

- [ ] **Step 2: Full clean build + test**

Run: `npm run build && npm test`
Expected: build succeeds; all non-live tests pass; live integration test skipped (no DB).

- [ ] **Step 3: Commit + push**

```bash
git add README.md
git commit -m "docs: root README with one-line install and quick start"
git push
```

---

## Self-Review

**1. Spec coverage**

| Spec section | Task(s) |
| --- | --- |
| §1 repo structure | Phase 0, all package setups |
| §2 runtime artifacts + 13 concerns | 2.1–2.7 (snapshot, architecture, cache, memory, routing, bootstrap), 6.1 (the strategy docs) |
| §2.3 reusability contract | 2.5 memory + 2.7 manifest contractVersion; consumed in 5.2 (`registerSkill`) |
| §2.4 runtime CLI | 5.1 |
| §3.1 pipeline | 4.5 indexer |
| §3.2 scanner + layers | 2.2, 3.1 |
| §3.3 extractors (TSX/C#/HTML/CSS) | 3.2, 3.3, 3.4 |
| §3.4 cross-layer resolver | 4.1, 4.2 |
| §3.5 Neo4j graph layer (upsert/batch/clear/incremental, runQuery/createNode/createRelationship) | 4.4 |
| §3.6 code-graph CLI (init/index/watch/query) | 5.2 |
| §3.7 six Claude tools, JSON-only | 4.6 |
| §3.8 graph-truth SKILL.md | 6.2 |
| §4 schema (labels, edges, uid, constraints, incremental) | 4.3, 4.4 |
| §5 test bootstrapper skill | 6.3 |
| §6 verification fixtures + integration | 5.3, plus per-extractor unit tests in Phase 3 |
| §7 example workflows | 6.2 cypher-cookbook |
| §8 out of scope | respected (no embeddings, Neo4j-only, no Roslyn) |

No gaps found.

**2. Placeholder scan** — every code step shows complete code; commands have expected output. The one intentional temporary stub (`tools/index.ts` in 4.5) is explicitly replaced in 4.6. No "TBD/handle edge cases/similar to" placeholders.

**3. Type consistency** — verified shared names across tasks:
- `uid(layer, kind, path, name)` — defined 1.2, used identically in 3.2/3.3/3.4/4.1/4.2.
- `RawGraphFragment { file, nodes, edges, unresolved }` — defined 1.1, produced by all extractors, consumed in 4.1/4.2/4.5.
- `UnresolvedRef { type, fromUid, target, props? }` — defined 1.1, used everywhere refs are emitted.
- `GraphStore` methods (`initSchema/upsertNode/upsertEdge/batchInsert/clearGraph/incrementalUpdate/runQuery/close`) — defined 1.3, implemented 4.4, faked in 4.5/4.6 tests.
- `labelsFor(kind, layer)` — defined 4.3, used by GraphBuilder 4.4.
- Tool names match the CLI switch in 5.2 and exports in 4.6 (`analyzeRepository/getDependencies/getCallers/getImpactAnalysis/getFrontendToBackendChain/getApiFlow`).

All consistent. Plan ready.
