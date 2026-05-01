import {
  type SourceFile,
  type Project,
  type ClassDeclaration,
  type FunctionDeclaration,
  type VariableStatement,
  type JSDoc,
  type MethodDeclaration,
  type PropertyDeclaration,
  type ConstructorDeclaration,
  type ParameterDeclaration,
  Scope,
} from "ts-morph";
import type {
  ExtractedDeclaration,
  ExtractedMember,
  ExtractionOptions,
  FileExtractionResult,
} from "./types.js";

// --- JSDoc helpers ---

function getJsDocs(node: { getJsDocs(): JSDoc[] }): JSDoc[] {
  return node.getJsDocs();
}

function getFullJsDoc(node: { getJsDocs(): JSDoc[] }): string | undefined {
  const docs = getJsDocs(node);
  if (docs.length === 0) return undefined;
  const text = docs[0].getText().trim();
  return text || undefined;
}

function getJsdocSummary(node: { getJsDocs(): JSDoc[] }): string | undefined {
  const docs = getJsDocs(node);
  if (docs.length === 0) return undefined;
  const description = docs[0].getDescription().trim();
  if (!description) return undefined;
  // Take only the first line
  const firstLine = description.split("\n")[0].trim();
  return firstLine || undefined;
}

function hasInternalTag(node: { getJsDocs(): JSDoc[] }): boolean {
  const docs = getJsDocs(node);
  return docs.some((doc) =>
    doc.getTags().some((tag) => tag.getTagName() === "internal")
  );
}

function getAnnotationText(
  node: { getJsDocs(): JSDoc[] },
  annotationTag: string
): string | undefined {
  const docs = getJsDocs(node);
  for (const doc of docs) {
    for (const tag of doc.getTags()) {
      if (tag.getTagName() === annotationTag) {
        const text = tag.getCommentText()?.trim();
        return text || undefined;
      }
    }
  }
  return undefined;
}

function shouldOmit(
  node: { getJsDocs(): JSDoc[] },
  options: ExtractionOptions
): boolean {
  return options.respectInternalTag && hasInternalTag(node);
}

// --- Signature helpers ---

function buildFunctionSignature(decl: FunctionDeclaration): string {
  const name = decl.getName() ?? "anonymous";
  const typeParams = decl.getTypeParameters();
  const typeParamStr =
    typeParams.length > 0
      ? `<${typeParams.map((tp) => tp.getText()).join(", ")}>`
      : "";
  const params = decl
    .getParameters()
    .map((p) => formatParameter(p))
    .join(", ");
  const returnType = decl.getReturnTypeNode()?.getText() ?? decl.getReturnType().getText(decl);
  const asyncKeyword = decl.isAsync() ? "async " : "";
  return `${asyncKeyword}function ${name}${typeParamStr}(${params}): ${returnType};`;
}

function formatParameter(param: ParameterDeclaration): string {
  const name = param.getName();
  const questionToken = param.hasQuestionToken() ? "?" : "";
  const dotDotDot = param.isRestParameter() ? "..." : "";
  const typeNode = param.getTypeNode();
  const typeText = typeNode ? typeNode.getText() : param.getType().getText(param);
  const initializer = param.hasInitializer() ? "?" : "";
  // If it has an initializer but no question token, make it optional in the signature
  if (initializer && !questionToken) {
    return `${dotDotDot}${name}?: ${typeText}`;
  }
  return `${dotDotDot}${name}${questionToken}: ${typeText}`;
}

function buildMethodSignature(method: MethodDeclaration): string {
  const name = method.getName();
  const typeParams = method.getTypeParameters();
  const typeParamStr =
    typeParams.length > 0
      ? `<${typeParams.map((tp) => tp.getText()).join(", ")}>`
      : "";
  const params = method
    .getParameters()
    .map((p) => formatParameter(p))
    .join(", ");
  const returnType = method.getReturnTypeNode()?.getText() ?? method.getReturnType().getText(method);
  const asyncKeyword = method.isAsync() ? "async " : "";
  const staticKeyword = method.isStatic() ? "static " : "";
  return `${staticKeyword}${asyncKeyword}${name}${typeParamStr}(${params}): ${returnType};`;
}

