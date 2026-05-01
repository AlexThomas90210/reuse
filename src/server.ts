import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { Project } from "ts-morph";
import { statSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { resolveConfigPath, loadConfig } from "./config.js";
import { resolveGroupFiles } from "./glob.js";
import { extractGroupSurface } from "./analyzer.js";
import { formatGroupSurface } from "./formatter.js";
import { SurfaceCache, computeMtimeHash } from "./cache.js";
import type { ReuseMcpConfig } from "./types.js";

/** Loaded config, or null if the config file was missing. */
let config: ReuseMcpConfig | null = null;

/** In-memory surface cache, resets on process restart. */
const cache = new SurfaceCache();

/** Lazy-initialized ts-morph Project instance. */
let project: Project | null = null;

/** Returns the error message shown when no config file is found. */
function missingConfigMessage(): string {
  return `No reuse.config.json found. Create one in your project root:

{
  "groups": {
    "services": {
      "description": "Backend service classes",
      "patterns": ["src/services/**/*.ts"]
    },
    "utils": {
      "description": "Shared utility functions",
      "patterns": ["src/utils/**/*.ts"]
    }
  }
}`;
}

/** Collects file mtimes for the given relative paths. */
function getFileMtimes(filePaths: string[], projectRoot: string): Map<string, number> {
  const mtimes = new Map<string, number>();
  for (const fp of filePaths) {
    try {
      const stat = statSync(join(projectRoot, fp));
      mtimes.set(fp, stat.mtimeMs);
    } catch {
      // File may have been deleted; skip it
    }
  }
  return mtimes;
}

export async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const configPath = resolveConfigPath(args);
  config = loadConfig(configPath);

  const projectRoot = dirname(resolve(configPath));

  const server = new McpServer({
    name: "reuse-mcp",
    version: "0.2.0",
  });

  server.registerTool(
    "list_reusable_groups",
    {
      description:
        "List every reusable code group configured in this project. " +
        "Call this BEFORE writing any new function, class, or service " +
        "to see what already exists.",
    },
    async () => {
      if (!config) {
        return {
          content: [{ type: "text" as const, text: missingConfigMessage() }],
          isError: true,
        };
      }

      const rows: string[] = [];
      const warnings: string[] = [];

      for (const [name, group] of Object.entries(config.groups)) {
        const resolved = await resolveGroupFiles(
          group.patterns,
          config.exclude ?? [],
          process.cwd(),
        );
        const fileCount = resolved.filePaths.length;
        rows.push(`| ${name} | ${group.description} | ${fileCount} |`);
        if (fileCount === 0) {
          warnings.push(
            `⚠️ Group "${name}" matched 0 files — check your glob patterns.`,
          );
        }
      }

      const lines = [
        "# Reusable Code Groups",
        "",
        "| Group | Description | Files |",
        "|-------|-------------|-------|",
        ...rows,
      ];

      if (warnings.length > 0) {
        lines.push("");
        lines.push(...warnings);
      }

      return {
        content: [{ type: "text" as const, text: lines.join("\n") }],
      };
    },
  );

  server.registerTool(
    "get_reusable_surface",
    {
      description:
        "Retrieve the full public API surface of a reusable code group as markdown. " +
        "Use the output to find existing code to reuse instead of writing new code.",
      inputSchema: {
        groupName: z.string().describe(
          "Name of the group to retrieve the public API surface for",
        ),
      },
    },
    async ({ groupName }: { groupName: string }) => {
      if (!config) {
        return {
          content: [{ type: "text" as const, text: missingConfigMessage() }],
          isError: true,
        };
      }

      // Validate group name
      if (!(groupName in config.groups)) {
        const validNames = Object.keys(config.groups).join(", ");
        return {
          content: [
            {
              type: "text" as const,
              text: `Unknown group "${groupName}". Valid groups: ${validNames}`,
            },
          ],
          isError: true,
        };
      }

      const group = config.groups[groupName];

      // Resolve globs
      const resolved = await resolveGroupFiles(
        group.patterns,
        config.exclude ?? [],
        process.cwd(),
      );

      // Get file mtimes and compute hash
      const fileMtimes = getFileMtimes(resolved.filePaths, process.cwd());
      const mtimeHash = computeMtimeHash(fileMtimes);

      // Check cache
      const cached = cache.get(groupName, mtimeHash);
      if (cached) {
        return { content: [{ type: "text" as const, text: cached }] };
      }

      // Cache miss/stale — lazy-init ts-morph Project
      if (!project) {
        project = new Project({
          compilerOptions: { allowJs: true },
          skipAddingFilesFromTsConfig: true,
        });
      }

      // Determine which files changed and add/refresh them in the project
      const changedFiles = cache.getChangedFiles(groupName, fileMtimes);
      for (const fp of changedFiles) {
        const fullPath = join(process.cwd(), fp);
        const existing = project.getSourceFile(fullPath);
        if (existing) {
          existing.refreshFromFileSystemSync();
        } else {
          project.addSourceFileAtPath(fullPath);
        }
      }

      // Build extraction options from config
      const extractionOptions = {
        respectInternalTag: config.respectInternalTag ?? true,
        annotationTag: config.annotationTag ?? "reuse",
      };

      // Extract surfaces using absolute paths (ts-morph uses absolute paths)
      const absolutePaths = resolved.filePaths.map((fp) =>
        join(process.cwd(), fp),
      );
      const results = extractGroupSurface(
        absolutePaths,
        project,
        extractionOptions,
      );

      // Format markdown
      const markdown = formatGroupSurface(results, {
        groupName,
        groupDescription: group.description,
        projectRoot,
        includeJsDoc: config.includeJsDoc ?? "none",
      });

      // Store in cache
      cache.set(groupName, mtimeHash, markdown, fileMtimes);

      return { content: [{ type: "text" as const, text: markdown }] };
    },
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("reuse-mcp failed to start:", err);
  process.exit(1);
});
