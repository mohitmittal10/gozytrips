import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import crypto from 'crypto';
import { sanitizeRichHtml, isSafeHttpOrRelativeUrl } from '@/lib/security/html-sanitizer';
import { authorizeCron, timingSafeSecretEquals } from '@/lib/security/cron-auth';

// Hoisted mocks for route handler tests
const { mockGetUser, mockUpload, mockGetPublicUrl, mockUpsert, mockUpdateEq, mockUpdateArgs } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockUpload: vi.fn(),
  mockGetPublicUrl: vi.fn(),
  mockUpsert: vi.fn(),
  mockUpdateEq: vi.fn(),
  mockUpdateArgs: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerComponentClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
  })),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => ({
    storage: {
      from: () => ({
        upload: mockUpload,
        getPublicUrl: mockGetPublicUrl,
      }),
    },
    from: () => ({
      upsert: mockUpsert,
      update: (payload: unknown) => {
        mockUpdateArgs(payload);
        return { eq: mockUpdateEq };
      },
    }),
  })),
}));

vi.mock('@/lib/security/rate-limiter', () => {
  class RateLimitError extends Error {
    retryAfterSeconds = 60;
  }
  return {
    RateLimitError,
    checkRateLimit: vi.fn(async () => ({ allowed: true })),
  };
});

