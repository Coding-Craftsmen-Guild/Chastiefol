import { join } from "node:path";

export function runtimeDir(root: string): string {
  return join(root, ".runtime");
}

export function artifact(root: string, ...parts: string[]): string {
  return join(runtimeDir(root), ...parts);
}