function buildConstructorSignature(ctor: ConstructorDeclaration): string {
  const params = ctor
    .getParameters()
    .map((p) => formatParameter(p))
    .join(", ");
  return `constructor(${params});`;
}

function buildPropertySignature(prop: PropertyDeclaration): string {
  const name = prop.getName();
  const questionToken = prop.hasQuestionToken() ? "?" : "";
  const staticKeyword = prop.isStatic() ? "static " : "";
  const readonlyKeyword = prop.isReadonly() ? "readonly " : "";
  const typeNode = prop.getTypeNode();
  const typeText = typeNode ? typeNode.getText() : prop.getType().getText(prop);
  return `${staticKeyword}${readonlyKeyword}${name}${questionToken}: ${typeText};`;
}

// --- Class extraction ---

function extractClassMembers(
  classDecl: ClassDeclaration,
  options: ExtractionOptions
): ExtractedMember[] {
  const members: ExtractedMember[] = [];

  // Constructor
  const ctors = classDecl.getConstructors();
  for (const ctor of ctors) {
    if (shouldOmit(ctor, options)) continue;
    members.push({
      kind: "constructor",
      name: "constructor",
      signature: buildConstructorSignature(ctor),
      jsdocSummary: getJsdocSummary(ctor),
      fullJsDoc: getFullJsDoc(ctor),
    });
  }

  // Public methods
  for (const method of classDecl.getMethods()) {
    const scope = method.getScope();
    if (scope === Scope.Private || scope === Scope.Protected) continue;
    if (shouldOmit(method, options)) continue;
    members.push({
      kind: "method",
      name: method.getName(),
      signature: buildMethodSignature(method),
      jsdocSummary: getJsdocSummary(method),
      fullJsDoc: getFullJsDoc(method),
    });
  }

  // Public properties
  for (const prop of classDecl.getProperties()) {
    const scope = prop.getScope();
    if (scope === Scope.Private || scope === Scope.Protected) continue;
    if (shouldOmit(prop, options)) continue;
    members.push({
      kind: "property",
      name: prop.getName(),
      signature: buildPropertySignature(prop),
      jsdocSummary: getJsdocSummary(prop),
      fullJsDoc: getFullJsDoc(prop),
    });
  }

  return members;
}

function buildClassSignature(classDecl: ClassDeclaration): string {
  const name = classDecl.getName() ?? "anonymous";
  const typeParams = classDecl.getTypeParameters();
  const typeParamStr =
    typeParams.length > 0
      ? `<${typeParams.map((tp) => tp.getText()).join(", ")}>`
      : "";
  const extendsClause = classDecl.getExtends()
    ? ` extends ${classDecl.getExtends()!.getText()}`
    : "";
  const implementsClauses = classDecl.getImplements();
  const implementsStr =
    implementsClauses.length > 0
      ? ` implements ${implementsClauses.map((i) => i.getText()).join(", ")}`
      : "";
  const abstractKeyword = classDecl.isAbstract() ? "abstract " : "";
  return `${abstractKeyword}class ${name}${typeParamStr}${extendsClause}${implementsStr}`;
}

// --- Constant extraction ---

function isLiteralType(typeText: string): boolean {
  // Check if the type is a literal type (string literal, number literal, boolean literal)
  return /^(".*"|'.*'|`.*`|\d+|true|false|null|undefined)$/.test(typeText.trim());
}

function extractConstant(
  statement: VariableStatement,
  options: ExtractionOptions
): ExtractedDeclaration[] {
  const declarations: ExtractedDeclaration[] = [];

  for (const decl of statement.getDeclarations()) {
    const name = decl.getName();
    const typeNode = decl.getTypeNode();
    const typeText = typeNode
      ? typeNode.getText()
      : decl.getType().getText(decl);

    let signature: string;
    if (isLiteralType(typeText)) {
      // For literal types, include the value
      const initializer = decl.getInitializer();
      signature = initializer
        ? `const ${name}: ${typeText} = ${initializer.getText()};`
        : `const ${name}: ${typeText};`;
    } else {
      signature = `const ${name}: ${typeText};`;
    }

    declarations.push({
      kind: "constant",
      name,
      signature,
      jsdocSummary: getJsdocSummary(statement),
      fullJsDoc: getFullJsDoc(statement),
      annotationText: getAnnotationText(statement, options.annotationTag),
    });
  }

  return declarations;
}

