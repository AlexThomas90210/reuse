// Shared types for reuse-mcp
// Re-exports all shared interfaces used across modules.

// --- Config types (config.ts) ---

export interface GroupConfig {
  description: string;
  patterns: string[];
}

export interface ReuseMcpConfig {
  groups: Record<string, GroupConfig>;
  exclude?: string[];              // default: ["**/*.test.ts", "**/*.spec.ts", "**/__tests__/**"]
  respectInternalTag?: boolean;    // default: true
  annotationTag?: string;          // default: "reuse"
  includeJsDoc?: "none" | "summary" | "full";  // default: "none"
}

// --- Analyzer types (analyzer.ts) ---

export interface ExtractedMember {
  kind: "method" | "property" | "constructor";
  name: string;
  signature: string;
  jsdocSummary?: string;
  fullJsDoc?: string;
}

export interface ExtractedDeclaration {
  kind: "class" | "interface" | "typeAlias" | "function" | "constant";
  name: string;
  signature: string;
  jsdocSummary?: string;
  fullJsDoc?: string;
  annotationText?: string;
  members?: ExtractedMember[];
}

export interface FileExtractionResult {
  filePath: string;
  declarations: ExtractedDeclaration[];
  error?: string;
}

export interface ExtractionOptions {
  respectInternalTag: boolean;
  annotationTag: string;
}

// --- Formatter types (formatter.ts) ---

export interface FormatOptions {
  groupName: string;
  groupDescription: string;
  projectRoot: string;
  includeJsDoc: "none" | "summary" | "full";
}

// --- Glob types (glob.ts) ---

export interface ResolvedGroup {
  filePaths: string[];
  warnings: string[];
}

// --- Cache types (cache.ts) ---

export interface CacheEntry {
  mtimeHash: string;
  content: string;
  fileMtimes: Map<string, number>;
}
