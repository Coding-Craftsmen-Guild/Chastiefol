import { createHash } from "node:crypto";
import type { Layer, NodeKind } from "./types.js";

export function uid(layer: Layer, kind: NodeKind, path: string, name: string): string {
  return createHash("sha1")
    .update(`${layer}:${kind}:${path}:${name}`)
    .digest("hex");
}
