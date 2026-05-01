import fg from "fast-glob";
import type { ResolvedGroup } from "./types.js";

/**
 * Resolves a group's glob patterns relative to projectRoot, excluding global excludes.
 * Each pattern is resolved individually to track which patterns matched zero files.
 * File paths are deduplicated and sorted for determinism.
 */
export async function resolveGroupFiles(
  patterns: string[],
  exclude: string[],
  projectRoot: string
): Promise<ResolvedGroup> {
  const fileSet = new Set<string>();
  const warnings: string[] = [];

  for (const pattern of patterns) {
    const matches = await fg(pattern, {
      cwd: projectRoot,
      ignore: exclude,
      onlyFiles: true,
      absolute: false,
    });

    if (matches.length === 0) {
      warnings.push(`Pattern '${pattern}' matched zero files`);
    }

    for (const match of matches) {
      fileSet.add(match);
    }
  }

  const filePaths = [...fileSet].sort();

  return { filePaths, warnings };
}
