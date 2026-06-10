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
