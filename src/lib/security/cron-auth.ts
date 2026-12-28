import { timingSafeEqual } from 'crypto';

/**
 * Timing-safe verification for internal cron/worker HTTP requests.
 * Accepts Authorization: Bearer <CRON_SECRET> or x-cron-secret header only
 * (query string secrets are rejected to prevent leakage in logs and referrers).
 */
export function authorizeCron(
  request: Pick<Request, 'headers'>,
  expectedSecret: string | undefined = process.env.CRON_SECRET
): boolean {
  if (!expectedSecret) {
    return false;
  }

  const rawAuth = request.headers.get('authorization');
  const bearerSecret = rawAuth?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  const headerSecret = request.headers.get('x-cron-secret')?.trim();
  const provided = bearerSecret || headerSecret;

  if (!provided) {
    return false;
  }

  const a = Buffer.from(provided);
  const b = Buffer.from(expectedSecret);
  if (a.length !== b.length) {
    return false;
  }

  try {
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/**
 * Constant-time string comparison for API secret headers.
 */
export function timingSafeSecretEquals(
  provided: string | null | undefined,
  expected: string | undefined
): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
