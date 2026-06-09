import ts from "typescript";
import type { ExtractorProvider, ScannedFile, RawGraphFragment, GraphNode, UnresolvedRef } from "@chastiefol/core";
import { uid } from "@chastiefol/core";

const HOOK_RE = /^use[A-Z]/;

function returnsJsx(node: ts.Node): boolean {
  let found = false;
  const visit = (n: ts.Node) => {
    if (found) return;
    if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n)) { found = true; return; }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
}

export class TsxProvider implements ExtractorProvider {
  readonly name = "tsx";
  readonly languages = ["typescript", "javascript"];

  supports(file: ScannedFile): boolean {
    return [".ts", ".tsx", ".js", ".jsx"].includes(file.ext);
  }

  extract(file: ScannedFile, contents: string): RawGraphFragment {
    const sf = ts.createSourceFile(file.relPath, contents, ts.ScriptTarget.Latest, true,
      file.ext.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

    const nodes: GraphNode[] = [];
    const unresolved: UnresolvedRef[] = [];

    const fileUid = uid(file.layer, "File", file.relPath, file.relPath);
    nodes.push({ uid: fileUid, kind: "File", layer: file.layer, name: file.relPath, path: file.relPath });

    const addComponent = (name: string, isDefault: boolean, body: ts.Node) => {
      if (!returnsJsx(body)) return false;
      const u = uid(file.layer, "Component", file.relPath, name);
      nodes.push({ uid: u, kind: "Component", layer: file.layer, name, path: file.relPath, props: { isDefault } });
      return true;
    };
    const addFunction = (name: string) => {
      const u = uid(file.layer, "Function", file.relPath, name);
      nodes.push({ uid: u, kind: "Function", layer: file.layer, name, path: file.relPath });
    };

    const visit = (node: ts.Node) => {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        unresolved.push({ type: "IMPORTS", fromUid: fileUid, target: node.moduleSpecifier.text });
      }
      if (ts.isFunctionDeclaration(node) && node.name) {
        const name = node.name.text;
        const isDefault = !!node.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);
        if (!addComponent(name, isDefault, node)) addFunction(name);
      }
      if (ts.isVariableStatement(node)) {
        for (const decl of node.declarationList.declarations) {
          if (ts.isIdentifier(decl.name) && decl.initializer &&
              (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer))) {
            if (!addComponent(decl.name.text, false, decl.initializer)) addFunction(decl.name.text);
          }
        }
      }
      if (ts.isCallExpression(node)) {
        const expr = node.expression;
        if (ts.isIdentifier(expr) && HOOK_RE.test(expr.text)) {
          unresolved.push({ type: "USES_HOOK", fromUid: fileUid, target: expr.text });
        }
        const isFetch = ts.isIdentifier(expr) && expr.text === "fetch";
        const isAxios = ts.isPropertyAccessExpression(expr) && ts.isIdentifier(expr.expression) && expr.expression.text === "axios";
        if (isFetch || isAxios) {
          const arg = node.arguments[0];
          if (arg && ts.isStringLiteral(arg)) {
            unresolved.push({ type: "REQUESTS_API", fromUid: fileUid, target: arg.text,
              props: isAxios && ts.isPropertyAccessExpression(expr) ? { method: expr.name.text } : {} });
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);

    return { file: file.relPath, nodes, edges: [], unresolved };
  }
}
