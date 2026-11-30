import { NextResponse } from "next/server";
import { createServerComponentClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export interface PhotoArchiveItem {
  id: string;
  user_id: string | null;
  url: string;
  title: string | null;
  destination: string | null;
  search_term: string | null;
  source: string;
  is_bookmarked?: boolean;
  collection_id?: string | null;
  metadata?: any;
  created_at: string;
}

/**
 * GET /api/photos
 * Retrieves photos from the user's photo archive / database.
 * Supports query params: ?q=query &destination=city &source=uploaded|generated &bookmarked=true &collectionId=uuid &sort=newest|score_desc|score_asc|destination &limit=100
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() || "";
    const destination = searchParams.get("destination")?.trim() || "";
    const source = searchParams.get("source")?.trim() || "";
    const bookmarkedOnly = searchParams.get("bookmarked") === "true";
    const collectionId = searchParams.get("collectionId")?.trim() || "";
    const sort = searchParams.get("sort")?.trim() || "newest";
    const limit = Math.min(Math.max(1, parseInt(searchParams.get("limit") || "100", 10)), 300);

    const supabase = await createServerComponentClient();
    const { data: { user } } = await supabase.auth.getUser();

    const admin = createAdminClient();
    let query = (admin as any)
      .from("photo_archive")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (user?.id) {
      // User's own photos + global/curated entries
      query = query.or(`user_id.eq.${user.id},user_id.is.null`);
    } else {
      // Guest: only global curated photos
      query = query.is("user_id", null);
    }

    if (source) {
      query = query.eq("source", source);
    }

    if (destination) {
      query = query.ilike("destination", `%${destination}%`);
    }

    if (q) {
      query = query.or(`title.ilike.%${q}%,search_term.ilike.%${q}%,destination.ilike.%${q}%`);
    }

    const { data, error } = await query;

    if (error) {
      // If table has not been created yet in Supabase, return graceful empty list
      if (error.code === "PGRST205" || error.message?.includes("photo_archive")) {
        return NextResponse.json({ photos: [], tableReady: false });
      }
      console.error("[GET /api/photos] Query error:", error);
      return NextResponse.json({ photos: [], error: error.message, tableReady: false });
    }

    let photos: PhotoArchiveItem[] = data || [];

    if (bookmarkedOnly) {
      photos = photos.filter((p) => Boolean(p.is_bookmarked ?? p.metadata?.is_bookmarked));
    }

    if (collectionId) {
      photos = photos.filter(
        (p) => (p.collection_id ?? p.metadata?.collection_id ?? null) === collectionId
      );
    }

    if (sort === "score_desc") {
      photos.sort(
        (a, b) => Number(b.metadata?.score ?? -1) - Number(a.metadata?.score ?? -1)
      );
    } else if (sort === "score_asc") {
      photos.sort(
        (a, b) => Number(a.metadata?.score ?? 999) - Number(b.metadata?.score ?? 999)
      );
    } else if (sort === "destination") {
      photos.sort((a, b) =>
        (a.destination || a.title || "").localeCompare(b.destination || b.title || "")
      );
    }

    return NextResponse.json({ photos, tableReady: true });
  } catch (err: any) {
    console.error("[GET /api/photos] Unexpected error:", err);
    return NextResponse.json({ photos: [], error: err.message, tableReady: false });
  }
}

/**
 * POST /api/photos
 * Saves generated or uploaded photo(s) to the photo archive database.
 * Body can be a single photo object or { photos: [...] }
 */
export async function POST(request: Request) {
  try {
    const supabase = await createServerComponentClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized: You must be logged in to save photos." }, { status: 401 });
    }

    const body = await request.json();
    const rawList = Array.isArray(body)
      ? body
      : Array.isArray(body?.photos)
      ? body.photos
      : [body];

    const validItems = rawList
      .filter((item: any) => item && typeof item.url === "string" && item.url.trim().length > 0)
      .map((item: any) => ({
        user_id: user.id,
        url: item.url.trim(),
        title: item.title?.trim() || item.searchTerm?.trim() || null,
        destination: item.destination?.trim() || null,
        search_term: item.searchTerm?.trim() || item.search_term?.trim() || null,
        source: item.source === "uploaded" ? "uploaded" : "generated",
        metadata: {
          ...(item.metadata || {}),
          ...(item.is_selected !== undefined ? { is_selected: !!item.is_selected } : {}),
          ...(item.day_index !== undefined ? { day_index: item.day_index } : {}),
          ...(item.trip_id !== undefined ? { trip_id: item.trip_id } : {}),
          ...(item.commons_title !== undefined ? { commonsTitle: item.commons_title } : {}),
        },
      }));

    if (validItems.length === 0) {
      return NextResponse.json({ success: true, count: 0 });
    }

    const admin = createAdminClient();
    const { data, error } = await (admin as any)
      .from("photo_archive")
      .upsert(validItems, { onConflict: "user_id,url", ignoreDuplicates: true })
      .select("id, url");

    if (error) {
      if (error.code === "PGRST205" || error.message?.includes("photo_archive")) {
        // Table not migrated yet; gracefully ack
        return NextResponse.json({ success: true, count: 0, pendingMigration: true });
      }
      console.error("[POST /api/photos] Upsert error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, count: data?.length || validItems.length });
  } catch (err: any) {
    console.error("[POST /api/photos] Unexpected error:", err);
    return NextResponse.json({ error: err.message || "Failed to save photos" }, { status: 500 });
  }
}

/**
 * PATCH /api/photos
 * Updates bookmark state or assigns a photo to a user-created collection/category.
 * Body: { url: string, is_bookmarked?: boolean, collection_id?: string | null, collection_name?: string | null }
 */
export async function PATCH(request: Request) {
  try {
    const supabase = await createServerComponentClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized: You must be logged in to save photos." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const url = typeof body?.url === "string" ? body.url.trim() : "";
    if (!url) {
      return NextResponse.json({ error: "Photo url is required." }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: existing, error: fetchErr } = await (admin as any)
      .from("photo_archive")
      .select("id, metadata, is_bookmarked, collection_id")
      .eq("user_id", user.id)
      .eq("url", url)
      .maybeSingle();

    if (fetchErr && fetchErr.code !== "42703" && fetchErr.code !== "PGRST204") {
      if (fetchErr.code === "PGRST205" || fetchErr.message?.includes("photo_archive")) {
        return NextResponse.json({ success: true, pendingMigration: true });
      }
    }

    const nextBookmarked =
      body.is_bookmarked !== undefined
        ? Boolean(body.is_bookmarked)
        : Boolean(existing?.is_bookmarked ?? existing?.metadata?.is_bookmarked);
    const nextCollectionId =
      body.collection_id !== undefined
        ? body.collection_id
        : (existing?.collection_id ?? existing?.metadata?.collection_id ?? null);

    const nextMetadata = {
      ...(existing?.metadata || {}),
      is_bookmarked: nextBookmarked,
      collection_id: nextCollectionId,
      ...(body.collection_name !== undefined ? { collection_name: body.collection_name } : {}),
    };

    const updatePayload: Record<string, any> = {
      is_bookmarked: nextBookmarked,
      collection_id: nextCollectionId,
      metadata: nextMetadata,
    };

    let updateRes: any;

    if (existing) {
      updateRes = await (admin as any)
        .from("photo_archive")
        .update(updatePayload)
        .eq("user_id", user.id)
        .eq("url", url)
        .select("*")
        .maybeSingle();

      // Fallback if new columns haven't been migrated yet: persist inside metadata JSONB
      if (updateRes.error && (updateRes.error.code === "42703" || updateRes.error.code === "PGRST204")) {
        updateRes = await (admin as any)
          .from("photo_archive")
          .update({ metadata: nextMetadata })
          .eq("user_id", user.id)
          .eq("url", url)
          .select("*")
          .maybeSingle();
      }
    } else {
      const insertBase = {
        user_id: user.id,
        url,
        title: typeof body.title === "string" ? body.title.trim() || null : null,
        destination: typeof body.destination === "string" ? body.destination.trim() || null : null,
        search_term: typeof body.search_term === "string" ? body.search_term.trim() || null : null,
        source: body.source === "uploaded" ? "uploaded" : "generated",
        metadata: nextMetadata,
      };

      updateRes = await (admin as any)
        .from("photo_archive")
        .upsert(
          {
            ...insertBase,
            is_bookmarked: nextBookmarked,
            collection_id: nextCollectionId,
          },
          { onConflict: "user_id,url" }
        )
        .select("*")
        .maybeSingle();

      // Fallback if new columns haven't been migrated yet
      if (updateRes.error && (updateRes.error.code === "42703" || updateRes.error.code === "PGRST204")) {
        updateRes = await (admin as any)
          .from("photo_archive")
          .upsert(insertBase, { onConflict: "user_id,url" })
          .select("*")
          .maybeSingle();
      }
    }

    if (updateRes.error) {
      if (updateRes.error.code === "PGRST205" || updateRes.error.message?.includes("photo_archive")) {
        return NextResponse.json({ success: true, pendingMigration: true });
      }
      console.error("[PATCH /api/photos] Update error:", updateRes.error);
      return NextResponse.json({ error: updateRes.error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, photo: updateRes.data });
  } catch (err: any) {
    console.error("[PATCH /api/photos] Unexpected error:", err);
    return NextResponse.json({ error: err.message || "Failed to update photo" }, { status: 500 });
  }
}
