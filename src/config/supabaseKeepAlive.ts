/**
 * Keep-alive polling is intentionally disabled to eliminate periodic background
 * Supabase PostgREST egress and log ingestion. Exported signatures are preserved
 * for backwards compatibility with callers.
 */

export function startKeepAlive(): void {
  // No-op: background keep-alive pings disabled
}

export function stopKeepAlive(): void {
  // No-op: background keep-alive pings disabled
}
