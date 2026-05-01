# Product: reuse-mcp

`reuse-mcp` is an MCP (Model Context Protocol) server that exposes the public API surface of a TypeScript codebase to LLM coding agents. Its core purpose is to reduce token waste and code duplication by giving agents a pre-computed, organized view of what already exists — typically less than 5% of the source size in tokens.

## Core Tools

- **`list_reusable_groups`** — lists all configured code groups with descriptions and file counts
- **`get_reusable_surface`** — returns the full public API surface of a named group as markdown

## Key Concepts

- **Groups**: Named collections of files defined by glob patterns in `reuse.config.json`
- **Surface**: Only exported, public declarations — no implementation bodies, no private members
- **`@reuse` annotation**: JSDoc tag that surfaces agent-facing guidance as a 📌 callout in output
- **`@internal` tag**: Marks exports to be omitted from the surface (when `respectInternalTag: true`)
- **`includeJsDoc`**: Controls how much JSDoc appears in output — `"none"` (default), `"summary"`, or `"full"`

## Distribution

Published to npm as `reuse-mcp`. Users run it via `npx -y reuse-mcp` — no local install required. Config is loaded from `reuse.config.json` in the project root (overridable via `--config` flag or `REUSE_CONFIG` env var).
