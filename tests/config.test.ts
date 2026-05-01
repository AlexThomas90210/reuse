import { describe, it, expect } from "vitest";
import { ReuseMcpConfigSchema } from "../src/config.js";

const minimalGroups = {
  groups: {
    test: {
      description: "Test group",
      patterns: ["src/**/*.ts"],
    },
  },
};

describe("ReuseMcpConfigSchema – includeJsDoc", () => {
  /**
   * Validates: Requirements 2.1, 2.2
   */
  it('defaults includeJsDoc to "none" when omitted', () => {
    const result = ReuseMcpConfigSchema.safeParse(minimalGroups);
    expect(result.success).toBe(true);
    expect(result.data!.includeJsDoc).toBe("none");
  });

  /**
   * Validates: Requirements 2.1
   */
  it('parses includeJsDoc: "summary" correctly', () => {
    const result = ReuseMcpConfigSchema.safeParse({
      ...minimalGroups,
      includeJsDoc: "summary",
    });
    expect(result.success).toBe(true);
    expect(result.data!.includeJsDoc).toBe("summary");
  });

  /**
   * Validates: Requirements 2.1
   */
  it('parses includeJsDoc: "full" correctly', () => {
    const result = ReuseMcpConfigSchema.safeParse({
      ...minimalGroups,
      includeJsDoc: "full",
    });
    expect(result.success).toBe(true);
    expect(result.data!.includeJsDoc).toBe("full");
  });

  /**
   * Validates: Requirements 2.2
   */
  it("rejects an invalid includeJsDoc value", () => {
    const result = ReuseMcpConfigSchema.safeParse({
      ...minimalGroups,
      includeJsDoc: "partial",
    });
    expect(result.success).toBe(false);
  });
});
