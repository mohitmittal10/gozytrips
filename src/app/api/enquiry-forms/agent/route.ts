import { NextResponse } from "next/server";
import { createServerComponentClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// GET /api/enquiry-forms/agent
// Consolidated agent endpoint for /leads: returns all agent forms, all non-archived
// client responses across those forms, unread message stats, Lab itineraries, and metrics.
export async function GET() {
  try {
    const supabase = await createServerComponentClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdminClient();

    // Parallel fetch: agent profile/settings, all forms, and Lab itineraries
    const [
      { data: agentProfile },
      { data: agencySettings },
      { data: formsRaw, error: formsError },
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
        .from("client_enquiry_forms")
        .select(`
          id, user_id, client_id, title, description, share_token, status, expires_at, created_at, updated_at,
          clients(name)
        `)
        .eq("user_id", user.id)
        .neq("status", "archived")
        .order("created_at", { ascending: false }),
      admin
        .from("itineraries")
        .select("id, title, destinations, start_date, end_date, status, client_price, currency, share_token, share_enabled, updated_at")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false })
        .limit(50),
    ]);

    if (formsError) throw formsError;

    const formsList = formsRaw || [];
    const formMap = new Map<string, any>();
    for (const f of formsList) {
      formMap.set(f.id, f);
    }

    const formIds = formsList.map((f: any) => f.id);
    let responses: any[] = [];

    if (formIds.length > 0) {
      const { data: responsesRaw, error: responsesError } = await (admin as any)
        .from("client_enquiry_responses")
        .select("*")
        .in("form_id", formIds)
        .neq("status", "archived")
        .order("submitted_at", { ascending: false });

      if (responsesError) throw responsesError;
      responses = responsesRaw || [];
    }

    const labItineraries = labItinerariesRaw || [];
    const itineraryMap = new Map<string, any>();
    for (const it of labItineraries) {
      itineraryMap.set(it.id, it);
    }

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

    // Aggregate message stats & form response counts
    const responseIds = responses.map((r: any) => r.id);
    const messageStats = new Map<
      string,
      { unread: number; total: number; lastAt: string | null; lastPreview: string | null }
    >();
    const formResponseCounts = new Map<string, number>();

    for (const r of responses) {
      formResponseCounts.set(r.form_id, (formResponseCounts.get(r.form_id) || 0) + 1);
    }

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

    const enrichedForms = formsList.map((f: any) => ({
      ...f,
      client_name: f.clients?.name ?? null,
      clients: undefined,
      response_count: formResponseCounts.get(f.id) || 0,
    }));

    const enrichedResponses = responses.map((r: any) => {
      const msgStat = messageStats.get(r.id);
      const linkedItin = r.converted_itinerary_id
        ? itineraryMap.get(r.converted_itinerary_id) || null
        : null;
      const parentForm = formMap.get(r.form_id);
      return {
        ...r,
        form_title: parentForm?.title || "Enquiry Form",
        form_share_token: parentForm?.share_token || null,
        unread_messages_count: msgStat?.unread || 0,
        total_messages_count: msgStat?.total || 0,
        last_message_at: msgStat?.lastAt || null,
        last_message_preview: msgStat?.lastPreview || null,
        linked_itinerary: linkedItin,
      };
    });

    // Compute aggregate metrics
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
        forms: enrichedForms,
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
    console.error("[enquiry-forms/agent GET]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
