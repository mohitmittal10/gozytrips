/**
 * Checks whether a Postgres / PostgREST error indicates a missing column
 * (SQLSTATE 42703 / PostgREST PGRST204) rather than a missing table.
 */
export function isMissingColumnError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string };
  return err.code === '42703' || err.code === 'PGRST204';
}

/**
 * Checks whether a Postgres / PostgREST error indicates the queried table does not exist.
 * Explicitly excludes missing-column errors whose message also names the table.
 */
export function isMissingTableError(error: unknown, tableName: string): boolean {
  if (!error || typeof error !== 'object' || isMissingColumnError(error)) return false;
  const err = error as { code?: string; message?: string };
  const msg = typeof err.message === 'string' ? err.message : '';
  if (/\bcolumn\b/i.test(msg)) return false;
  return (
    err.code === 'PGRST205' ||
    err.code === '42P01' ||
    (msg.includes(tableName) &&
      (msg.includes('schema cache') || msg.includes('does not exist')))
  );
}
