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
