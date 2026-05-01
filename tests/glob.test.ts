import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveGroupFiles } from "../src/glob.js";

describe("resolveGroupFiles", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), "glob-test-"));
    // Create a small file tree:
    // src/utils/helper.ts
    // src/utils/math.ts
    // src/utils/math.test.ts
    // src/services/auth.ts
    // src/__tests__/setup.ts
    mkdirSync(join(tempDir, "src", "utils"), { recursive: true });
    mkdirSync(join(tempDir, "src", "services"), { recursive: true });
    mkdirSync(join(tempDir, "src", "__tests__"), { recursive: true });

    writeFileSync(join(tempDir, "src", "utils", "helper.ts"), "export const a = 1;");
    writeFileSync(join(tempDir, "src", "utils", "math.ts"), "export const b = 2;");
    writeFileSync(join(tempDir, "src", "utils", "math.test.ts"), "test('x', () => {});");
    writeFileSync(join(tempDir, "src", "services", "auth.ts"), "export class Auth {}");
    writeFileSync(join(tempDir, "src", "__tests__", "setup.ts"), "// setup");
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  it("resolves patterns relative to projectRoot", async () => {
    const result = await resolveGroupFiles(["src/utils/*.ts"], [], tempDir);
    expect(result.filePaths).toContain("src/utils/helper.ts");
    expect(result.filePaths).toContain("src/utils/math.ts");
    expect(result.filePaths).toContain("src/utils/math.test.ts");
    expect(result.warnings).toHaveLength(0);
  });

  it("applies exclude patterns to filter results", async () => {
    const result = await resolveGroupFiles(
      ["src/**/*.ts"],
      ["**/*.test.ts", "**/__tests__/**"],
      tempDir
    );
    expect(result.filePaths).toContain("src/utils/helper.ts");
    expect(result.filePaths).toContain("src/utils/math.ts");
    expect(result.filePaths).toContain("src/services/auth.ts");
    expect(result.filePaths).not.toContain("src/utils/math.test.ts");
    expect(result.filePaths).not.toContain("src/__tests__/setup.ts");
  });

  it("returns warning when a pattern matches zero files", async () => {
    const result = await resolveGroupFiles(
      ["src/nonexistent/**/*.ts"],
      [],
      tempDir
    );
    expect(result.filePaths).toHaveLength(0);
    expect(result.warnings).toEqual([
      "Pattern 'src/nonexistent/**/*.ts' matched zero files",
    ]);
  });

  it("deduplicates files matched by multiple patterns", async () => {
    const result = await resolveGroupFiles(
      ["src/utils/helper.ts", "src/utils/*.ts"],
      ["**/*.test.ts"],
      tempDir
    );
    const helperCount = result.filePaths.filter(
      (p) => p === "src/utils/helper.ts"
    ).length;
    expect(helperCount).toBe(1);
  });

  it("returns sorted file paths", async () => {
    const result = await resolveGroupFiles(["src/**/*.ts"], ["**/*.test.ts", "**/__tests__/**"], tempDir);
    const sorted = [...result.filePaths].sort();
    expect(result.filePaths).toEqual(sorted);
  });

  it("warns per-pattern when some patterns match and others don't", async () => {
    const result = await resolveGroupFiles(
      ["src/utils/*.ts", "src/missing/**"],
      ["**/*.test.ts"],
      tempDir
    );
    expect(result.filePaths.length).toBeGreaterThan(0);
    expect(result.warnings).toEqual([
      "Pattern 'src/missing/**' matched zero files",
    ]);
  });
});
