import { z } from "zod";
import { readFileSync } from "node:fs";
import type { ReuseMcpConfig } from "./types.js";

// --- Zod Schemas ---

export const GroupConfigSchema = z.object({
  description: z.string(),
  patterns: z.array(z.string()).min(1),
});

export const ReuseMcpConfigSchema = z.object({
  groups: z.record(z.string(), GroupConfigSchema).refine(
    (groups) => Object.keys(groups).length > 0,
    { message: "At least one group must be defined" }
  ),
  exclude: z
    .array(z.string())
    .default(["**/*.test.ts", "**/*.spec.ts", "**/__tests__/**"]),
  respectInternalTag: z.boolean().default(true),
  annotationTag: z.string().default("reuse"),
  includeJsDoc: z.enum(["none", "summary", "full"]).default("none"),
});

// --- Config Path Resolution ---

/**
 * Resolves the config file path with precedence:
 * --config flag > REUSE_CONFIG env > ./reuse.config.json
 */
export function resolveConfigPath(args: string[]): string {
  const flagIndex = args.indexOf("--config");
  if (flagIndex !== -1 && flagIndex + 1 < args.length) {
    return args[flagIndex + 1];
  }

  const envPath = process.env.REUSE_CONFIG;
  if (envPath) {
    return envPath;
  }

  return "reuse.config.json";
}

// --- Config Loading ---

/**
 * Loads and validates config from the given path.
 * Returns null if the file doesn't exist.
 * Throws on invalid JSON or Zod validation failure.
 */
export function loadConfig(configPath: string): ReuseMcpConfig | null {
  let raw: string;
  try {
    raw = readFileSync(configPath, "utf-8");
  } catch (err: unknown) {
    if (
      err instanceof Error &&
      (err as NodeJS.ErrnoException).code === "ENOENT"
    ) {
      return null;
    }
    throw err;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(
      `Failed to parse config file "${configPath}": invalid JSON`
    );
  }

  const result = ReuseMcpConfigSchema.safeParse(parsed);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(
      `Config validation failed for "${configPath}":\n${issues}`
    );
  }

  return result.data as ReuseMcpConfig;
}
