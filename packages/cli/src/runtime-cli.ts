#!/usr/bin/env node
import { Command } from "commander";
import { resolve } from "node:path";
import { bootstrap, buildSnapshot, summarizeArchitecture, planCacheBoundaries } from "@chastiefol/runtime";

const program = new Command();
program.name("runtime").description("Runtime Orchestrator: generate the .runtime/ OS layer").version("0.1.0");

program.command("bootstrap").argument("[path]", "repo root", ".").action((path) => {
  const result = bootstrap(resolve(path), new Date().toISOString());
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
});
program.command("init").argument("[path]", "repo root", ".").action((path) => {
  const result = bootstrap(resolve(path), new Date().toISOString());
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
