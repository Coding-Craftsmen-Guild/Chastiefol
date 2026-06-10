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
