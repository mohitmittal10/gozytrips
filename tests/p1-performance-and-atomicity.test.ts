import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import crypto from 'crypto';

const {
  mockGetUser,
  mockSubSelect,
  mockRazorpayCreate,
  mockEventInsert,
  mockAdminSubSelect,
  mockAdminSubUpsert,
  mockAdminProfileUpdateEq,
} = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockSubSelect: vi.fn(),
  mockRazorpayCreate: vi.fn(),
  mockEventInsert: vi.fn(),
  mockAdminSubSelect: vi.fn(),
  mockAdminSubUpsert: vi.fn(),
  mockAdminProfileUpdateEq: vi.fn(),
}));

vi.mock('@/lib/supabase/client', () => ({
  createClient: vi.fn(() => ({})),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerComponentClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: mockSubSelect,
        }),
      }),
    }),
  })),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => ({
    from: (table: string) => {
      if (table === 'razorpay_webhook_events') {
        return { insert: mockEventInsert };
      }
      if (table === 'subscriptions') {
        return {
          select: () => ({ eq: () => ({ maybeSingle: mockAdminSubSelect }) }),
          upsert: mockAdminSubUpsert,
        };
      }
      return { update: () => ({ eq: mockAdminProfileUpdateEq }) };
    },
  })),
}));

vi.mock('@/lib/razorpay', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/razorpay')>();
  return {
    ...actual,
    getRazorpay: () => ({
      subscriptions: { create: mockRazorpayCreate },
    }),
  };
});

import { BackupService } from '@/services/backup/BackupService';
import { updateItineraryStatus } from '@/services/itinerary/ItineraryService';

describe('P1 Performance, Atomicity & Idempotency', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('BackupService.generateBackupData throws if any table query fails instead of producing partial backup', async () => {
    const fakeSupabase: any = {
      from: (table: string) => ({
        select: () => ({
          eq: async () =>
            table === 'itineraries'
              ? { data: null, error: { message: 'connection reset' } }
              : { data: [], error: null },
        }),
      }),
    };

    await expect(BackupService.generateBackupData(fakeSupabase, 'user-1')).rejects.toThrow(
      /Backup export failed for itineraries/
    );
  });

  it('ItineraryService.updateItineraryStatus uses update_itinerary_status_atomic RPC when available', async () => {
    const rpcMock = vi.fn(async () => ({ error: null }));
    const fakeSupabase: any = { rpc: rpcMock };

    await updateItineraryStatus('trip-1', 'booked', fakeSupabase, 'user-1', 'sent');

    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(rpcMock).toHaveBeenCalledWith('update_itinerary_status_atomic', {
      target_trip_id: 'trip-1',
      target_user_id: 'user-1',
      next_status: 'booked',
      next_workflow_status: 'booked',
      old_status_fallback: 'sent',
      event_notes: 'Status updated via centralized action',
    });
  });

  it('POST /api/subscriptions/create rejects duplicate active subscription on the same plan tier', async () => {
    vi.stubEnv('RAZORPAY_PLAN_ID_PRO', 'plan_pro_123');
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    mockSubSelect.mockResolvedValue({
      data: { razorpay_subscription_id: 'sub_active', plan_type: 'pro', status: 'active' },
      error: null,
    });

    const { POST } = await import('@/app/api/subscriptions/create/route');
    const { NextRequest } = await import('next/server');

    const res = await POST(
      new NextRequest('http://localhost/api/subscriptions/create', {
        method: 'POST',
        body: JSON.stringify({ planType: 'pro' }),
      })
    );

    expect(res.status).toBe(409);
    expect(mockRazorpayCreate).not.toHaveBeenCalled();
  });

  it('POST /api/webhooks/razorpay deduplicates replayed x-razorpay-event-id and skips stale events', async () => {
    vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', 'whsec_test');
    vi.stubEnv('RAZORPAY_PLAN_ID_PRO', 'plan_pro_real');

    const { POST } = await import('@/app/api/webhooks/razorpay/route');
    const { NextRequest } = await import('next/server');

    const payloadBody = JSON.stringify({
      event: 'subscription.activated',
      created_at: 1700000000,
      payload: {
        subscription: {
          entity: {
            id: 'sub_1',
            customer_id: 'cust_1',
            plan_id: 'plan_pro_real',
            status: 'active',
            notes: { userId: 'u-1', planType: 'pro' },
          },
        },
      },
    });
    const sig = crypto.createHmac('sha256', 'whsec_test').update(payloadBody).digest('hex');

    // 1. Duplicate event ID -> 200 deduplicated without touching subscriptions
    mockEventInsert.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } });
    const dupRes = await POST(
      new NextRequest('http://localhost/api/webhooks/razorpay', {
        method: 'POST',
        headers: {
          'x-razorpay-signature': sig,
          'x-razorpay-event-id': 'evt_dup_1',
        },
        body: payloadBody,
      })
    );
    expect(dupRes.status).toBe(200);
    expect(await dupRes.json()).toEqual({ received: true, deduplicated: true });
    expect(mockAdminSubUpsert).not.toHaveBeenCalled();

    // 2. Out-of-order older event -> 200 stale without overwriting newer state
    mockEventInsert.mockResolvedValueOnce({ error: null });
    mockAdminSubSelect.mockResolvedValueOnce({ data: { last_event_created_at: 1700000500 } });
    const staleRes = await POST(
      new NextRequest('http://localhost/api/webhooks/razorpay', {
        method: 'POST',
        headers: {
          'x-razorpay-signature': sig,
          'x-razorpay-event-id': 'evt_old_2',
        },
        body: payloadBody,
      })
    );
    expect(staleRes.status).toBe(200);
    expect(await staleRes.json()).toEqual({ received: true, stale: true });
    expect(mockAdminSubUpsert).not.toHaveBeenCalled();
  });
});
