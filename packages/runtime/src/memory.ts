import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { artifact } from "./paths.js";

interface MemoryIndex {
  contractVersion: string;
  skills: string[];
}

export class MemoryStore {
  constructor(private root: string) {}

  private indexPath() { return artifact(this.root, "memory", "index.json"); }
  private skillPath(name: string) { return artifact(this.root, "memory", "skills", `${name}.json`); }

  init(): void {
    mkdirSync(artifact(this.root, "memory", "skills"), { recursive: true });
    if (!existsSync(this.indexPath())) {
      this.writeIndex({ contractVersion: "1", skills: [] });
    }
    const projPath = artifact(this.root, "memory", "project.md");
    if (!existsSync(projPath)) writeFileSync(projPath, "# Project memory\n");
  }

  private readIndex(): MemoryIndex {
    if (!existsSync(this.indexPath())) return { contractVersion: "1", skills: [] };
    return JSON.parse(readFileSync(this.indexPath(), "utf8"));
  }
  private writeIndex(idx: MemoryIndex): void {
    writeFileSync(this.indexPath(), JSON.stringify(idx, null, 2));
  }

  registerSkill(name: string, data: Record<string, unknown>): void {
    mkdirSync(artifact(this.root, "memory", "skills"), { recursive: true });
    writeFileSync(this.skillPath(name), JSON.stringify(data, null, 2));
    const idx = this.readIndex();
    if (!idx.skills.includes(name)) { idx.skills.push(name); this.writeIndex(idx); }
  }

  getSkill(name: string): Record<string, unknown> | null {
    if (!existsSync(this.skillPath(name))) return null;
    return JSON.parse(readFileSync(this.skillPath(name), "utf8"));
  }

  listSkills(): string[] { return this.readIndex().skills; }
}
