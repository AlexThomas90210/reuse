import { createHash } from "node:crypto";
import type { CacheEntry } from "./types.js";

/**
 * Computes a deterministic hash from file mtimes.
 * Sorts paths alphabetically before hashing so the result
 * is independent of Map iteration order.
 */
export function computeMtimeHash(fileMtimes: Map<string, number>): string {
  const sorted = [...fileMtimes.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  );
  const payload = sorted.map(([p, t]) => `${p}:${t}`).join("\n");
  return createHash("sha256").update(payload).digest("hex");
}

/**
 * In-memory cache keyed by group name + mtime hash.
 * Resets when the server process restarts.
 */
export class SurfaceCache {
  private store = new Map<string, CacheEntry>();

  /**
   * Returns cached content if the mtime hash still matches, `null` otherwise.
   */
  get(groupName: string, currentMtimeHash: string): string | null {
    const entry = this.store.get(groupName);
    if (entry && entry.mtimeHash === currentMtimeHash) {
      return entry.content;
    }
    return null;
  }

  /**
   * Stores rendered content for a group.
   */
  set(
    groupName: string,
    mtimeHash: string,
    content: string,
    fileMtimes: Map<string, number>,
  ): void {
    this.store.set(groupName, { mtimeHash, content, fileMtimes });
  }

  /**
   * Returns the file paths whose mtimes differ between the
   * previously cached snapshot and the current one.
   */
  getChangedFiles(
    groupName: string,
    currentFileMtimes: Map<string, number>,
  ): string[] {
    const entry = this.store.get(groupName);
    if (!entry) {
      return [...currentFileMtimes.keys()];
    }

    const changed: string[] = [];
    // Files that are new or have a different mtime
    for (const [path, mtime] of currentFileMtimes) {
      if (entry.fileMtimes.get(path) !== mtime) {
        changed.push(path);
      }
    }
    // Files that were removed (in cache but not in current)
    for (const path of entry.fileMtimes.keys()) {
      if (!currentFileMtimes.has(path)) {
        changed.push(path);
      }
    }
    return changed;
  }

  /**
   * Clears all cached data.
   */
  clear(): void {
    this.store.clear();
  }
}
