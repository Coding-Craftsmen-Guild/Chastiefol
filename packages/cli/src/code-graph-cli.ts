#!/usr/bin/env node
import { Command } from "commander";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import chokidar from "chokidar";
import { bootstrap, MemoryStore } from "@chastiefol/runtime";
import {
  loadConfig, Neo4jClient, buildGraph, extractAll, assemble,
  getDependencies, getCallers, getImpactAnalysis,
  getFrontendToBackendChain, getApiFlow, analyzeRepository,
} from "@chastiefol/code-graph";

const program = new Command();
program.name("code-graph").description("Deterministic full-stack code intelligence graph").version("0.1.0");

function client(root: string) { return new Neo4jClient(loadConfig(root)); }

/** Emit a JSON error to stderr and exit non-zero. Never throws. */
function fail(e: unknown): never {
  process.stderr.write(JSON.stringify({ error: String(e instanceof Error ? e.message : e) }) + "\n");
  process.exit(1);
}

program.command("init").argument("[path]", "repo root", ".").action(async (path) => {
  const root = resolve(path);
  if (!existsSync(`${root}/.runtime/manifest.json`)) bootstrap(root, new Date().toISOString());
  const store = client(root);
  try {
    await store.initSchema();
    process.stdout.write(JSON.stringify({ initialized: true }, null, 2) + "\n");
  } catch (e) { fail(e); }
  finally { await store.close(); }
});

program.command("index").argument("[path]", "repo root", ".").action(async (path) => {
  const root = resolve(path);
  if (!existsSync(`${root}/.runtime/manifest.json`)) bootstrap(root, new Date().toISOString());
  const store = client(root);
  try {
    const result = await buildGraph(root, store);
    new MemoryStore(root).registerSkill("code-graph", {
      graphUri: loadConfig(root).uri, ...result,
    });
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  } catch (e) { fail(e); }
  finally { await store.close(); }
});

program.command("watch").argument("[path]", "repo root", ".").action(async (path) => {
  const root = resolve(path);
  const store = client(root);
  if (!existsSync(`${root}/.runtime/manifest.json`)) bootstrap(root, new Date().toISOString());
  await store.initSchema();

  // NOTE: This watch implementation uses a debounced (300 ms) FULL graph refresh rather
  // than true per-file incremental updates. The reason: REQUESTS_API edges are cross-layer
  // (a TSX component matched to a C# endpoint), so they cannot be correctly rebuilt from a
  // single changed file in isolation. The debounce window coalesces rapid saves into one
  // rebuild cycle, which keeps cross-layer edges accurate. True per-file incremental update
  // is a documented limitation — it would require re-running cross-layer resolution over
  // the full fragment set for every changed file anyway.
  let timer: NodeJS.Timeout | undefined;
  const rebuild = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        const fragments = extractAll(root);
        const { nodes, edges } = assemble(root, fragments);
        // Full coalesced refresh: clear + reinsert keeps cross-layer edges correct.
        await store.clearGraph();
        await store.batchInsert(nodes, edges);
        process.stdout.write(JSON.stringify({ updated: true, nodes: nodes.length, edges: edges.length }) + "\n");
      } catch (e) {
        process.stderr.write(JSON.stringify({ error: String(e) }) + "\n");
      }
    }, 300);
  };

  const watcher = chokidar.watch(root, { ignored: /(node_modules|\.git|\.runtime|dist|bin|obj)/, ignoreInitial: true });
  watcher.on("add", rebuild).on("change", rebuild).on("unlink", rebuild);
  process.stdout.write(JSON.stringify({ watching: root }) + "\n");

  const shutdown = async () => { await watcher.close(); await store.close(); process.exit(0); };
  process.on("SIGINT", shutdown);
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
  } catch (e) { fail(e); }
  finally { await store.close(); }
});

program.parse();
