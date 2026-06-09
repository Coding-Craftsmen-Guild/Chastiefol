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