describe('P0 Security Hardening', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('HTML & URL sanitization', () => {
    it('strips scripts, SVG/img event handlers, and javascript: URIs while keeping safe formatting', () => {
      const dirty =
        '<p>Hello <b>World</b></p>' +
        '<script>alert(1)</script>' +
        '<img src="x" onerror="alert(2)">' +
        '<svg onload="alert(3)"></svg>' +
        '<span onclick="alert(4)" style="color: red; background-image: url(javascript:alert(5))">Styled</span>' +
        '<a href="javascript:alert(6)">Bad Link</a>' +
        '<a href="https://example.com/trip">Good Link</a>';

      const clean = sanitizeRichHtml(dirty);
      expect(clean).not.toMatch(/<script/i);
      expect(clean).not.toMatch(/<img/i);
      expect(clean).not.toMatch(/<svg/i);
      expect(clean).not.toMatch(/onerror/i);
      expect(clean).not.toMatch(/onload/i);
      expect(clean).not.toMatch(/onclick/i);
      expect(clean).not.toMatch(/javascript:/i);
      expect(clean).toContain('<b>World</b>');
      expect(clean).toContain('href="https://example.com/trip"');
    });

    it('rejects javascript:, data:, protocol-relative //, and control characters in URLs', () => {
      expect(isSafeHttpOrRelativeUrl('https://gozytrips.com/invoice/abc')).toBe(true);
      expect(isSafeHttpOrRelativeUrl('/invoice/abc')).toBe(true);
      expect(isSafeHttpOrRelativeUrl('javascript:alert(1)')).toBe(false);
      expect(isSafeHttpOrRelativeUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
      expect(isSafeHttpOrRelativeUrl('//evil.com/phish')).toBe(false);
      expect(isSafeHttpOrRelativeUrl('https://example.com\n')).toBe(false);
    });
  });

  describe('Cron & secret helpers', () => {
    it('only accepts matching header secrets and rejects unset secrets', () => {
      expect(authorizeCron({ headers: new Headers({ authorization: 'Bearer abc' }) }, undefined)).toBe(false);
      expect(authorizeCron({ headers: new Headers({ authorization: 'Bearer abc' }) }, 'abc')).toBe(true);
      expect(authorizeCron({ headers: new Headers({ 'x-cron-secret': 'abc' }) }, 'abc')).toBe(true);
      expect(authorizeCron({ headers: new Headers() }, 'abc')).toBe(false);
      expect(timingSafeSecretEquals('secret', 'secret')).toBe(true);
      expect(timingSafeSecretEquals('secret', 'differ')).toBe(false);
    });
  });

  describe('POST /api/itineraries/upload-photo magic-byte & extension hardening', () => {
    it('rejects image/svg+xml and spoofed PNG payloads, accepts valid PNG with safe extension', async () => {
      const { POST } = await import('@/app/api/itineraries/upload-photo/route');
      mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } }, error: null });

      // 1. Reject SVG
      const svgForm = new FormData();
      svgForm.append('file', new File(['<svg onload="alert(1)"/>'], 'xss.svg', { type: 'image/svg+xml' }));
      const svgRes = await POST(new Request('http://localhost/api/itineraries/upload-photo', { method: 'POST', body: svgForm }));
      expect(svgRes.status).toBe(400);

      // 2. Reject HTML disguised as image/png
      const spoofForm = new FormData();
      spoofForm.append('file', new File(['<html><body>xss</body></html>'], 'evil.html', { type: 'image/png' }));
      const spoofRes = await POST(new Request('http://localhost/api/itineraries/upload-photo', { method: 'POST', body: spoofForm }));
      expect(spoofRes.status).toBe(400);

      // 3. Accept real PNG magic bytes and force .png extension (ignoring .html suffix)
      const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
      mockUpload.mockResolvedValue({ error: null });
      mockGetPublicUrl.mockReturnValue({ data: { publicUrl: 'https://cdn.example/user-123/photo.png' } });
      mockUpsert.mockResolvedValue({ error: null });

      const validForm = new FormData();
      validForm.append('file', new File([pngBytes], 'photo.html', { type: 'image/png' }));
      const okRes = await POST(new Request('http://localhost/api/itineraries/upload-photo', { method: 'POST', body: validForm }));
      expect(okRes.status).toBe(200);
      expect(mockUpload).toHaveBeenCalledTimes(1);
      const uploadedPath = mockUpload.mock.calls[0][0] as string;
      expect(uploadedPath.startsWith('user-123/')).toBe(true);
      expect(uploadedPath.endsWith('.png')).toBe(true);
    });
  });

  describe('GET /api/token-stats authorization', () => {
    it('rejects client users and requires admin in production', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('TOKEN_TRACKER_SECRET', 'tracker-secret');
      const { GET } = await import('@/app/api/token-stats/route');
      const { NextRequest } = await import('next/server');

      // Client user blocked
      mockGetUser.mockResolvedValue({
        data: { user: { id: 'c1', email: 'client@example.com', app_metadata: { role: 'client' }, user_metadata: {} } },
      });
      const clientRes = await GET(new NextRequest('http://localhost/api/token-stats'));
      expect(clientRes.status).toBe(401);

      // Non-admin agent blocked in production
      mockGetUser.mockResolvedValue({
        data: { user: { id: 'a1', email: 'agent@example.com', app_metadata: {}, user_metadata: {} } },
      });
      const agentRes = await GET(new NextRequest('http://localhost/api/token-stats'));
      expect(agentRes.status).toBe(401);

      // Admin allowed
      mockGetUser.mockResolvedValue({
        data: { user: { id: 'adm1', email: 'admin@example.com', app_metadata: { role: 'admin' }, user_metadata: {} } },
      });
      const adminRes = await GET(new NextRequest('http://localhost/api/token-stats?daysBack=-5'));
      expect(adminRes.status).toBe(200);
    });
  });

  describe('POST /api/webhooks/razorpay plan & status verification', () => {
    it('rejects mismatched plan_id and only upgrades profile on active status', async () => {
      vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', 'whsec_test');
      vi.stubEnv('RAZORPAY_PLAN_ID_PRO', 'plan_pro_real');
      vi.stubEnv('RAZORPAY_PLAN_ID_AGENCY', 'plan_agency_real');

      const { POST } = await import('@/app/api/webhooks/razorpay/route');
      const { NextRequest } = await import('next/server');

      const sign = (body: string) =>
        crypto.createHmac('sha256', 'whsec_test').update(body).digest('hex');

      // Pre-capture 'authenticated' should NOT grant paid plan_type on user_profiles
      mockUpsert.mockResolvedValue({ error: null });
      mockUpdateEq.mockResolvedValue({ error: null });

      const authBody = JSON.stringify({
        event: 'subscription.authenticated',
        payload: {
          subscription: {
            entity: {
              id: 'sub_1',
              customer_id: 'cust_1',
              plan_id: 'plan_pro_real',
              status: 'authenticated',
              notes: { userId: 'u-1', planType: 'pro' },
            },
          },
        },
      });

      const res = await POST(
        new NextRequest('http://localhost/api/webhooks/razorpay', {
          method: 'POST',
          headers: { 'x-razorpay-signature': sign(authBody) },
          body: authBody,
        })
      );
      expect(res.status).toBe(200);
      expect(mockUpdateEq).toHaveBeenCalledTimes(1);
      expect(mockUpdateArgs).toHaveBeenCalledWith(expect.objectContaining({ plan_type: 'starter' }));

      // Spoofed plan_id rejected with 400
      const spoofBody = JSON.stringify({
        event: 'subscription.activated',
        payload: {
          subscription: {
            entity: {
              id: 'sub_2',
              customer_id: 'cust_1',
              plan_id: 'plan_fake',
              status: 'active',
              notes: { userId: 'u-1', planType: 'agency' },
            },
          },
        },
      });

      const spoofRes = await POST(
        new NextRequest('http://localhost/api/webhooks/razorpay', {
          method: 'POST',
          headers: { 'x-razorpay-signature': sign(spoofBody) },
          body: spoofBody,
        })
      );
      expect(spoofRes.status).toBe(400);
    });
  });
});
