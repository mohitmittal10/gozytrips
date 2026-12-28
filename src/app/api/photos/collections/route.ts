import { NextResponse } from "next/server";
import { createServerComponentClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingTableError } from "@/lib/supabase/errors";

export interface PhotoCollectionItem {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/photos/collections
 * Lists all user-created photo categories/collections.
 */
export async function GET() {
  try {
    const supabase = await createServerComponentClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({
        collections: [],
        tableReady: true,
        userId: null,
      });
    }

    const admin = createAdminClient();
    const { data, error } = await (admin as any)
      .from("photo_collections")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      if (isMissingTableError(error, "photo_collections")) {
        return NextResponse.json({
          collections: [],
          tableReady: false,
          userId: user.id,
        });
      }
      console.error("[GET /api/photos/collections] Query error:", error);
      return NextResponse.json({
        collections: [],
        error: "Failed to load collections",
        tableReady: false,
        userId: user.id,
      });
    }

    return NextResponse.json({
      collections: data || [],
      tableReady: true,
      userId: user.id,
    });
  } catch (err: any) {
    console.error("[GET /api/photos/collections] Unexpected error:", err);
    return NextResponse.json({
      collections: [],
      error: "Failed to load collections",
      tableReady: false,
    });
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
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized: You must be logged in to create a category." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const name = typeof body?.name === "string" ? body.name.trim() : "";

    if (!name) {
      return NextResponse.json(
        { error: "Category name is required." },
        { status: 400 }
      );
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
      .upsert({ user_id: user.id, name }, { onConflict: "user_id,name" })
      .select("*")
      .single();

    if (error) {
      if (isMissingTableError(error, "photo_collections")) {
        return NextResponse.json(
          {
            error:
              "Database table photo_collections does not exist yet. Run the photo collections SQL migration in Supabase.",
            pendingMigration: true,
          },
          { status: 503 }
        );
      }
      console.error("[POST /api/photos/collections] Upsert error:", error);
      return NextResponse.json({ error: "Failed to create category" }, { status: 500 });
    }

    return NextResponse.json({ collection: data });
  } catch (err: any) {
    console.error("[POST /api/photos/collections] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to create category" },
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
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json(
        { error: "Collection id is required." },
        { status: 400 }
      );
    }

    if (!UUID_RE.test(id)) {
      return NextResponse.json(
        { error: "Invalid collection id." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    // Prefer single-transaction atomic RPC when available
    if (typeof (admin as any).rpc === "function") {
      const { error: rpcErr } = await (admin as any).rpc(
        "delete_photo_collection_atomic",
        { target_collection_id: id, target_user_id: user.id }
      );
      if (!rpcErr) {
        return NextResponse.json({ success: true });
      }
      const isMissingRpc =
        rpcErr.code === "PGRST202" ||
        rpcErr.code === "42883" ||
        (typeof rpcErr.message === "string" && rpcErr.message.includes("delete_photo_collection_atomic"));
      if (!isMissingRpc) {
        if (isMissingTableError(rpcErr, "photo_collections")) {
          return NextResponse.json(
            {
              error:
                "Database table photo_collections does not exist yet. Run the photo collections SQL migration in Supabase.",
              pendingMigration: true,
            },
            { status: 503 }
          );
        }
        console.error("[DELETE /api/photos/collections] RPC error:", rpcErr);
        return NextResponse.json({ error: "Failed to delete category" }, { status: 500 });
      }
    }

    // Fallback when migration RPC is not yet applied
    const { data: affectedPhotos } = await (admin as any)
      .from("photo_archive")
      .select("id, metadata")
      .eq("user_id", user.id)
      .eq("collection_id", id);

    if (Array.isArray(affectedPhotos) && affectedPhotos.length > 0) {
      await Promise.all(
        affectedPhotos.map((row: any) =>
          (admin as any)
            .from("photo_archive")
            .update({
              collection_id: null,
              metadata: {
                ...(row.metadata || {}),
                collection_id: null,
                collection_name: null,
              },
              updated_at: new Date().toISOString(),
            })
            .eq("id", row.id)
            .eq("user_id", user.id)
        )
      );
    }

    const { error } = await (admin as any)
      .from("photo_collections")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      if (isMissingTableError(error, "photo_collections")) {
        return NextResponse.json(
          {
            error:
              "Database table photo_collections does not exist yet. Run the photo collections SQL migration in Supabase.",
            pendingMigration: true,
          },
          { status: 503 }
        );
      }
      console.error("[DELETE /api/photos/collections] Delete error:", error);
      return NextResponse.json({ error: "Failed to delete category" }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("[DELETE /api/photos/collections] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to delete category" },
      { status: 500 }
    );
  }
}
