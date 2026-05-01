import { describe, it, expect } from "vitest";
import { Project } from "ts-morph";
import { extractFileSurface } from "../src/analyzer.js";

const defaultOptions = { respectInternalTag: true, annotationTag: "reuse" };

describe("extractFileSurface – fullJsDoc extraction", () => {
  /**
   * Validates: Requirements 2.7
   */
  it("populates fullJsDoc with the complete JSDoc block text", () => {
    const project = new Project({ useInMemoryFileSystem: true });
    const sourceFile = project.createSourceFile(
      "test.ts",
      `
/**
 * Does something important.
 * @param x - the input
 * @returns the output
 */
export function doSomething(x: string): string {
  return x;
}
`,
    );

    const result = extractFileSurface(sourceFile, defaultOptions);
    expect(result.declarations).toHaveLength(1);

    const decl = result.declarations[0];
    expect(decl.fullJsDoc).toBeDefined();
    expect(decl.fullJsDoc).toContain("Does something important.");
    expect(decl.fullJsDoc).toContain("@param x - the input");
    expect(decl.fullJsDoc).toContain("@returns the output");
    // Should be the full block including delimiters
    expect(decl.fullJsDoc).toMatch(/^\/\*\*/);
    expect(decl.fullJsDoc).toMatch(/\*\/$/);
  });

  /**
   * Validates: Requirements 2.7
   */
  it("jsdocSummary contains only the first line of the description", () => {
    const project = new Project({ useInMemoryFileSystem: true });
    const sourceFile = project.createSourceFile(
      "test.ts",
      `
/**
 * First line of description.
 * Second line with more detail.
 * @param n - a number
 */
export function compute(n: number): number {
  return n * 2;
}
`,
    );

    const result = extractFileSurface(sourceFile, defaultOptions);
    expect(result.declarations).toHaveLength(1);

    const decl = result.declarations[0];
    expect(decl.jsdocSummary).toBe("First line of description.");
    // jsdocSummary should NOT contain the second line
    expect(decl.jsdocSummary).not.toContain("Second line");
  });

  /**
   * Validates: Requirements 2.7
   */
  it("declarations without JSDoc have fullJsDoc as undefined", () => {
    const project = new Project({ useInMemoryFileSystem: true });
    const sourceFile = project.createSourceFile(
      "test.ts",
      `
export function bare(x: number): number {
  return x + 1;
}
`,
    );

    const result = extractFileSurface(sourceFile, defaultOptions);
    expect(result.declarations).toHaveLength(1);

    const decl = result.declarations[0];
    expect(decl.fullJsDoc).toBeUndefined();
    expect(decl.jsdocSummary).toBeUndefined();
  });
});
