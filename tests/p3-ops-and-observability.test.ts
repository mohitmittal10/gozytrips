import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { logger } from '@/lib/logger';

const mockAdminFrom = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => ({
    from: mockAdminFrom,
  })),
}));

const mockServerGetUser = vi.fn();
const mockProfileSelectSingle = vi.fn();
const mockProfileUpdateEq = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createServerComponentClient: vi.fn(async () => ({
    auth: { getUser: mockServerGetUser },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: mockProfileSelectSingle,
        })),
      })),
      update: vi.fn((payload: Record<string, unknown>) => ({
        eq: (...args: unknown[]) => mockProfileUpdateEq(payload, ...args),
      })),
    })),
  })),
}));

const mockRefreshAccessToken = vi.fn();
const mockSetCredentials = vi.fn();
vi.mock('googleapis', () => ({
  google: {
    auth: {
      OAuth2: class MockOAuth2 {
        setCredentials = mockSetCredentials;
        refreshAccessToken = mockRefreshAccessToken;
      },
    },
  },
}));

describe('P3 Observability & Ops', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('logger redaction', () => {
    it('redacts sensitive keys recursively while preserving safe metadata', () => {
      const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

      logger.info('auth.check', {
        userId: 'user-123',
        google_refresh_token: '1//secret-refresh',
        nested: {
          authorization: 'Bearer abc',
          api_key: 'AIzaSecret',
          safeFlag: true,
        },
      });

      expect(logSpy).toHaveBeenCalledTimes(1);
      const parsed = JSON.parse(String(logSpy.mock.calls[0][0]));
      expect(parsed.level).toBe('info');
      expect(parsed.event).toBe('auth.check');
      expect(parsed.userId).toBe('user-123');
      expect(parsed.google_refresh_token).toBe('[REDACTED]');
      expect(parsed.nested.authorization).toBe('[REDACTED]');
      expect(parsed.nested.api_key).toBe('[REDACTED]');
      expect(parsed.nested.safeFlag).toBe(true);
    });
  });

  describe('GET /api/health', () => {
    it('returns 503 when Supabase environment variables are missing', async () => {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;

      const { GET } = await import('@/app/api/health/route');
      const res = await GET();
      const body = await res.json();

      expect(res.status).toBe(503);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(body.status).toBe('degraded');
      expect(body.checks.db).toBe('unconfigured');
    });

    it('returns 200 when database probe succeeds', async () => {
      process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test';

      mockAdminFrom.mockReturnValue({
        select: () => ({
          limit: vi.fn().mockResolvedValue({ error: null }),
        }),
      });

      const { GET } = await import('@/app/api/health/route');
      const res = await GET();
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.status).toBe('ok');
      expect(body.checks.db).toBe('ok');
      expect(typeof body.latencyMs).toBe('number');
    });

    it('returns 503 when database probe errors', async () => {
      process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test';

      mockAdminFrom.mockReturnValue({
        select: () => ({
          limit: vi.fn().mockResolvedValue({ error: { code: 'PGRST000', message: 'db down' } }),
        }),
      });

      const { GET } = await import('@/app/api/health/route');
      const res = await GET();
      const body = await res.json();

      expect(res.status).toBe(503);
      expect(body.status).toBe('degraded');
      expect(body.checks.db).toBe('error');
    });
  });

  describe('GET /api/google/token lifecycle', () => {
    it('clears revoked refresh token and returns 401 reconnectRequired on invalid_grant', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      mockServerGetUser.mockResolvedValue({ data: { user: { id: 'u-1' } } });
      mockProfileSelectSingle.mockResolvedValue({ data: { google_refresh_token: 'revoked-token' } });
      mockProfileUpdateEq.mockResolvedValue({ error: null });
      mockRefreshAccessToken.mockRejectedValue(new Error('invalid_grant: Token has been expired or revoked.'));

      const { GET } = await import('@/app/api/google/token/route');
      const res = await GET(new Request('https://app.example.com/api/google/token'));
      const body = await res.json();

      expect(res.status).toBe(401);
      expect(body.reconnectRequired).toBe(true);
      expect(mockProfileUpdateEq).toHaveBeenCalledWith({ google_refresh_token: null }, 'id', 'u-1');
    });

    it('persists rotated refresh token when Google returns a new one', async () => {
      mockServerGetUser.mockResolvedValue({ data: { user: { id: 'u-2' } } });
      mockProfileSelectSingle.mockResolvedValue({ data: { google_refresh_token: 'old-refresh' } });
      mockProfileUpdateEq.mockResolvedValue({ error: null });
      mockRefreshAccessToken.mockResolvedValue({
        credentials: { access_token: 'new-access', refresh_token: 'rotated-refresh' },
      });

      const { GET } = await import('@/app/api/google/token/route');
      const res = await GET(new Request('https://app.example.com/api/google/token'));
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.access_token).toBe('new-access');
      expect(mockProfileUpdateEq).toHaveBeenCalledWith(
        { google_refresh_token: 'rotated-refresh' },
        'id',
        'u-2'
      );
    });
  });
});
