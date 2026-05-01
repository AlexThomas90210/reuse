import { describe, it, expect } from "vitest";
import { formatGroupSurface } from "../src/formatter.js";
import type {
  FileExtractionResult,
  FormatOptions,
} from "../src/types.js";

// ---------------------------------------------------------------------------
// Shared helpers & fixtures
// ---------------------------------------------------------------------------

const PROJECT_ROOT = "/project/root";

function makeOptions(overrides: Partial<FormatOptions> = {}): FormatOptions {
  return {
    groupName: "MyGroup",
    groupDescription: "A test group",
    projectRoot: PROJECT_ROOT,
    includeJsDoc: "none",
    ...overrides,
  };
}

function makeDeclarationFile(
  overrides: Partial<FileExtractionResult> = {}
): FileExtractionResult {
  return {
    filePath: "/project/root/src/services/MyService.ts",
    declarations: [
      {
        kind: "class",
        name: "MyService",
        signature: "export class MyService",
        jsdocSummary: "Service that does things.",
        fullJsDoc:
          "/**\n * Service that does things.\n * @remarks Very useful.\n */",
        annotationText: "@reuse Handles core logic",
        members: [
          {
            kind: "method",
            name: "run",
            signature: "  run(input: string): Promise<void>",
            jsdocSummary: "Runs the service.",
            fullJsDoc: "/**\n * Runs the service.\n * @param input - the input\n */",
          },
        ],
      },
    ],
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// JSDoc mode tests (Requirements 2.3, 2.4, 2.5)
// ---------------------------------------------------------------------------

describe("JSDoc modes", () => {
  it('includeJsDoc "none" contains no /** ... */ comments in code blocks', () => {
    const output = formatGroupSurface(
      [makeDeclarationFile()],
      makeOptions({ includeJsDoc: "none" })
    );

    // Extract content inside code fences
    const codeBlockMatch = output.match(/```ts\n([\s\S]*?)```/);
    expect(codeBlockMatch).not.toBeNull();
    const codeContent = codeBlockMatch![1];
    expect(codeContent).not.toMatch(/\/\*\*/);
  });

  it('includeJsDoc "summary" contains single-line JSDoc summaries', () => {
    const output = formatGroupSurface(
      [makeDeclarationFile()],
      makeOptions({ includeJsDoc: "summary" })
    );

    const codeBlockMatch = output.match(/```ts\n([\s\S]*?)```/);
    expect(codeBlockMatch).not.toBeNull();
    const codeContent = codeBlockMatch![1];

    // Should contain single-line JSDoc for the class
    expect(codeContent).toContain("/** Service that does things. */");
    // Should contain single-line JSDoc for the member
    expect(codeContent).toContain("/** Runs the service. */");
    // Should NOT contain multi-line JSDoc markers like @remarks
    expect(codeContent).not.toContain("@remarks");
  });

  it('includeJsDoc "full" contains full multi-line JSDoc blocks', () => {
    const output = formatGroupSurface(
      [makeDeclarationFile()],
      makeOptions({ includeJsDoc: "full" })
    );

    const codeBlockMatch = output.match(/```ts\n([\s\S]*?)```/);
    expect(codeBlockMatch).not.toBeNull();
    const codeContent = codeBlockMatch![1];

    // Should contain multi-line JSDoc with @remarks
    expect(codeContent).toContain("@remarks Very useful.");
    // Should contain member's full JSDoc with @param
    expect(codeContent).toContain("@param input - the input");
  });
});

// ---------------------------------------------------------------------------
// Annotation callout (Requirement 2.6)
// ---------------------------------------------------------------------------

describe("annotation callout", () => {
  it("📌 callout appears in all three JSDoc modes", () => {
    for (const mode of ["none", "summary", "full"] as const) {
      const output = formatGroupSurface(
        [makeDeclarationFile()],
        makeOptions({ includeJsDoc: mode })
      );
      expect(output).toContain("📌 @reuse Handles core logic");
    }
  });
});

// ---------------------------------------------------------------------------
// Empty file exclusion (Requirement 1.1)
// ---------------------------------------------------------------------------

describe("empty file exclusion", () => {
  it("file with zero declarations is excluded from output (no H2 heading)", () => {
    const emptyFile: FileExtractionResult = {
      filePath: "/project/root/src/barrel.ts",
      declarations: [],
    };
    const output = formatGroupSurface(
      [emptyFile, makeDeclarationFile()],
      makeOptions()
    );

    expect(output).not.toContain("barrel");
    expect(output).toContain("## MyService");
  });
});

// ---------------------------------------------------------------------------
// Relative paths (Requirement 3.1)
// ---------------------------------------------------------------------------

describe("relative paths", () => {
  it("file paths are relative to project root (no absolute paths)", () => {
    const output = formatGroupSurface(
      [makeDeclarationFile()],
      makeOptions()
    );

    expect(output).toContain("src/services/MyService.ts");
    expect(output).not.toContain("/project/root/");
  });
});

// ---------------------------------------------------------------------------
// H1 heading casing (Requirement 5.1)
// ---------------------------------------------------------------------------

describe("H1 heading", () => {
  it("preserves exact casing from groupName", () => {
    const output = formatGroupSurface(
      [makeDeclarationFile()],
      makeOptions({ groupName: "MyMixedCase_Group" })
    );

    expect(output).toMatch(/^# MyMixedCase_Group$/m);
  });
});

// ---------------------------------------------------------------------------
// Empty group description (Requirement 6.1)
// ---------------------------------------------------------------------------

describe("group description", () => {
  it("empty groupDescription produces no blockquote line", () => {
    const output = formatGroupSurface(
      [makeDeclarationFile()],
      makeOptions({ groupDescription: "" })
    );

    expect(output).not.toMatch(/^>/m);
  });
});

// ---------------------------------------------------------------------------
// H2 heading format (Requirement 4.1)
// ---------------------------------------------------------------------------

describe("H2 heading", () => {
  it("uses em-dash format: ## Name — path", () => {
    const output = formatGroupSurface(
      [makeDeclarationFile()],
      makeOptions()
    );

    expect(output).toMatch(
      /^## MyService — src\/services\/MyService\.ts$/m
    );
  });
});

// ---------------------------------------------------------------------------
// Indentation normalization (Requirement 7.1)
// ---------------------------------------------------------------------------

describe("indentation normalization", () => {
  it("multi-line signatures use 2-space increments", () => {
    const fileWithIndentation: FileExtractionResult = {
      filePath: "/project/root/src/deep.ts",
      declarations: [
        {
          kind: "interface",
          name: "DeepConfig",
          signature:
            "export interface DeepConfig {\n    name: string;\n    nested: {\n        value: number;\n    };\n}",
        },
      ],
    };

    const output = formatGroupSurface(
      [fileWithIndentation],
      makeOptions({ includeJsDoc: "none" })
    );

    const codeBlockMatch = output.match(/```ts\n([\s\S]*?)```/);
    expect(codeBlockMatch).not.toBeNull();
    const codeContent = codeBlockMatch![1];

    // Every indented line should use multiples of 2 spaces
    const indentedLines = codeContent
      .split("\n")
      .filter((line) => line.startsWith(" "));
    for (const line of indentedLines) {
      const leadingSpaces = line.match(/^( +)/)?.[1].length ?? 0;
      expect(leadingSpaces % 2).toBe(0);
    }
  });
});

// ---------------------------------------------------------------------------
// Cosmetic post-processing (Requirements 8.1, 8.2, 8.3)
// ---------------------------------------------------------------------------

describe("cosmetic post-processing", () => {
  it("no trailing whitespace on any output line", () => {
    const output = formatGroupSurface(
      [makeDeclarationFile()],
      makeOptions()
    );

    const lines = output.split("\n");
    // Last element after final \n is empty string — skip it
    for (const line of lines.slice(0, -1)) {
      expect(line).toBe(line.trimEnd());
    }
  });

  it("no 3+ consecutive blank lines in output", () => {
    const output = formatGroupSurface(
      [makeDeclarationFile()],
      makeOptions()
    );

    expect(output).not.toMatch(/\n\n\n\n/);
  });

  it("output ends with exactly one newline", () => {
    const output = formatGroupSurface(
      [makeDeclarationFile()],
      makeOptions()
    );

    expect(output.endsWith("\n")).toBe(true);
    expect(output.endsWith("\n\n")).toBe(false);
  });
});
