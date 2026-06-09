import type { ScannedFile, RawGraphFragment } from "./types.js";

export interface ExtractorProvider {
  readonly name: string;
  readonly languages: string[];
  supports(file: ScannedFile): boolean;
  extract(file: ScannedFile, contents: string): RawGraphFragment;
}
