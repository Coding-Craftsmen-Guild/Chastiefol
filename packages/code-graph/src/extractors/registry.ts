import type { ExtractorProvider, ScannedFile } from "@chastiefol/core";
import { TsxProvider } from "./tsx.js";
import { CSharpProvider } from "./csharp.js";
import { HtmlProvider } from "./html.js";
import { CssProvider } from "./css.js";

export const PROVIDERS: ExtractorProvider[] = [
  new TsxProvider(),
  new CSharpProvider(),
  new HtmlProvider(),
  new CssProvider(),
];

export function pickProvider(file: ScannedFile): ExtractorProvider | undefined {
  return PROVIDERS.find((p) => p.supports(file));
}
