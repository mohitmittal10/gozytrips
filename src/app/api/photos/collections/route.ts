import { NextResponse } from "next/server";
import { createServerComponentClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export interface PhotoCollectionItem {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
}

/**
 * GET /api/photos/collections
 * Lists all user-created photo categories/collections.
 */
export async function GET() {
  try {
    const supabase = await createServerComponentClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ collections: [], tableReady: true });
    }

    const admin = createAdminClient();
    const { data, error } = await (admin as any)
      .from("photo_collections")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      if (error.code === "PGRST205" || error.message?.includes("photo_collections")) {
        return NextResponse.json({ collections: [], tableReady: false });
      }
      console.error("[GET /api/photos/collections] Query error:", error);
      return NextResponse.json({ collections: [], error: error.message, tableReady: false });
    }

    return NextResponse.json({ collections: data || [], tableReady: true });
  } catch (err: any) {
    console.error("[GET /api/photos/collections] Unexpected error:", err);
    return NextResponse.json({ collections: [], error: err.message, tableReady: false });
  }
}

/**
 * POST /api/photos/collections
 * Creates a new user photo collection/category.
 * Body: { name: string }
 */
export async function POST(request: Request) {
  try {
    const supabase = await createServerComponentClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized: You must be logged in to create a category." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const name = typeof body?.name === "string" ? body.name.trim() : "";

    if (!name) {
      return NextResponse.json({ error: "Category name is required." }, { status: 400 });
    }

    if (name.length > 60) {
      return NextResponse.json(
        { error: "Category name must be 60 characters or fewer." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { data, error } = await (admin as any)
      .from("photo_collections")
      .upsert(
        { user_id: user.id, name },
        { onConflict: "user_id,name" }
      )
      .select("*")
      .single();

    if (error) {
      if (error.code === "PGRST205" || error.message?.includes("photo_collections")) {
        return NextResponse.json({
          collection: {
            id: `local-col-${Date.now()}`,
            user_id: user.id,
            name,
            created_at: new Date().toISOString(),
          },
          pendingMigration: true,
        });
      }
      console.error("[POST /api/photos/collections] Upsert error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ collection: data });
  } catch (err: any) {
    console.error("[POST /api/photos/collections] Unexpected error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to create category" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/photos/collections?id=<uuid>
 * Deletes a user-created collection (photos remain in the archive).
 */
export async function DELETE(request: Request) {
  try {
    const supabase = await createServerComponentClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json({ error: "Collection id is required." }, { status: 400 });
    }

    const admin = createAdminClient();
    const { error } = await (admin as any)
      .from("photo_collections")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      if (error.code === "PGRST205" || error.message?.includes("photo_collections")) {
        return NextResponse.json({ success: true, pendingMigration: true });
      }
      console.error("[DELETE /api/photos/collections] Delete error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("[DELETE /api/photos/collections] Unexpected error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to delete category" },
      { status: 500 }
    );
  }
}
