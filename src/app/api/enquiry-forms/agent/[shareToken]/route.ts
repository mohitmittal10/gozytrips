import { NextResponse } from "next/server";
import { createServerComponentClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// GET /api/enquiry-forms/agent/[shareToken]
// Agent-only endpoint: returns the complete form workspace payload when accessed via form link.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ shareToken: string }> }
) {
  try {
    const { shareToken } = await params;
    if (!shareToken || shareToken.length < 10) {
      return NextResponse.json({ error: "Invalid token" }, { status: 400 });
    }

    const supabase = await createServerComponentClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdminClient();

    // Fetch form and enforce strict ownership
    const { data: form, error: formError } = await (admin as any)
      .from("client_enquiry_forms")
      .select(`
        id, user_id, client_id, title, description, share_token, status, expires_at, created_at, updated_at,
        clients(name)
      `)
      .eq("share_token", shareToken)
      .maybeSingle();

    if (formError || !form) {
      return NextResponse.json({ error: "Form not found" }, { status: 404 });
    }

    if (form.user_id !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Parallel fetch: agent profile/settings, responses, and Lab itineraries
    const [
      { data: agentProfile },
      { data: agencySettings },
      { data: responsesRaw, error: responsesError },
      { data: labItinerariesRaw },
    ] = await Promise.all([
      admin
        .from("user_profiles")
        .select("full_name, company_name, avatar_url, business_email, business_phone")
        .eq("id", user.id)
        .maybeSingle(),
      admin
        .from("agency_settings")
        .select("brand_name, default_currency")
        .eq("user_id", user.id)
        .maybeSingle(),
      (admin as any)
        .from("client_enquiry_responses")
        .select("*")
        .eq("form_id", form.id)
        .neq("status", "archived")
        .order("submitted_at", { ascending: false }),
      admin
        .from("itineraries")
        .select("id, title, destinations, start_date, end_date, status, client_price, currency, share_token, share_enabled, updated_at")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false })
        .limit(50),
    ]);

    if (responsesError) throw responsesError;

    const responses = responsesRaw || [];
    const labItineraries = labItinerariesRaw || [];
    const itineraryMap = new Map<string, any>();
    for (const it of labItineraries) {
      itineraryMap.set(it.id, it);
    }

    // Check if any converted_itinerary_id wasn't in the top 50 recent itineraries
    const missingItineraryIds: string[] = Array.from(
      new Set<string>(
        responses
          .map((r: any) => r.converted_itinerary_id)
          .filter(
            (id: unknown): id is string =>
              typeof id === "string" && id.length > 0 && !itineraryMap.has(id)
          )
      )
    );

    if (missingItineraryIds.length > 0) {
      const { data: extraItins } = await admin
        .from("itineraries")
        .select("id, title, destinations, start_date, end_date, status, client_price, currency, share_token, share_enabled, updated_at")
        .eq("user_id", user.id)
        .in("id", missingItineraryIds);
      for (const it of extraItins || []) {
        itineraryMap.set(it.id, it);
      }
    }

    // Aggregate message stats per response in one query
    const responseIds = responses.map((r: any) => r.id);
    const messageStats = new Map<
      string,
      { unread: number; total: number; lastAt: string | null; lastPreview: string | null }
    >();

    if (responseIds.length > 0) {
      const { data: msgs } = await (admin as any)
        .from("client_messages")
        .select("response_id, sender_role, is_read, body, created_at")
        .in("response_id", responseIds)
        .order("created_at", { ascending: false });

      for (const m of msgs || []) {
        const current = messageStats.get(m.response_id) || {
          unread: 0,
          total: 0,
          lastAt: null,
          lastPreview: null,
        };
        current.total += 1;
        if (!m.is_read && m.sender_role === "client") {
          current.unread += 1;
        }
        if (!current.lastAt) {
          current.lastAt = m.created_at;
          current.lastPreview = m.body;
        }
        messageStats.set(m.response_id, current);
      }
    }

    const enrichedResponses = responses.map((r: any) => {
      const msgStat = messageStats.get(r.id);
      const linkedItin = r.converted_itinerary_id
        ? itineraryMap.get(r.converted_itinerary_id) || null
        : null;
      return {
        ...r,
        unread_messages_count: msgStat?.unread || 0,
        total_messages_count: msgStat?.total || 0,
        last_message_at: msgStat?.lastAt || null,
        last_message_preview: msgStat?.lastPreview || null,
        linked_itinerary: linkedItin,
      };
    });

    // Compute form metrics
    const pipelineValueByCurrency: Record<string, number> = {};
    let pendingCount = 0;
    let underReviewCount = 0;
    let itineraryReadyCount = 0;
    let bookedCount = 0;
    let convertedCount = 0;
    let unreadMessagesTotal = 0;

    for (const r of enrichedResponses) {
      const wf = r.workflow_status || "submitted";
      if (r.status === "pending") pendingCount += 1;
      if (wf === "under_review") underReviewCount += 1;
      if (wf === "itinerary_ready") itineraryReadyCount += 1;
      if (wf === "booked") bookedCount += 1;
      if (r.status === "converted" || r.converted_itinerary_id) convertedCount += 1;
      unreadMessagesTotal += r.unread_messages_count || 0;

      if (r.budget && Number(r.budget) > 0) {
        const cur = r.currency || agencySettings?.default_currency || "INR";
        pipelineValueByCurrency[cur] = (pipelineValueByCurrency[cur] || 0) + Number(r.budget);
      }
    }

    const totalResponses = enrichedResponses.length;
    const conversionRate =
      totalResponses > 0
        ? Math.round(((convertedCount + bookedCount) / totalResponses) * 100)
        : 0;

    return NextResponse.json(
      {
        form: {
          ...form,
          client_name: form.clients?.name ?? null,
          clients: undefined,
          response_count: totalResponses,
        },
        agent: {
          brand_name:
            agencySettings?.brand_name ||
            agentProfile?.company_name ||
            agentProfile?.full_name ||
            "Your Agency",
          full_name: agentProfile?.full_name || null,
          avatar_url: agentProfile?.avatar_url || null,
          email: agentProfile?.business_email || user.email || null,
          phone: agentProfile?.business_phone || null,
          default_currency: agencySettings?.default_currency || "INR",
        },
        responses: enrichedResponses,
        labItineraries: Array.from(itineraryMap.values()),
        metrics: {
          totalResponses,
          pendingCount,
          underReviewCount,
          itineraryReadyCount,
          bookedCount,
          convertedCount,
          unreadMessagesTotal,
          conversionRate,
          pipelineValueByCurrency,
        },
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err: any) {
    console.error("[enquiry-forms/agent/[shareToken] GET]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
