# Tech Stack

## Runtime & Language
- **Node.js** ≥ 20.0.0
- **TypeScript** ~6.x, compiled to ES2022 with `NodeNext` module resolution
- ESM-only package (`"type": "module"`)

## Key Dependencies
- **`@modelcontextprotocol/sdk`** — MCP server primitives (`McpServer`, `StdioServerTransport`)
- **`ts-morph`** — TypeScript AST analysis for extracting public API surfaces
- **`fast-glob`** — glob pattern resolution for file discovery
- **`zod`** — config schema validation and input schema for MCP tools

## Dev Dependencies
- **`vitest`** — test runner
- **`fast-check`** — property-based testing library
- **`@types/node`** — Node.js type definitions

## Common Commands

```bash
# Build (compiles TypeScript + injects shebang into dist/server.js)
npm run build

# Run tests (single pass, no watch mode)
npm test
# equivalent to:
npx vitest --run
```

## Build Output
- Source: `src/` → Output: `dist/`
- `dist/server.js` is the CLI entry point (has `#!/usr/bin/env node` shebang injected post-compile)
- `declaration: true` — `.d.ts` files are emitted alongside JS
- `tests/` is excluded from `tsconfig.json` compilation; tests import source directly via `../src/*.js`

## TypeScript Config Highlights
- `strict: true`
- `isolatedModules: true`
- `resolveJsonModule: true`
- All imports within `src/` must use `.js` extensions (NodeNext resolution requirement)
