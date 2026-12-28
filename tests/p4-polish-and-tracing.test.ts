import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { isMissingColumnError, isMissingTableError } from '@/lib/supabase/errors';

const mockGetUser = vi.fn();
vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => ({
    auth: { getUser: mockGetUser },
  })),
}));

describe('P4 Polish, Schema Error Guards & Request Tracing', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    mockGetUser.mockResolvedValue({ data: { user: null } });
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('Supabase schema error classification', () => {
    it('distinguishes missing columns from missing tables even when table name appears in error message', () => {
      const missingColErr = {
        code: '42703',
        message: 'column photo_archive.is_bookmarked does not exist',
      };
      expect(isMissingColumnError(missingColErr)).toBe(true);
      expect(isMissingTableError(missingColErr, 'photo_archive')).toBe(false);

      const postgrestColErr = {
        code: 'PGRST204',
        message: "Could not find the 'is_bookmarked' column of 'photo_archive' in the schema cache",
      };
      expect(isMissingColumnError(postgrestColErr)).toBe(true);
      expect(isMissingTableError(postgrestColErr, 'photo_archive')).toBe(false);

      expect(
        isMissingTableError(
          { code: 'PGRST205', message: "Could not find the table 'public.photo_archive' in the schema cache" },
          'photo_archive'
        )
      ).toBe(true);
      expect(
        isMissingTableError(
          { code: '42P01', message: 'relation "public.photo_archive" does not exist' },
          'photo_archive'
        )
      ).toBe(true);
    });
  });

  describe('middleware x-request-id correlation', () => {
    it('preserves valid incoming x-request-id and replaces malformed ones on responses', async () => {
      const { middleware } = await import('@/middleware');

      const validReq = new NextRequest('https://app.example.com/pricing', {
        headers: { 'x-request-id': 'trace_abc-123456' },
      });
      const validRes = await middleware(validReq);
      expect(validRes.headers.get('x-request-id')).toBe('trace_abc-123456');

      const badReq = new NextRequest('https://app.example.com/api/token-stats', {
        headers: { 'x-request-id': 'bad/header value!' },
      });
      const badRes = await middleware(badReq);
      expect(badRes.status).toBe(401);
      const generatedId = badRes.headers.get('x-request-id');
      expect(generatedId).toBeTruthy();
      expect(generatedId).not.toBe('bad/header value!');
    });
  });
});
