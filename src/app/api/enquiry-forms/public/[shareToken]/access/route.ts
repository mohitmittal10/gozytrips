import { NextResponse } from "next/server";
import { createServerComponentClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// GET /api/enquiry-forms/public/[shareToken]/access
// Private, uncached endpoint that resolves the caller's role for a form link:
//  - "agent_owner": logged-in user owns the form (allowed even if draft/expired/archived)
//  - "client":      logged-in non-owner user (also returns their latest response id if any)
//  - "anonymous":   unauthenticated visitor
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ shareToken: string }> }
) {
  try {
    const { shareToken } = await params;
    if (!shareToken || shareToken.length < 10) {
      return NextResponse.json({ error: "Invalid form link." }, { status: 400 });
    }

    const admin = createAdminClient();
    const supabase = await createServerComponentClient();

    const [
      { data: form, error: formError },
      { data: { user } },
    ] = await Promise.all([
      (admin as any)
        .from("client_enquiry_forms")
        .select("id, title, description, status, expires_at, user_id")
        .eq("share_token", shareToken)
        .maybeSingle(),
      supabase.auth.getUser(),
    ]);

    if (formError || !form) {
      return NextResponse.json({ error: "Form not found." }, { status: 404 });
    }

    const isAgentOwner = Boolean(user && user.id === form.user_id);
    const isExpired = Boolean(form.expires_at && new Date(form.expires_at) < new Date());
    const isFormActive = form.status === "active" && !isExpired;

    // Non-owners cannot access inactive or expired forms
    if (!isAgentOwner) {
      if (form.status !== "active") {
        return NextResponse.json(
          { error: "This form is no longer active." },
          { status: 410, headers: { "Cache-Control": "private, no-store" } }
        );
      }
      if (isExpired) {
        return NextResponse.json(
          { error: "This form has expired." },
          { status: 410, headers: { "Cache-Control": "private, no-store" } }
        );
      }
    }

    const CLIENT_RESPONSE_FIELDS = `
      id, form_id, client_name, client_email, starting_location, destinations,
      ending_location, start_date, end_date, adult_pax, child_pax, infant_pax,
      trip_type, travel_methods, must_include, avoid, leisure_time, leisure_day,
      travel_time_preference, meal_plan, budget, currency, special_requests,
      submitted_at, agent_note, agent_note_updated_at, itinerary_share_url,
      workflow_status, converted_itinerary_id, itinerary_visible_to_client,
      itinerary_last_pushed_at
    `;

    // Fetch agent branding info + client response (if authenticated non-owner) in parallel
    const [{ data: agentProfile }, { data: agencySettings }, responseQuery] = await Promise.all([
      admin
        .from("user_profiles")
        .select("full_name, company_name, avatar_url")
        .eq("id", form.user_id)
        .maybeSingle(),
      admin
        .from("agency_settings")
        .select("brand_name")
        .eq("user_id", form.user_id)
        .maybeSingle(),
      user && !isAgentOwner
        ? (admin as any)
            .from("client_enquiry_responses")
            .select(CLIENT_RESPONSE_FIELDS)
            .eq("form_id", form.id)
            .eq("client_user_id", user.id)
            .neq("status", "archived")
            .order("submitted_at", { ascending: false })
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const publicMeta = {
      id: form.id,
      title: form.title,
      description: form.description,
      status: form.status,
      expires_at: form.expires_at,
      agent_brand_name:
        agencySettings?.brand_name ||
        agentProfile?.company_name ||
        agentProfile?.full_name ||
        "Your Travel Agent",
      agent_avatar_url: agentProfile?.avatar_url || null,
    };

    const existingResponse = responseQuery?.data || null;
    const existingResponseId: string | null = existingResponse?.id || null;

    const viewerRole = isAgentOwner ? "agent_owner" : user ? "client" : "anonymous";

    return NextResponse.json(
      {
        viewerRole,
        authenticated: Boolean(user),
        isFormActive,
        existingResponseId,
        existingResponse,
        form: publicMeta,
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (err: any) {
    console.error("[enquiry-forms/public/[shareToken]/access GET]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
