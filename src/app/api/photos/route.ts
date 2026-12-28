import { NextResponse } from "next/server";
import { createServerComponentClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingColumnError, isMissingTableError } from "@/lib/supabase/errors";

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
  updated_at?: string;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidHttpPhotoUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function escapePostgrestOrTerm(raw: string): string {
  // Strip/escape PostgREST filter syntax delimiters and LIKE wildcards from user input
  return raw
    .slice(0, 120)
    .replace(/[\\(),]/g, " ")
    .replace(/[%_*]/g, "")
    .trim();
}

function applyCommonFilters(
  query: any,
  filters: { source?: string; destination?: string; q?: string }
) {
  let next = query;
  if (filters.source) {
    next = next.eq("source", filters.source);
  }
  if (filters.destination) {
    next = next.ilike("destination", `%${escapePostgrestOrTerm(filters.destination)}%`);
  }
  if (filters.q) {
    const safeQ = escapePostgrestOrTerm(filters.q);
    if (safeQ) {
      next = next.or(
        `title.ilike.%${safeQ}%,search_term.ilike.%${safeQ}%,destination.ilike.%${safeQ}%`
      );
    }
  }
  return next;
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
    const limit = Math.min(
      Math.max(1, parseInt(searchParams.get("limit") || "100", 10)),
      300
    );

    const supabase = await createServerComponentClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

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

    query = applyCommonFilters(query, { source, destination, q });

    const { data, error } = await query;

    if (error) {
      if (isMissingTableError(error, "photo_archive")) {
        return NextResponse.json({
          photos: [],
          tableReady: false,
          schemaReady: false,
          userId: user?.id ?? null,
        });
      }
      console.error("[GET /api/photos] Query error:", error);
      return NextResponse.json({
        photos: [],
        error: "Failed to load photos",
        tableReady: false,
        schemaReady: false,
        userId: user?.id ?? null,
      });
    }

    let combinedRows: PhotoArchiveItem[] = data || [];
    let schemaReady = true;

    // Also fetch all of this user's bookmarked photos separately so older bookmarks
    // are never pushed out when total archived photos exceed `limit`.
    if (user?.id) {
      let bookmarkQuery = (admin as any)
        .from("photo_archive")
        .select(
          "id, user_id, url, title, destination, search_term, source, is_bookmarked, collection_id, metadata, created_at, updated_at"
        )
        .eq("user_id", user.id)
        .eq("is_bookmarked", true)
        .order("updated_at", { ascending: false })
        .limit(300);

      bookmarkQuery = applyCommonFilters(bookmarkQuery, {
        source,
        destination,
        q,
      });

      const { data: bookmarkRows, error: bookmarkErr } = await bookmarkQuery;
      if (bookmarkErr) {
        if (isMissingColumnError(bookmarkErr)) {
          schemaReady = false;
        } else {
          console.warn(
            "[GET /api/photos] Bookmarks query warning:",
            bookmarkErr
          );
        }
      } else if (Array.isArray(bookmarkRows) && bookmarkRows.length > 0) {
        combinedRows = [...bookmarkRows, ...combinedRows];
      }
    }

    // Deduplicate by URL, always preferring the user's own row over global (user_id = null) rows
    const dedupedByUrl = new Map<string, PhotoArchiveItem>();
    for (const row of combinedRows) {
      if (!row?.url) continue;
      const prev = dedupedByUrl.get(row.url);
      if (!prev) {
        dedupedByUrl.set(row.url, row);
      } else if (
        user?.id &&
        row.user_id === user.id &&
        prev.user_id !== user.id
      ) {
        dedupedByUrl.set(row.url, row);
      }
    }

    let photos: PhotoArchiveItem[] = Array.from(dedupedByUrl.values());

    if (bookmarkedOnly) {
      photos = photos.filter((p) =>
        Boolean(p.is_bookmarked ?? p.metadata?.is_bookmarked)
      );
    }

    if (collectionId) {
      photos = photos.filter(
        (p) =>
          (p.collection_id ?? p.metadata?.collection_id ?? null) ===
          collectionId
      );
    }

    if (sort === "score_desc") {
      photos.sort(
        (a, b) =>
          Number(b.metadata?.score ?? -1) - Number(a.metadata?.score ?? -1)
      );
    } else if (sort === "score_asc") {
      photos.sort(
        (a, b) =>
          Number(a.metadata?.score ?? 999) - Number(b.metadata?.score ?? 999)
      );
    } else if (sort === "destination") {
      photos.sort((a, b) =>
        (a.destination || a.title || "").localeCompare(
          b.destination || b.title || ""
        )
      );
    } else {
      photos.sort((a, b) =>
        (b.created_at || "").localeCompare(a.created_at || "")
      );
    }

    return NextResponse.json({
      photos,
      tableReady: true,
      schemaReady,
      userId: user?.id ?? null,
    });
  } catch (err: any) {
    console.error("[GET /api/photos] Unexpected error:", err);
    return NextResponse.json({
      photos: [],
      error: "Failed to load photos",
      tableReady: false,
      schemaReady: false,
    });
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
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized: You must be logged in to save photos." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const rawList = Array.isArray(body)
      ? body
      : Array.isArray(body?.photos)
      ? body.photos
      : [body];

    if (rawList.length > 200) {
      return NextResponse.json(
        { error: "Too many photos in a single request (max 200)." },
        { status: 400 }
      );
    }

    const dedupedItems = new Map<string, any>();
    for (const item of rawList) {
      if (!item || typeof item.url !== "string" || !item.url.trim()) continue;
      const url = item.url.trim();
      if (!isValidHttpPhotoUrl(url)) continue;
      if (dedupedItems.has(url)) continue;
      dedupedItems.set(url, {
        user_id: user.id,
        url,
        title: item.title?.trim() || item.searchTerm?.trim() || null,
        destination: item.destination?.trim() || null,
        search_term:
          item.searchTerm?.trim() || item.search_term?.trim() || null,
        source: item.source === "uploaded" ? "uploaded" : "generated",
        metadata: {
          ...(item.metadata || {}),
          ...(item.is_selected !== undefined
            ? { is_selected: !!item.is_selected }
            : {}),
          ...(item.day_index !== undefined
            ? { day_index: item.day_index }
            : {}),
          ...(item.trip_id !== undefined ? { trip_id: item.trip_id } : {}),
          ...(item.commons_title !== undefined
            ? { commonsTitle: item.commons_title }
            : {}),
        },
      });
    }

    const validItems = Array.from(dedupedItems.values());
    if (validItems.length === 0) {
      return NextResponse.json({ success: true, count: 0 });
    }

    const admin = createAdminClient();
    const { data, error } = await (admin as any)
      .from("photo_archive")
      .upsert(validItems, { onConflict: "user_id,url", ignoreDuplicates: true })
      .select("id, url");

    if (error) {
      if (isMissingTableError(error, "photo_archive")) {
        return NextResponse.json(
          {
            error:
              "Database table photo_archive does not exist yet. Run the photo archive SQL migration in Supabase.",
            pendingMigration: true,
          },
          { status: 503 }
        );
      }
      console.error("[POST /api/photos] Upsert error:", error);
      return NextResponse.json({ error: "Failed to save photos" }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      count: data?.length || validItems.length,
    });
  } catch (err: any) {
    console.error("[POST /api/photos] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to save photos" },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/photos
 * Updates bookmark state or assigns a photo to a user-created collection/category.
 * Body: { url: string, is_bookmarked?: boolean, collection_id?: string | null, collection_name?: string | null, ... }
 */
export async function PATCH(request: Request) {
  try {
    const supabase = await createServerComponentClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized: You must be logged in to save photos." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const url = typeof body?.url === "string" ? body.url.trim() : "";
    if (!url || !isValidHttpPhotoUrl(url)) {
      return NextResponse.json(
        { error: "A valid http(s) photo url is required." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    let hasBookmarkColumns = true;

    const { data: initialExisting, error: fetchErr } = await (admin as any)
      .from("photo_archive")
      .select("id, metadata, is_bookmarked, collection_id")
      .eq("user_id", user.id)
      .eq("url", url)
      .maybeSingle();
    let existing = initialExisting;

    if (isMissingTableError(fetchErr, "photo_archive")) {
      return NextResponse.json(
        {
          error:
            "Database table photo_archive does not exist yet. Run the photo archive SQL migration in Supabase.",
          pendingMigration: true,
        },
        { status: 503 }
      );
    }

    if (isMissingColumnError(fetchErr)) {
      hasBookmarkColumns = false;
      const fallbackFetch = await (admin as any)
        .from("photo_archive")
        .select("id, metadata")
        .eq("user_id", user.id)
        .eq("url", url)
        .maybeSingle();

      if (isMissingTableError(fallbackFetch.error, "photo_archive")) {
        return NextResponse.json(
          {
            error:
              "Database table photo_archive does not exist yet. Run the photo archive SQL migration in Supabase.",
            pendingMigration: true,
          },
          { status: 503 }
        );
      }

      if (fallbackFetch.error) {
        console.error(
          "[PATCH /api/photos] Fallback fetch error:",
          fallbackFetch.error
        );
        return NextResponse.json(
          { error: "Failed to load photo" },
          { status: 500 }
        );
      }
      existing = fallbackFetch.data;
    } else if (fetchErr) {
      console.error("[PATCH /api/photos] Fetch error:", fetchErr);
      return NextResponse.json({ error: "Failed to load photo" }, { status: 500 });
    }

    const nextBookmarked =
      body.is_bookmarked !== undefined
        ? Boolean(body.is_bookmarked)
        : Boolean(existing?.is_bookmarked ?? existing?.metadata?.is_bookmarked);

    const rawCollectionId =
      body.collection_id !== undefined
        ? body.collection_id
        : existing?.collection_id ?? existing?.metadata?.collection_id ?? null;

    const nextCollectionId: string | null =
      typeof rawCollectionId === "string" && rawCollectionId.trim().length > 0
        ? rawCollectionId.trim()
        : null;

    let resolvedCollectionName: string | null =
      nextCollectionId === null
        ? null
        : typeof body.collection_name === "string"
        ? body.collection_name.trim() || null
        : existing?.metadata?.collection_name ?? null;

    if (nextCollectionId !== null) {
      if (!UUID_RE.test(nextCollectionId)) {
        return NextResponse.json(
          { error: "Invalid category ID. Please refresh and try again." },
          { status: 400 }
        );
      }

      const { data: colRow, error: colErr } = await (admin as any)
        .from("photo_collections")
        .select("id, name")
        .eq("id", nextCollectionId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (isMissingTableError(colErr, "photo_collections")) {
        return NextResponse.json(
          {
            error:
              "Database table photo_collections does not exist yet. Run the photo collections SQL migration in Supabase.",
            pendingMigration: true,
          },
          { status: 503 }
        );
      }

      if (colErr) {
        console.error("[PATCH /api/photos] Collection lookup error:", colErr);
        return NextResponse.json({ error: "Failed to look up category" }, { status: 500 });
      }

      if (!colRow) {
        return NextResponse.json(
          { error: "Selected category was not found for this account." },
          { status: 404 }
        );
      }

      resolvedCollectionName = colRow.name;
    }

    const incomingMeta =
      body.metadata &&
      typeof body.metadata === "object" &&
      !Array.isArray(body.metadata)
        ? body.metadata
        : {};

    const existingMeta =
      existing?.metadata &&
      typeof existing.metadata === "object" &&
      !Array.isArray(existing.metadata)
        ? existing.metadata
        : {};

    const nextMetadata = {
      ...incomingMeta,
      ...existingMeta,
      is_bookmarked: nextBookmarked,
      collection_id: nextCollectionId,
      collection_name: resolvedCollectionName,
    };

    const nowIso = new Date().toISOString();
    let updateRes: any;

    if (existing) {
      if (hasBookmarkColumns) {
        updateRes = await (admin as any)
          .from("photo_archive")
          .update({
            is_bookmarked: nextBookmarked,
            collection_id: nextCollectionId,
            metadata: nextMetadata,
            updated_at: nowIso,
          })
          .eq("user_id", user.id)
          .eq("url", url)
          .select("*")
          .maybeSingle();

        if (updateRes.error && isMissingColumnError(updateRes.error)) {
          hasBookmarkColumns = false;
        }
      }

      if (!hasBookmarkColumns) {
        updateRes = await (admin as any)
          .from("photo_archive")
          .update({
            metadata: nextMetadata,
            updated_at: nowIso,
          })
          .eq("user_id", user.id)
          .eq("url", url)
          .select("*")
          .maybeSingle();
      }
    } else {
      const insertBase = {
        user_id: user.id,
        url,
        title:
          typeof body.title === "string" ? body.title.trim() || null : null,
        destination:
          typeof body.destination === "string"
            ? body.destination.trim() || null
            : null,
        search_term:
          typeof body.search_term === "string"
            ? body.search_term.trim() || null
            : null,
        source:
          body.source === "uploaded"
            ? "uploaded"
            : body.source === "manual"
            ? "manual"
            : "generated",
        metadata: nextMetadata,
        updated_at: nowIso,
      };

      if (hasBookmarkColumns) {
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

        if (updateRes.error && isMissingColumnError(updateRes.error)) {
          hasBookmarkColumns = false;
        }
      }

      if (!hasBookmarkColumns) {
        updateRes = await (admin as any)
          .from("photo_archive")
          .upsert(insertBase, { onConflict: "user_id,url" })
          .select("*")
          .maybeSingle();
      }
    }

    if (updateRes.error) {
      if (isMissingTableError(updateRes.error, "photo_archive")) {
        return NextResponse.json(
          {
            error:
              "Database table photo_archive does not exist yet. Run the photo archive SQL migration in Supabase.",
            pendingMigration: true,
          },
          { status: 503 }
        );
      }
      console.error("[PATCH /api/photos] Update error:", updateRes.error);
      return NextResponse.json(
        { error: "Failed to update photo" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      photo: updateRes.data,
      schemaReady: hasBookmarkColumns,
    });
  } catch (err: any) {
    console.error("[PATCH /api/photos] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to update photo" },
      { status: 500 }
    );
  }
}
