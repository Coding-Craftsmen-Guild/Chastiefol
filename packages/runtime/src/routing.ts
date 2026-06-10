export interface RoutingRule {
  intent: string;
  pattern: string;
  target: string;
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
