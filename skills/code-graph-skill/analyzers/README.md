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
| `export` statement | `Module` (for the file) | `EXPORTS` from the file/module to each exported symbol node |
| `import` statement | `ExternalDependency` (bare specifiers) | `IMPORTS` from the containing file to the target `File` (relative) or `ExternalDependency` (bare specifier) |
| JSX element render (`<OtherComponent />`) | — | `RENDERS` from the enclosing component to the target `Component`; ambiguous names are dropped; intrinsic lowercase tags are ignored |
| `useHook()` call inside a component | `Hook` (library hook, if not in repo) | `USES_HOOK` from the component to the in-repo or library `Hook`; also emits `CALLS` for in-repo hooks |
| Direct function call to an imported or same-file function | — | `CALLS` from the calling symbol to the callee; ambiguous cross-file matches with no import are dropped |
| `className="..."` on a JSX element | — | `STYLES_WITH` from the component to the `StyleFile` defining that class |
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
| `_field.Method()` call on an injected DI field | — | `CALLS` from the enclosing class to the implementor class mapped via the interface→implementor DI map; class-to-class granularity (not method-level) |
| `: BaseClass` inheritance | — | `EXTENDS` from the class to its base |
| `: IInterface` implementation | — | `IMPLEMENTS` (internal only — consumed to satisfy `DEPENDS_ON` resolution; the edge is not written to the graph unless the interface has its own node) |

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
| `<script src="...">` | — | `IMPORTS` from the `Template` to the script `File` node |
| `<link href="...">` (stylesheet) | — | `STYLES_WITH` from the `Template` to the `StyleFile` node |
| `class="..."` attribute | — | `STYLES_WITH` from the `Template` to the `StyleFile` defining that CSS class |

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

The full edge vocabulary is now produced as resolved graph edges:

**All 11 relationship types are emitted:**
- `CONTAINS` — project/folder/file containment tree, produced by the indexer bootstrap.
- `IMPORTS` — tsx.ts emits for relative imports (→ `File`) and bare specifiers (→ `ExternalDependency`); html.ts emits for `<script src>` (→ `File`).
- `EXPORTS` — tsx.ts emits for every exported symbol; also creates a `Module` node for the exporting file.
- `CALLS` — tsx.ts emits for same-file and import-resolved function calls; csharp.ts emits for `_field.Method()` DI dispatch (class-to-class, not method-level). In-repo hook calls also emit `CALLS` in addition to `USES_HOOK`. Ambiguous cross-file matches (no import) are dropped.
- `RENDERS` — tsx.ts emits for JSX `<Component/>` usage resolved to exactly one `Component` node; ambiguous names and intrinsic lowercase tags are dropped.
- `USES_HOOK` — tsx.ts emits for `useX()` calls; resolves to an in-repo `Hook` node or a shared library `Hook` node (`props.library: true`) for third-party hooks.
- `STYLES_WITH` — tsx.ts emits for `className="..."` in JSX; html.ts emits for `class="..."` and `<link href>` in HTML.
- `REQUESTS_API` — tsx.ts emits for `fetch`/`axios` calls matched to C# endpoint routes.
- `HANDLED_BY` — csharp.ts emits for `Endpoint` → `Controller`.
- `DEPENDS_ON` — csharp.ts emits for constructor-injected parameters.
- `EXTENDS` — csharp.ts emits for class inheritance.

**IMPLEMENTS** is internal only: consumed by the resolver to satisfy `DEPENDS_ON` lookups; the edge is not written to the graph unless the interface itself has a node.

The `watch` command performs a debounced (300 ms) **full graph refresh**, not true per-file incremental updates, because `REQUESTS_API` cross-layer resolution requires the complete fragment set from all files.

## Documented limitations

The following limitations apply to the current extractors and are known, not bugs:

1. **No comment or string awareness in C#/HTML/CSS.** The regex-based extractors do not distinguish code inside comments or string literals from live code. A route string inside a comment could be matched as a real endpoint.

2. **No route specificity tie-breaking.** When multiple C# endpoint routes match the same normalized URL, the extractor picks one without a defined priority order. Ambiguous routes may produce incorrect or non-deterministic `REQUESTS_API` edges.

3. **Component-level hook attribution.** `USES_HOOK` edges are attributed to the enclosing component, not to the specific call site. If a component calls the same hook twice, only one `USES_HOOK` edge is created.

4. **No dynamic dispatch detection.** Calls via string keys, reflection, or runtime-constructed URLs are not detected. Dead-code analysis and call graphs are limited to statically traceable references.

5. **C# extractor is structural, not semantic.** Class hierarchies are detected by naming and annotation patterns, not by full type resolution. Unusual patterns (e.g., a controller that does not end in `Controller` and lacks `[ApiController]`) will not be extracted.