// --- Main extraction ---

/**
 * Extracts the public API surface from a single TypeScript source file.
 */
export function extractFileSurface(
  sourceFile: SourceFile,
  options: ExtractionOptions
): FileExtractionResult {
  const filePath = sourceFile.getFilePath();
  const declarations: ExtractedDeclaration[] = [];

  try {
    // Exported classes
    for (const classDecl of sourceFile.getClasses()) {
      if (!classDecl.isExported()) continue;
      if (shouldOmit(classDecl, options)) continue;

      const members = extractClassMembers(classDecl, options);
      declarations.push({
        kind: "class",
        name: classDecl.getName() ?? "default",
        signature: buildClassSignature(classDecl),
        jsdocSummary: getJsdocSummary(classDecl),
        fullJsDoc: getFullJsDoc(classDecl),
        annotationText: getAnnotationText(classDecl, options.annotationTag),
        members,
      });
    }

    // Exported interfaces
    for (const iface of sourceFile.getInterfaces()) {
      if (!iface.isExported()) continue;
      if (shouldOmit(iface, options)) continue;

      declarations.push({
        kind: "interface",
        name: iface.getName(),
        signature: iface.getText(),
        jsdocSummary: getJsdocSummary(iface),
        fullJsDoc: getFullJsDoc(iface),
        annotationText: getAnnotationText(iface, options.annotationTag),
      });
    }

    // Exported type aliases
    for (const typeAlias of sourceFile.getTypeAliases()) {
      if (!typeAlias.isExported()) continue;
      if (shouldOmit(typeAlias, options)) continue;

      declarations.push({
        kind: "typeAlias",
        name: typeAlias.getName(),
        signature: typeAlias.getText(),
        jsdocSummary: getJsdocSummary(typeAlias),
        fullJsDoc: getFullJsDoc(typeAlias),
        annotationText: getAnnotationText(typeAlias, options.annotationTag),
      });
    }

    // Exported functions
    for (const funcDecl of sourceFile.getFunctions()) {
      if (!funcDecl.isExported()) continue;
      if (shouldOmit(funcDecl, options)) continue;

      declarations.push({
        kind: "function",
        name: funcDecl.getName() ?? "default",
        signature: buildFunctionSignature(funcDecl),
        jsdocSummary: getJsdocSummary(funcDecl),
        fullJsDoc: getFullJsDoc(funcDecl),
        annotationText: getAnnotationText(funcDecl, options.annotationTag),
      });
    }

    // Exported constants (variable statements)
    for (const statement of sourceFile.getVariableStatements()) {
      if (!statement.isExported()) continue;
      if (shouldOmit(statement, options)) continue;

      const constDecls = extractConstant(statement, options);
      declarations.push(...constDecls);
    }
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : String(error);
    return {
      filePath,
      declarations,
      error: message,
    };
  }

  return { filePath, declarations };
}

/**
 * Extracts public surface from multiple files. Continues on per-file errors.
 */
export function extractGroupSurface(
  filePaths: string[],
  project: Project,
  options: ExtractionOptions
): FileExtractionResult[] {
  const results: FileExtractionResult[] = [];

  for (const fp of filePaths) {
    const sourceFile = project.getSourceFile(fp);
    if (!sourceFile) {
      results.push({
        filePath: fp,
        declarations: [],
        error: `File not found in project: ${fp}`,
      });
      continue;
    }

    try {
      results.push(extractFileSurface(sourceFile, options));
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : String(error);
      results.push({
        filePath: fp,
        declarations: [],
        error: message,
      });
    }
  }

  return results;
}
