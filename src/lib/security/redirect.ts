export const DEFAULT_POST_AUTH_REDIRECT = '/the-lab';

/**
 * Validates a post-authentication redirect path to prevent open redirects and auth loops.
 * Always falls back to `/the-lab` when the value is missing, unsafe, or points to an auth page.
 */
export function getSafeRedirectPath(
  rawRedirect: string | null | undefined,
  fallback: string = DEFAULT_POST_AUTH_REDIRECT
): string {
  if (!rawRedirect) return fallback;

  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith('/')) return fallback;
  // Reject protocol-relative URLs (//evil.com) and backslash tricks (/\evil.com)
  if (trimmed.startsWith('//') || trimmed.includes('\\')) return fallback;

  // Reject control characters
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return fallback;

  // Prevent redirect loops back into auth pages
  const pathname = trimmed.split(/[?#]/, 1)[0];
  if (pathname === '/auth/login' || pathname === '/auth/signup') {
    return fallback;
  }

  return trimmed;
}
