import { NextRequest, NextResponse } from 'next/server';
import { createServerComponentClient } from '@/lib/supabase/server';
import { getRazorpay, RAZORPAY_PLANS } from '@/lib/razorpay';
import { logger } from '@/lib/logger';

export async function POST(req: NextRequest) {
  const requestId = req.headers.get('x-request-id') || undefined;
  try {
    const supabase = await createServerComponentClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { planType } = await req.json();

    if (planType !== 'pro' && planType !== 'agency') {
      return NextResponse.json({ error: 'Invalid plan type' }, { status: 400 });
    }

    const planId = RAZORPAY_PLANS[planType as keyof typeof RAZORPAY_PLANS];

    if (!planId || planId.includes('placeholder')) {
       logger.error('subscription.missing_plan_id', { requestId, planType });
       return NextResponse.json({ error: 'Configuration Error. Please contact support.' }, { status: 500 });
    }

    // Prevent creating duplicate Razorpay subscriptions if user already has an active one on this tier
    const { data: existingSub } = await (supabase as any)
      .from('subscriptions')
      .select('razorpay_subscription_id, plan_type, status')
      .eq('user_id', user.id)
      .maybeSingle();

    if (existingSub?.status === 'active' && existingSub?.plan_type === planType) {
      return NextResponse.json(
        { error: `You already have an active ${planType} subscription.` },
        { status: 409 }
      );
    }

    // 1. Create a Customer in Razorpay (optional but recommended)
    // We can skip this if we just want a standard subscription, 
    // but linking it helps track users in Razorpay dashboard.
    // For simplicity, we are directly creating a subscription here.
    
    // 2. Create the subscription
    const razorpay = getRazorpay();
    const subscription = await razorpay.subscriptions.create({
      plan_id: planId,
      customer_notify: 1, // Let Razorpay handle notifications
      total_count: 120, // Example: 10 years
      notes: {
        userId: user.id,
        planType: planType
      }
    });

    // We don't save the subscription to Supabase yet.
    // We will save it when the webhook fires 'subscription.activated' or 'subscription.created'

    return NextResponse.json({ 
      subscriptionId: subscription.id,
      keyId: process.env.RAZORPAY_KEY_ID
    });

  } catch (error: any) {
    logger.error('subscription.create_failed', { requestId, error });
    return NextResponse.json(
      { error: 'Subscription creation failed' },
      { status: 500 }
    );
  }
}
