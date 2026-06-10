# Analyzers

The indexer ships four language extractors. Each extractor reads a file type, identifies structural elements, and emits nodes and edges that are MERGEd into Neo4j.

---

## TSX extractor (TypeScript / React)

**File types:** `.ts`, `.tsx`

**Implemented with:** TypeScript compiler API (full AST parse — not regex).

### What it detects

| Construct | Node emitted | Edges emitted |
|---|---|---|
| React function component (capitalized function returning JSX) | `Component` | — |
| React hook (`use`-prefixed function) | `Hook` | — |
| `import` statement | — | `IMPORTS` from the containing file to the target module or `ExternalDependency` |
| JSX element render (`<OtherComponent />`) | — | `RENDERS` from the enclosing component to the target `Component` |
| `useHook()` call inside a component | — | `USES_HOOK` from the component to the `Hook` |
| `fetch(url)` or `axios.get/post/...(url)` with a string literal URL | — | `REQUESTS_API` from the component to the matched `Endpoint` |

### API request matching

URL literals found in `fetch` or `axios` calls are matched against C# endpoint route templates. Both sides are normalized: numeric path segments become wildcards and `{param}` tokens become wildcards before comparison. A match creates a `REQUESTS_API` edge.

Hook attribution is component-scoped: a hook call inside a component body is attributed to that component even if the hook is defined in a separate file.

---

## C# extractor

**File types:** `.cs`

**Implemented with:** Structural regex patterns (not a full C# AST parser).

### What it detects

| Construct | Node emitted | Edges emitted |
|---|---|---|
| Class annotated with `[ApiController]`, suffixed with `Controller`, or inheriting a `Controller` base | `Controller` | — |
| `[Route("prefix")]` on a controller class | sets route prefix on the `Controller` node | — |
| `[HttpGet]`, `[HttpPost]`, `[HttpPut]`, `[HttpDelete]`, `[HttpPatch]` on a method | `Endpoint` (with `method` and `route` properties) | `HANDLED_BY` from `Endpoint` to `Controller` |
| Class suffixed with `Service` | `Service` | — |
| Constructor parameter typed as an interface or class | — | `DEPENDS_ON` from the enclosing `Controller` or `Service` to the injected `Service` |
| `: BaseClass` inheritance | — | `EXTENDS` from the class to its base |
| `: IInterface` implementation | — | `IMPLEMENTS` from the class to the interface |

### Route construction

The full route of an endpoint is the controller-level `[Route]` prefix concatenated with the method-level `[HttpVerb("suffix")]` template. The result is stored as the `route` property on the `Endpoint` node and used for frontend-to-backend matching.

---

## HTML extractor

**File types:** `.html`

**Implemented with:** Structural regex patterns.

### What it detects

| Construct | Node emitted | Edges emitted |
|---|---|---|
| HTML file | `Template` | — |
| `<script src="...">` | — | `IMPORTS` from the `Template` to the script file path |
| `<link href="...">` (stylesheet) | — | `STYLES_WITH` from the `Template` to the CSS/SCSS file path |

---

## CSS / SCSS extractor

**File types:** `.css`, `.scss`

**Implemented with:** Structural regex patterns.

### What it detects

| Construct | Node emitted | Edges emitted |
|---|---|---|
| CSS or SCSS file | `StyleFile` | — |
| Class selectors (`.className { ... }`) | recorded as `name` on the `StyleFile` node | — |

---

## Emitted edge coverage

The tables above show what each extractor emits. Not all declared relationship types produce resolved graph edges. A summary of what is and is not currently produced:

**Produced as resolved edges:** `REQUESTS_API`, `HANDLED_BY`, `DEPENDS_ON`, `EXTENDS`.

**Declared but not currently produced:**
- `CALLS`, `RENDERS`, `EXPORTS`, `CONTAINS` — not emitted by any extractor.
- `USES_HOOK` — emitted as unresolved refs by the TSX extractor, but no `Hook` nodes are created, so all refs drop.
- `IMPORTS` — emitted as unresolved refs (module specifier strings by tsx.ts; script `src` values by html.ts), but module specifier strings do not match any node name, so these refs drop.
- `STYLES_WITH` — emitted as unresolved refs by html.ts (`<link href>`). Resolves only if the href exactly matches the stored `relPath` of a `StyleFile` node, which is rare in practice.
- `IMPLEMENTS` — emitted as unresolved refs by csharp.ts and consumed internally to satisfy `DEPENDS_ON` lookups, but the `IMPLEMENTS` edge itself is not written to the graph.

The `watch` command performs a debounced (300 ms) **full graph refresh**, not true per-file incremental updates, because `REQUESTS_API` cross-layer resolution requires the complete fragment set from all files.

## Documented limitations

The following limitations apply to the current extractors and are known, not bugs:

1. **No comment or string awareness in C#/HTML/CSS.** The regex-based extractors do not distinguish code inside comments or string literals from live code. A route string inside a comment could be matched as a real endpoint.

2. **No route specificity tie-breaking.** When multiple C# endpoint routes match the same normalized URL, the extractor picks one without a defined priority order. Ambiguous routes may produce incorrect or non-deterministic `REQUESTS_API` edges.

3. **Component-level hook attribution.** `USES_HOOK` edges are attributed to the enclosing component, not to the specific call site. If a component calls the same hook twice, only one `USES_HOOK` edge is created.

4. **No dynamic dispatch detection.** Calls via string keys, reflection, or runtime-constructed URLs are not detected. Dead-code analysis and call graphs are limited to statically traceable references.

5. **C# extractor is structural, not semantic.** Class hierarchies are detected by naming and annotation patterns, not by full type resolution. Unusual patterns (e.g., a controller that does not end in `Controller` and lacks `[ApiController]`) will not be extracted.
