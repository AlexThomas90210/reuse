import path from "node:path";
import type {
  FileExtractionResult,
  ExtractedDeclaration,
  ExtractedMember,
  FormatOptions,
} from "./types.js";

/**
 * Converts an absolute file path to a relative path from the project root,
 * using forward slashes on all platforms.
 */
function toRelativePath(absolutePath: string, projectRoot: string): string {
  return path.relative(projectRoot, absolutePath).replace(/\\/g, "/");
}

/**
 * Normalizes indentation in multi-line text to consistent 2-space levels.
 */
function normalizeIndentation(text: string): string {
  const lines = text.split("\n");
  if (lines.length <= 1) return text;
  let minIndent = Infinity;
  for (const line of lines.slice(1)) {
    if (line.trim().length === 0) continue;
    const indent = line.match(/^(\s*)/)?.[1].length ?? 0;
    if (indent > 0 && indent < minIndent) minIndent = indent;
  }
  if (minIndent === Infinity || minIndent === 0) return text;
  return lines
    .map((line, i) => {
      if (i === 0) return line;
      if (line.trim().length === 0) return "";
      const currentIndent = line.match(/^(\s*)/)?.[1].length ?? 0;
      const level = Math.round(currentIndent / minIndent);
      return "  ".repeat(level) + line.trimStart();
    })
    .join("\n");
}

/**
 * Post-processes output: collapses excessive blank lines, strips trailing
 * whitespace per line, and ensures exactly one trailing newline.
 */
function postProcess(output: string): string {
  let result = output;
  result = result
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n");
  result = result.replace(/\n{4,}/g, "\n\n\n");
  result = result.trimEnd() + "\n";
  return result;
}

/**
 * Determines the primary export name for a file's heading.
 * Uses the first declaration name, or falls back to the filename.
 */
function getPrimaryExportName(result: FileExtractionResult): string {
  if (result.declarations.length > 0) {
    return result.declarations[0].name;
  }
  // Fall back to filename without extension
  const parts = result.filePath.split("/");
  const filename = parts[parts.length - 1];
  return filename.replace(/\.[^.]+$/, "");
}

/**
 * Renders a single member (method, property, constructor) as a code line,
 * optionally preceded by a JSDoc comment based on the JSDoc mode.
 */
function formatMember(
  member: ExtractedMember,
  includeJsDoc: "none" | "summary" | "full"
): string {
  const lines: string[] = [];
  if (includeJsDoc === "summary" && member.jsdocSummary) {
    lines.push(`/** ${member.jsdocSummary} */`);
  } else if (includeJsDoc === "full" && member.fullJsDoc) {
    lines.push(member.fullJsDoc);
  }
  lines.push(member.signature);
  return lines.join("\n");
}

/**
 * Renders a single declaration as a code block string (contents only, no fences).
 * For classes with members, renders the class shell with members inside.
 */
function formatDeclaration(
  decl: ExtractedDeclaration,
  includeJsDoc: "none" | "summary" | "full"
): string {
  const lines: string[] = [];

  if (includeJsDoc === "summary" && decl.jsdocSummary) {
    lines.push(`/** ${decl.jsdocSummary} */`);
  } else if (includeJsDoc === "full" && decl.fullJsDoc) {
    lines.push(decl.fullJsDoc);
  }

  const normalizedSignature = normalizeIndentation(decl.signature);

  if (decl.kind === "class" && decl.members && decl.members.length > 0) {
    lines.push(`${normalizedSignature} {`);
    for (const member of decl.members) {
      const memberText = formatMember(member, includeJsDoc);
      // Indent each line of the member
      for (const line of memberText.split("\n")) {
        lines.push(`  ${line}`);
      }
    }
    lines.push("}");
  } else {
    lines.push(normalizedSignature);
  }

  return lines.join("\n");
}


/**
 * Renders a single file extraction result as a markdown section.
 */
function formatFileResult(
  result: FileExtractionResult,
  projectRoot: string,
  includeJsDoc: "none" | "summary" | "full"
): string {
  // Skip file entirely if no declarations and no error (Requirement 1.1)
  if (result.declarations.length === 0 && !result.error) {
    return "";
  }

  const relativePath = toRelativePath(result.filePath, projectRoot);
  const lines: string[] = [];

  // If the file had an error and no declarations, render error note only
  if (result.error && result.declarations.length === 0) {
    lines.push(`⚠️ Failed to parse: ${relativePath} — ${result.error}`);
    return lines.join("\n");
  }

  // Combined heading: ## {name} — {relativePath} (Requirement 4.1, 4.2)
  const heading = getPrimaryExportName(result);
  lines.push(`## ${heading} — ${relativePath}`);

  // Collect annotation texts from declarations
  for (const decl of result.declarations) {
    if (decl.annotationText) {
      lines.push("");
      lines.push(`📌 ${decl.annotationText}`);
    }
  }

  // Render all declarations in a single fenced code block
  if (result.declarations.length > 0) {
    lines.push("");
    lines.push("```ts");
    const declBlocks: string[] = [];
    for (const decl of result.declarations) {
      declBlocks.push(formatDeclaration(decl, includeJsDoc));
    }
    lines.push(declBlocks.join("\n\n"));
    lines.push("```");
  }

  // If there was a partial error (some declarations + error), append error note
  if (result.error) {
    lines.push("");
    lines.push(`⚠️ Failed to parse: ${relativePath} — ${result.error}`);
  }

  return lines.join("\n");
}

/**
 * Renders a group's extraction results as markdown optimized for LLM consumption.
 */
export function formatGroupSurface(
  results: FileExtractionResult[],
  options: FormatOptions
): string {
  const lines: string[] = [];

  // H1 heading with group name — no case transformation (Requirement 5.1)
  lines.push(`# ${options.groupName}`);
  lines.push("");

  // Group description as blockquote — only if non-empty after trimming (Requirement 6.1)
  if (options.groupDescription && options.groupDescription.trim()) {
    lines.push(`> ${options.groupDescription}`);
  }

  // Render each file result
  for (const result of results) {
    lines.push("");
    lines.push(formatFileResult(result, options.projectRoot, options.includeJsDoc));
  }

  // Trailing newline
  lines.push("");

  // Apply cosmetic post-processing (Requirements 8.1, 8.2, 8.3)
  return postProcess(lines.join("\n"));
}
