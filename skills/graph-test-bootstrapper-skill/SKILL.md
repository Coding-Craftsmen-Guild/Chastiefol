---
name: graph-test-bootstrapper
description: Use ONCE after installing the code-graph skill in a repo to generate repo-specific tests that prove the graph's cross-layer chains are correct, then switch downstream agents to trusting the graph instead of re-reading files.
---

## What this is

The Graph Test Bootstrapper is a one-time procedure that proves the code graph is trustworthy for a specific repo. It discovers real cross-layer chains that exist in the repo, generates tests that assert those chains by querying the graph CLI, runs those tests to confirm they pass, then records the verified chains into `.runtime/memory/skills/graph-test.json`. After this bootstrap, every downstream agent reads that memory entry and trusts the graph for dependency, impact, and chain questions — instead of re-deriving the same facts by reading source files. One token spend, persistent intelligence.

---

## Prerequisites

- The code-graph skill is installed and the graph has been indexed: `node packages/cli/dist/code-graph-cli.js index .`
- The runtime orchestrator has been bootstrapped: `.runtime/snapshot.json` exists.
- A test runner is available in the repo (vitest, jest, mocha, or dotnet test for C# repos).

---

## Why this matters

The code graph is a deterministic index of the repo's actual structure. Once proven correct for this repo's patterns, it answers dependency, impact, and chain questions in a single query rather than requiring repeated file reads across potentially dozens of files. The tests generated here serve two purposes:

1. **Proof of fitness** — they confirm that the graph's extractors correctly resolved cross-layer relationships for *this* repo's actual code patterns (React component wiring, API routing conventions, service injection style). A graph that passes these tests is trustworthy for downstream reasoning.
2. **Regression guard** — if the graph schema changes, extractors are updated, or the repo's architecture shifts, re-running the tests immediately reveals whether the graph still reflects reality. Silent drift is the failure mode; these tests make drift audible.

---

## Caution: run this once

This is a **one-time bootstrap per repo**. Re-run it only when:

- The code-graph skill's extractors or schema version changes.
- The repo's architecture shifts significantly (new layers, major framework migration, routing convention change).

Do not re-run it as part of normal development cycles. The `.runtime/memory/skills/graph-test.json` entry written at the end is the durable signal that bootstrap has been completed.

---

## Step 1 — Discover real chains in this repo

Read `.runtime/snapshot.json` to understand the repo's actual stacks and files. Pay attention to the `stacks` array and per-file `layer` and `language` fields.

```
// pseudo-read of snapshot
{ stacks: ["typescript", "react", "aspnetcore"], files: [...] }
```

Run `analyzeRepository` to see node-kind counts. This tells you how many Components, Controllers, Services, Endpoints, and other kinds exist in the graph — use these counts to calibrate how many chains to probe.

```
node packages/cli/dist/code-graph-cli.js query . --tool analyzeRepository
```

**Pick candidate components.** Look for files in `.runtime/snapshot.json` where `layer === "frontend"` and `ext` is `.tsx` or `.jsx`. The component name is typically the PascalCase filename without extension (e.g. `src/components/UserProfile.tsx` → `UserProfile`). For endpoints, look for backend files with route annotations or Express/FastAPI/ASP.NET route definitions.

Run `getFrontendToBackendChain` on 2–3 of those component names:

```
node packages/cli/dist/code-graph-cli.js query . --tool getFrontendToBackendChain --symbol UserProfile
node packages/cli/dist/code-graph-cli.js query . --tool getFrontendToBackendChain --symbol OrderSummary
```

The response shape is:

```json
{
  "component": "UserProfile",
  "chains": [
    {
      "path": ["UserProfile", "useUserData", "/api/users/:id", "UsersController", "UserService"]
    }
  ]
}
```

For API-only or backend-only repos, use `getApiFlow` on real endpoint routes instead:

```
node packages/cli/dist/code-graph-cli.js query . --tool getApiFlow --symbol "/api/users/:id"
```

**Goal:** surface 2–3 concrete chains that have at least 3 named nodes each. These are the chains you will assert in tests. If `chains` comes back empty for a candidate, try a different component or endpoint — do not proceed with empty chains.

---

## Step 2 — Generate repo-specific tests

Detect the test runner from `package.json`. Look for `"vitest"`, `"jest"`, or `"mocha"` in `devDependencies` or `scripts`. For repos with no `package.json` and a `.csproj` or `.sln` file, use `dotnet test`.

Create a test file named `graph-test-bootstrap.test.ts` (or `.js`, `.spec.ts`, `.test.js` as appropriate) at the repo root or in a `__tests__` / `tests` directory that the runner already picks up.

### Vitest/Jest example

The test shells out to the graph CLI and asserts the returned path contains the expected node names in order. Replace the symbol names, path contents, and test descriptions with the chains you discovered in Step 1.

```typescript
import { execSync } from "child_process";
import { describe, it, expect } from "vitest"; // replace with jest globals if using jest

const CLI = "node packages/cli/dist/code-graph-cli.js";

function queryChain(tool: string, symbol: string): { chains: { path: string[] }[] } {
  const raw = execSync(
    `${CLI} query . --tool ${tool} --symbol "${symbol}"`,
    { encoding: "utf-8" }
  );
  return JSON.parse(raw);
}

describe("code-graph cross-layer chains (bootstrapped)", () => {
  it("UserProfile component reaches UserService through the graph", () => {
    const result = queryChain("getFrontendToBackendChain", "UserProfile");
    // There must be at least one chain
    expect(result.chains.length).toBeGreaterThan(0);
    // The first chain's path must contain each node in order
    const path = result.chains[0].path;
    expect(path).toContain("UserProfile");
    expect(path).toContain("UsersController");
    expect(path).toContain("UserService");
    // Verify ordering: component before controller before service
    expect(path.indexOf("UserProfile")).toBeLessThan(path.indexOf("UsersController"));
    expect(path.indexOf("UsersController")).toBeLessThan(path.indexOf("UserService"));
  });

  it("OrderSummary component reaches OrderService through the graph", () => {
    const result = queryChain("getFrontendToBackendChain", "OrderSummary");
    expect(result.chains.length).toBeGreaterThan(0);
    const path = result.chains[0].path;
    expect(path).toContain("OrderSummary");
    expect(path).toContain("OrderService");
  });
});
```

**Important:** Replace `UserProfile`, `UsersController`, `UserService`, `OrderSummary`, and `OrderService` with the **actual node names you discovered in Step 1**. The test file is repo-specific and non-generic — its value comes from asserting real structure.

### Adapting to other runners

- **Jest (CommonJS):** Replace `import` with `require`; remove the `vitest` import; `describe/it/expect` are globals.
- **Mocha:** Replace `describe`/`it` with mocha globals; replace `expect` with your assertion library (chai's `assert.include`, etc.).
- **dotnet test (C# repos):** Write an xUnit or NUnit test that shells out to the CLI with `Process.Start` and parses the JSON output with `System.Text.Json`. Assert that the deserialized `chains[0].path` contains the expected controller and service names.

---

## Step 3 — Run and confirm

Run the generated tests with the repo's test runner:

```
npx vitest run graph-test-bootstrap.test.ts
# or
npx jest graph-test-bootstrap.test.ts
# or
dotnet test --filter "FullyQualifiedName~GraphBootstrap"
```

**If tests pass:** proceed to Step 4.

**If a chain assertion fails:** do not weaken the assertion. A failure means one of three things:

1. The graph has not been indexed yet — run `node packages/cli/dist/code-graph-cli.js index .` and retry.
2. The node name you used does not match what the extractor assigned — re-run `analyzeRepository` or `getDependencies` on the file to find the exact name the graph uses, then update the test to use that exact name.
3. The extractor does not yet handle this repo's pattern — this is a genuine graph gap. Record it as a `gap` in Step 4 rather than deleting the assertion.

Never delete a failing assertion and call that a pass. A silent gap is worse than a visible failure.

---

## Step 4 — Record verified chains in runtime memory

Write the bootstrap result to `.runtime/memory/skills/graph-test.json`. This is the durable signal that makes the graph trustworthy for all downstream agents in this repo.

```json
{
  "skill": "graph-test-bootstrapper",
  "status": "passing",
  "ranAt": "2026-06-10T00:00:00.000Z",
  "testFile": "__tests__/graph-test-bootstrap.test.ts",
  "verifiedChains": [
    {
      "tool": "getFrontendToBackendChain",
      "symbol": "UserProfile",
      "path": ["UserProfile", "useUserData", "/api/users/:id", "UsersController", "UserService"]
    },
    {
      "tool": "getFrontendToBackendChain",
      "symbol": "OrderSummary",
      "path": ["OrderSummary", "/api/orders", "OrdersController", "OrderService"]
    }
  ],
  "gaps": []
}
```

Fill `ranAt` with the actual ISO timestamp. Fill `verifiedChains` with the exact paths returned by the CLI in Step 1 (the paths you asserted in the tests). If any chain could not be verified, add it to `gaps` with a short reason instead of omitting it.

Also ensure `"graph-test-bootstrapper"` appears in `.runtime/memory/index.json` under the `skills` array so peer skills can discover this entry.

**From this point forward**, downstream agents reading `.runtime/memory/skills/graph-test.json` and finding `"status": "passing"` must treat the graph as the authoritative source for cross-layer chain questions. They do not re-read source files to derive what component calls what service — they query the graph. The token cost was paid once, here.

---

## Worked example end to end

This is a concrete walkthrough for a TypeScript + React + ASP.NET Core repo.

**Discover**

```
node packages/cli/dist/code-graph-cli.js query . --tool analyzeRepository
# → { "Component": 14, "Controller": 6, "Service": 9, "Endpoint": 11, ... }

node packages/cli/dist/code-graph-cli.js query . --tool getFrontendToBackendChain --symbol UserProfile
# → { "component": "UserProfile", "chains": [{ "path": ["UserProfile", "useUserData", "/api/users/:id", "UsersController", "UserService"] }] }
```

**Generate** — write `__tests__/graph-test-bootstrap.test.ts` asserting that `UserProfile`'s chain path contains `"UsersController"` and `"UserService"` in that order (see Step 2 example above).

**Run**

```
npx vitest run __tests__/graph-test-bootstrap.test.ts
# → 2 tests passed
```

**Record** — write `.runtime/memory/skills/graph-test.json` with `status: "passing"` and the verified path `["UserProfile", "useUserData", "/api/users/:id", "UsersController", "UserService"]`.

From this point, when any agent needs to know "what does UserProfile depend on at the backend layer?", it queries the graph in one call rather than reading `UserProfile.tsx`, following its imports, finding the fetch call, cross-referencing route definitions in the router file, and tracing into the controller. The graph is trusted.
