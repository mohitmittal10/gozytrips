import { NextResponse } from "next/server";
import { createServerComponentClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

// POST /api/enquiry-forms/[formId]/responses/[responseId]/convert
// Agent converts a client response into a pre-filled itinerary (one-click flow)
export async function POST(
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

    // Verify form ownership
    const { data: form } = await (supabase as any)
      .from("client_enquiry_forms")
      .select("id")
      .eq("id", formId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!form) {
      return NextResponse.json({ error: "Form not found" }, { status: 404 });
    }

    // Verify response belongs to this form
    const { data: response } = await (supabase as any)
      .from("client_enquiry_responses")
      .select("id, status, viewed_at, converted_itinerary_id")
      .eq("id", responseId)
      .eq("form_id", formId)
      .maybeSingle();

    if (!response) {
      return NextResponse.json({ error: "Response not found" }, { status: 404 });
    }

    // If an itinerary was already generated & linked, open it directly
    if (response.converted_itinerary_id) {
      return NextResponse.json({
        success: true,
        redirect_url: `/the-lab?itineraryId=${response.converted_itinerary_id}`,
      });
    }

    // Mark pending enquiries as viewed; actual conversion happens when the agent confirms generation in The Lab
    if (response.status === "pending" || !response.viewed_at) {
      const admin = createAdminClient();
      await (admin as any)
        .from("client_enquiry_responses")
        .update({
          ...(response.status === "pending" ? { status: "viewed" } : {}),
          ...(response.viewed_at ? {} : { viewed_at: new Date().toISOString() }),
        })
        .eq("id", responseId);
    }

    // Return The Lab redirect URL with enquiry param (always opens prefilled form on 'new' tab)
    const labUrl = `/the-lab?enquiry=${responseId}`;
    return NextResponse.json({ success: true, redirect_url: labUrl });
  } catch (err: any) {
    console.error("[responses/convert POST]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
