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
    const { data: form, error: formError } = await (admin as any)
      .from("client_enquiry_forms")
      .select("id, title, description, status, expires_at, user_id")
      .eq("share_token", shareToken)
      .maybeSingle();

    if (formError || !form) {
      return NextResponse.json({ error: "Form not found." }, { status: 404 });
    }

    const supabase = await createServerComponentClient();
    const { data: { user } } = await supabase.auth.getUser();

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

    // Fetch agent branding info (safe subset)
    const [{ data: agentProfile }, { data: agencySettings }] = await Promise.all([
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

    let existingResponseId: string | null = null;
    if (user && !isAgentOwner) {
      const { data: existingResponse } = await (admin as any)
        .from("client_enquiry_responses")
        .select("id")
        .eq("form_id", form.id)
        .eq("client_user_id", user.id)
        .neq("status", "archived")
        .order("submitted_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      existingResponseId = existingResponse?.id || null;
    }

    const viewerRole = isAgentOwner ? "agent_owner" : user ? "client" : "anonymous";

    return NextResponse.json(
      {
        viewerRole,
        authenticated: Boolean(user),
        isFormActive,
        existingResponseId,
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
