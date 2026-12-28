import { NextResponse } from "next/server";
import { createServerComponentClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { updateItineraryStatus } from "@/services/itinerary/ItineraryService";
import {
  itineraryToLeadWorkflowStatus,
  leadWorkflowToItineraryStatus,
} from "@/services/itinerary/status-taxonomy";
import { sanitizeText } from "@/lib/security/input-sanitizer";
import { isSafeHttpOrRelativeUrl } from "@/lib/security/html-sanitizer";

// GET /api/enquiry-forms/[formId]/responses/[responseId]
// Used by the client dashboard to fetch their own submission data
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ formId: string; responseId: string }> }
) {
  try {
    const { formId, responseId } = await params;
    const supabase = await createServerComponentClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Agent can fetch any response on their form
    // Client can only fetch their own response
    const { data: response, error } = await (supabase as any)
      .from("client_enquiry_responses")
      .select(`
        *,
        client_enquiry_forms!inner(user_id, title, description, agent_brand_name:clients(name))
      `)
      .eq("id", responseId)
      .eq("form_id", formId)
      .maybeSingle();

    if (error || !response) {
      return NextResponse.json({ error: "Response not found" }, { status: 404 });
    }

    const isAgent = (response as any).client_enquiry_forms?.user_id === user.id;
    const isClient = response.client_user_id === user.id;

    if (!isAgent && !isClient) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    return NextResponse.json({ response });
  } catch (err: any) {
    console.error("[response GET single]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// PATCH /api/enquiry-forms/[formId]/responses/[responseId]
// Agent-only: update agent_note, itinerary_share_url, workflow_status
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ formId: string; responseId: string }> }
) {
  try {
    const { formId, responseId } = await params;
    const supabase = await createServerComponentClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Only agents can patch — verify form ownership
    const { data: form } = await (supabase as any)
      .from("client_enquiry_forms")
      .select("id")
      .eq("id", formId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!form) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const updates: Record<string, any> = {};

    if (body.status !== undefined) {
      const allowedStatus = ["pending", "viewed", "converted", "archived"];
      if (!allowedStatus.includes(body.status)) {
        return NextResponse.json({ error: "Invalid status" }, { status: 400 });
      }
      updates.status = body.status;
      if (body.status === "viewed") {
        updates.viewed_at = new Date().toISOString();
      }
    }
    if (body.agent_note !== undefined) {
      updates.agent_note = body.agent_note ? sanitizeText(String(body.agent_note), 2000) : null;
      updates.agent_note_updated_at = new Date().toISOString();
    }
    if (body.itinerary_share_url !== undefined) {
      const rawUrl = body.itinerary_share_url ? String(body.itinerary_share_url).trim() : "";
      if (rawUrl && !isSafeHttpOrRelativeUrl(rawUrl)) {
        return NextResponse.json({ error: "Share URL must be a valid http(s) URL or relative path" }, { status: 400 });
      }
      updates.itinerary_share_url = rawUrl || null;
    }
    if (body.workflow_status !== undefined) {
      const normalizedWf = itineraryToLeadWorkflowStatus(String(body.workflow_status));
      const allowed = [
        "submitted",
        "under_review",
        "itinerary_ready",
        "booked",
        "rejected",
        "completed",
      ];
      if (!normalizedWf || !allowed.includes(normalizedWf)) {
        return NextResponse.json({ error: "Invalid workflow_status" }, { status: 400 });
      }
      updates.workflow_status = normalizedWf;
    }

    const admin = createAdminClient();
    let linkedItineraryToSync: { id: string; status: string | null; client_id: string | null } | null = null;
    let existingResponseMeta: { client_id: string | null; workflow_status: string | null } | null = null;

    if (body.converted_itinerary_id !== undefined) {
      const { data: respRow } = await (admin as any)
        .from("client_enquiry_responses")
        .select("client_id, workflow_status")
        .eq("id", responseId)
        .eq("form_id", formId)
        .maybeSingle();
      existingResponseMeta = respRow || null;

      if (body.converted_itinerary_id) {
        const { data: ownedItin } = await supabase
          .from("itineraries")
          .select("id, status, client_id")
          .eq("id", body.converted_itinerary_id)
          .eq("user_id", user.id)
          .maybeSingle();
        if (!ownedItin) {
          return NextResponse.json({ error: "Itinerary not found" }, { status: 404 });
        }
        linkedItineraryToSync = ownedItin;

        // If linking an existing itinerary without explicitly overriding workflow_status,
        // keep both sides aligned immediately.
        if (updates.workflow_status === undefined) {
          const itinStatus = (ownedItin.status || "draft").toLowerCase();
          if (itinStatus !== "draft") {
            const mappedWf = itineraryToLeadWorkflowStatus(itinStatus);
            if (mappedWf) updates.workflow_status = mappedWf;
          } else if (existingResponseMeta?.workflow_status && existingResponseMeta.workflow_status !== "submitted") {
            // Preserve progressed lead stage and sync it down to the draft itinerary below
            updates.workflow_status = existingResponseMeta.workflow_status;
          }
        }
      }
      updates.converted_itinerary_id = body.converted_itinerary_id || null;
    }
    // Agent explicitly pushes itinerary to client dashboard
    if (body.itinerary_visible_to_client !== undefined) {
      updates.itinerary_visible_to_client = Boolean(body.itinerary_visible_to_client);
      if (body.itinerary_visible_to_client) {
        updates.itinerary_last_pushed_at = new Date().toISOString();
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
    }

    // Backfill itineraries.client_id when linking a client-less itinerary from Leads
    if (
      linkedItineraryToSync &&
      !linkedItineraryToSync.client_id &&
      existingResponseMeta?.client_id
    ) {
      await (admin as any)
        .from("itineraries")
        .update({ client_id: existingResponseMeta.client_id })
        .eq("id", linkedItineraryToSync.id)
        .eq("user_id", user.id);
    }

    const { data: updated, error: updateError } = await (admin as any)
      .from("client_enquiry_responses")
      .update(updates)
      .eq("id", responseId)
      .eq("form_id", formId)
      .select()
      .single();

    if (updateError || !updated) {
      if (updateError?.code === "23514") {
        return NextResponse.json(
          { error: "Database workflow_status constraint needs migration for Rejected/Completed." },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: "Update failed" }, { status: 500 });
    }

    // Synchronize status back to itineraries table if converted_itinerary_id exists
    if (updated.converted_itinerary_id && updates.workflow_status) {
      const itineraryStatus = leadWorkflowToItineraryStatus(updates.workflow_status);

      try {
        await updateItineraryStatus(updated.converted_itinerary_id, itineraryStatus, admin as any, user.id);
      } catch (err) {
        console.error("[response PATCH] Failed to update itinerary status:", err);
      }
    }

    return NextResponse.json({ response: updated });
  } catch (err: any) {
    console.error("[response PATCH]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
