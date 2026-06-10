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

    // Map imported local name -> module specifier (for CALLS/RENDERS precision)
    const importedFrom = new Map<string, string>();
    sf.forEachChild((node) => {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        const mod = node.moduleSpecifier.text;
        const clause = node.importClause;
        if (clause?.name) importedFrom.set(clause.name.text, mod); // default import
        const named = clause?.namedBindings;
        if (named && ts.isNamedImports(named)) {
          for (const el of named.elements) importedFrom.set(el.name.text, mod);
        }
      }
    });

    const addHook = (name: string): string => {
      const u = uid(file.layer, "Hook", file.relPath, name);
      nodes.push({ uid: u, kind: "Hook", layer: file.layer, name, path: file.relPath });
      return u;
    };
    const addComponent = (name: string, isDefault: boolean, body: ts.Node): string | undefined => {
      if (!returnsJsx(body)) return undefined;
      const u = uid(file.layer, "Component", file.relPath, name);
      nodes.push({ uid: u, kind: "Component", layer: file.layer, name, path: file.relPath, props: { isDefault } });
      return u;
    };
    const addFunction = (name: string): string => {
      const u = uid(file.layer, "Function", file.relPath, name);
      nodes.push({ uid: u, kind: "Function", layer: file.layer, name, path: file.relPath });
      return u;
    };

    // Decide the node kind for a named function/arrow and create it; returns its uid.
    const declare = (name: string, isDefault: boolean, body: ts.Node): string => {
      if (HOOK_RE.test(name)) return addHook(name);
      return addComponent(name, isDefault, body) ?? addFunction(name);
    };

    const isExported = (node: ts.Node): boolean =>
      !!(ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));

    const recordStyles = (jsx: ts.JsxAttributes, ownerUid: string) => {
      for (const attr of jsx.properties) {
        if (ts.isJsxAttribute(attr) && attr.name.getText(sf) === "className" &&
            attr.initializer && ts.isStringLiteral(attr.initializer)) {
          for (const cls of attr.initializer.text.split(/\s+/).filter(Boolean)) {
            unresolved.push({ type: "STYLES_WITH", fromUid: ownerUid, target: cls });
          }
        }
      }
    };

    const visit = (node: ts.Node, ownerUid: string) => {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        unresolved.push({ type: "IMPORTS", fromUid: fileUid, target: node.moduleSpecifier.text });
      }
      if (ts.isFunctionDeclaration(node) && node.name) {
        const name = node.name.text;
        const isDefault = !!node.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);
        const newOwner = declare(name, isDefault, node);
        if (isExported(node) || isDefault) unresolved.push({ type: "EXPORTS", fromUid: fileUid, target: name });
        ts.forEachChild(node, (child) => visit(child, newOwner));
        return;
      }
      if (ts.isVariableStatement(node)) {
        const exported = isExported(node);
        for (const decl of node.declarationList.declarations) {
          if (ts.isIdentifier(decl.name) && decl.initializer &&
              (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer))) {
            const name = decl.name.text;
            const newOwner = declare(name, false, decl.initializer);
            if (exported) unresolved.push({ type: "EXPORTS", fromUid: fileUid, target: name });
            ts.forEachChild(decl.initializer, (child) => visit(child, newOwner));
            return;
          }
        }
      }
      // default export of an identifier: `export default Foo;`
      if (ts.isExportAssignment(node) && !node.isExportEquals && ts.isIdentifier(node.expression)) {
        unresolved.push({ type: "EXPORTS", fromUid: fileUid, target: node.expression.text });
      }
      // JSX usage -> RENDERS (component tags start uppercase) + className -> STYLES_WITH
      if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
        const tag = node.tagName.getText(sf);
        if (/^[A-Z]/.test(tag)) unresolved.push({ type: "RENDERS", fromUid: ownerUid, target: tag });
        recordStyles(node.attributes, ownerUid);
      }
      if (ts.isCallExpression(node)) {
        const expr = node.expression;
        if (ts.isIdentifier(expr)) {
          const name = expr.text;
          if (HOOK_RE.test(name)) {
            unresolved.push({ type: "USES_HOOK", fromUid: ownerUid, target: name });
          } else if (name !== "fetch") {
            const mod = importedFrom.get(name);
            unresolved.push({ type: "CALLS", fromUid: ownerUid, target: name,
              props: mod ? { imported: true, fromModule: mod } : { imported: false } });
          }
        }
        const isFetch = ts.isIdentifier(expr) && expr.text === "fetch";
        const isAxios = ts.isPropertyAccessExpression(expr) && ts.isIdentifier(expr.expression) && expr.expression.text === "axios";
        if (isFetch || isAxios) {
          const arg = node.arguments[0];
          if (arg && ts.isStringLiteral(arg)) {
            unresolved.push({ type: "REQUESTS_API", fromUid: ownerUid, target: arg.text,
              props: isAxios && ts.isPropertyAccessExpression(expr) ? { method: expr.name.text } : {} });
          }
        }
      }
      ts.forEachChild(node, (child) => visit(child, ownerUid));
    };
    visit(sf, fileUid);

    return { file: file.relPath, nodes, edges: [], unresolved };
  }
}
