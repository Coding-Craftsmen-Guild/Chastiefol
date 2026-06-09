import { createHash } from "node:crypto";

export function uid(layer: string, kind: string, path: string, name: string): string {
  return createHash("sha1")
    .update(`${layer}:${kind}:${path}:${name}`)
    .digest("hex");
}
