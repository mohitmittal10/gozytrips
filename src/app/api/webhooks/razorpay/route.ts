import { NextRequest, NextResponse } from 'next/server';
import { verifyRazorpaySignature } from '@/lib/razorpay';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';

// Razorpay sends webhooks as POST requests
export async function POST(req: NextRequest) {
  const requestId = req.headers.get('x-request-id') || undefined;
  try {
    const bodyText = await req.text();
    const signature = req.headers.get('x-razorpay-signature');

    if (!signature) {
      return NextResponse.json({ error: 'Missing signature' }, { status: 400 });
    }

    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) {
      logger.error('razorpay_webhook.missing_secret', { requestId });
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }

    const isValid = verifyRazorpaySignature(bodyText, signature, secret);
    if (!isValid) {
      logger.warn('razorpay_webhook.invalid_signature', { requestId });
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }

    const payload = JSON.parse(bodyText);
    const event = payload.event;
    const eventId = req.headers.get('x-razorpay-event-id')?.trim() || null;
    const eventCreatedAt =
      typeof payload.created_at === 'number' && Number.isFinite(payload.created_at)
        ? payload.created_at
        : null;
    
    // We only care about subscription events
    if (event.startsWith('subscription.')) {
      const subscription = payload.payload.subscription.entity;
      
      const adminClient = createAdminClient();
      const userId = subscription.notes?.userId;
      if (!userId) {
        logger.warn('razorpay_webhook.missing_user_id', {
          requestId,
          subscriptionId: subscription.id,
          event,
        });
        return NextResponse.json({ received: true, note: 'No userId attached' });
      }

      // Deduplicate replayed webhook deliveries when event ID is provided
      const eventTable = adminClient.from('razorpay_webhook_events' as any) as any;
      if (eventId && typeof eventTable?.insert === 'function') {
        const { error: dedupError } = await eventTable.insert({
          event_id: eventId,
          event_type: event,
          subscription_id: subscription.id,
          payload_created_at: eventCreatedAt,
        });
        if (dedupError?.code === '23505') {
          return NextResponse.json({ received: true, deduplicated: true });
        }
      }

      // Guard against out-of-order webhook delivery overwriting newer subscription state
      const subTable = adminClient.from('subscriptions' as any) as any;
      if (eventCreatedAt !== null && typeof subTable?.select === 'function') {
        const { data: existingSub } = await subTable
          .select('last_event_created_at')
          .eq('user_id', userId)
          .maybeSingle();
        if (
          typeof existingSub?.last_event_created_at === 'number' &&
          eventCreatedAt < existingSub.last_event_created_at
        ) {
          return NextResponse.json({ received: true, stale: true });
        }
      }

      // Resolve plan tier from verified Razorpay plan_id first (fallback to notes only if plan envs match)
      const proPlanId = process.env.RAZORPAY_PLAN_ID_PRO;
      const agencyPlanId = process.env.RAZORPAY_PLAN_ID_AGENCY;
      let planType: 'starter' | 'pro' | 'agency' = 'starter';
      if (subscription.plan_id && subscription.plan_id === agencyPlanId) {
        planType = 'agency';
      } else if (subscription.plan_id && subscription.plan_id === proPlanId) {
        planType = 'pro';
      } else if (
        !proPlanId &&
        !agencyPlanId &&
        (subscription.notes?.planType === 'pro' || subscription.notes?.planType === 'agency')
      ) {
        planType = subscription.notes.planType;
      } else if (subscription.notes?.planType && (proPlanId || agencyPlanId)) {
        logger.warn('razorpay_webhook.unrecognized_plan', {
          requestId,
          userId,
          planId: subscription.plan_id,
        });
        return NextResponse.json({ error: 'Unrecognized subscription plan' }, { status: 400 });
      }

      // Map Razorpay status to our enum
      let status = subscription.status;
      if (['completed', 'expired'].includes(status)) {
        status = 'cancelled';
      }

      // Upsert the subscription
      const { error } = await adminClient
        .from('subscriptions' as any)
        .upsert(
          {
            user_id: userId,
            razorpay_subscription_id: subscription.id,
            razorpay_customer_id: subscription.customer_id,
            plan_type: planType,
            status: status,
            current_period_start: subscription.current_start ? new Date(subscription.current_start * 1000).toISOString() : null,
            current_period_end: subscription.current_end ? new Date(subscription.current_end * 1000).toISOString() : null,
            ...(eventCreatedAt !== null ? { last_event_created_at: eventCreatedAt } : {}),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );

      if (error) {
        logger.error('razorpay_webhook.subscription_upsert_failed', {
          requestId,
          userId,
          error,
        });
        return NextResponse.json({ error: 'Database update failed' }, { status: 500 });
      }

      // Grant paid plan_type only when subscription is active (payment captured)
      const effectivePlan = status === 'active' ? planType : 'starter';
      const { error: profileError } = await adminClient
        .from('user_profiles')
        .update({ plan_type: effectivePlan as any, updated_at: new Date().toISOString() })
        .eq('id', userId);

      if (profileError) {
        logger.error('razorpay_webhook.profile_sync_failed', {
          requestId,
          userId,
          error: profileError,
        });
        return NextResponse.json({ error: 'Profile synchronization failed' }, { status: 500 });
      }
    }

    return NextResponse.json({ received: true });
  } catch (error: any) {
    logger.error('razorpay_webhook.unexpected_error', { requestId, error });
    return NextResponse.json(
      { error: 'Webhook handler failed' },
      { status: 500 }
    );
  }
}
