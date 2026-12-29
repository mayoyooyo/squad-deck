/**
 * Lightweight in-process version counter to invalidate cached library snapshots
 * whenever Steam sync, enrichment, metadata PATCH, or server provisioning changes state.
 */
declare global {
  // eslint-disable-next-line no-var
  var __squadDeckLibraryVersion: number | undefined;
}

export function getLibraryCacheVersion(): number {
  return globalThis.__squadDeckLibraryVersion ?? 1;
}

export function invalidateLibraryCache(): void {
  globalThis.__squadDeckLibraryVersion = getLibraryCacheVersion() + 1;
}
