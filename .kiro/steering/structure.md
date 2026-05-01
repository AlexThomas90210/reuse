# Project Structure

```
reuse-mcp/
├── src/                    # All source code (compiled to dist/)
│   ├── server.ts           # MCP server entry point; registers tools, handles caching/lazy init
│   ├── analyzer.ts         # ts-morph AST extraction of public API surfaces
│   ├── formatter.ts        # Renders extraction results as markdown for LLM consumption
│   ├── config.ts           # Config file loading, path resolution, Zod schema validation
│   ├── glob.ts             # Glob pattern resolution via fast-glob
│   ├── cache.ts            # In-memory surface cache keyed by group name + mtime hash
│   └── types.ts            # All shared interfaces/types — single source of truth
├── tests/                  # Vitest test files (excluded from tsc compilation)
│   ├── analyzer.test.ts
│   ├── formatter.test.ts
│   ├── config.test.ts
│   └── glob.test.ts
├── dist/                   # Compiled output (gitignored)
├── reuse.config.json       # (user-provided) group definitions for a target project
├── package.json
└── tsconfig.json
```

## Module Responsibilities

| Module | Responsibility |
|--------|---------------|
| `types.ts` | Shared interfaces only — no logic, no imports from other src modules |
| `config.ts` | Load + validate `reuse.config.json`; resolve config path from args/env |
| `glob.ts` | Resolve glob patterns to file paths; return warnings for zero-match patterns |
| `analyzer.ts` | Extract exported declarations from source files using ts-morph AST |
| `formatter.ts` | Convert extraction results to markdown; handle JSDoc modes and post-processing |
| `cache.ts` | Cache rendered markdown by group; invalidate on file mtime changes |
| `server.ts` | Wire everything together; register MCP tools; manage lazy ts-morph Project init |

## Conventions

- **All shared types live in `types.ts`** — other modules import types from there, not from each other
- **Imports use `.js` extensions** — required for NodeNext module resolution (e.g. `import { ... } from "./types.js"`)
- **Tests use in-memory ts-morph projects** — `new Project({ useInMemoryFileSystem: true })` for fast, isolated unit tests
- **Errors are non-fatal per file** — `extractGroupSurface` continues on per-file errors, attaching `error` to the result
- **Cache is process-scoped** — `SurfaceCache` resets on server restart; invalidation is mtime-hash based
- **Config defaults are applied by Zod** — `ReuseMcpConfigSchema` applies all defaults via `.default()`; callers receive fully-resolved config
