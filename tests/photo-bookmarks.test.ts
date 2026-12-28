import { describe, it, expect, beforeEach, vi } from "vitest";

// In-memory simulated Supabase database for photo_archive and photo_collections
let currentUser: { id: string } | null = null;
let hasPhotoArchiveTable = true;
let hasPhotoCollectionsTable = true;
let hasBookmarkColumns = true;

interface DbPhotoRow {
  id: string;
  user_id: string | null;
  url: string;
  title: string | null;
  destination: string | null;
  search_term: string | null;
  source: string;
  is_bookmarked?: boolean;
  collection_id?: string | null;
  metadata: Record<string, any> | null;
  created_at: string;
  updated_at: string;
}

interface DbCollectionRow {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
}

let photoRows: DbPhotoRow[] = [];
let collectionRows: DbCollectionRow[] = [];

function makeAdminMock() {
  return {
    from(table: string) {
      if (table === "photo_collections") {
        let mode: "select" | "upsert" | "delete" = "select";
        const filters: Array<(row: DbCollectionRow) => boolean> = [];
        let upsertPayload: any = null;
        let orderCol: string | null = null;
        let orderAsc = true;

        const builder: any = {
          select() {
            return builder;
          },
          upsert(payload: any) {
            mode = "upsert";
            upsertPayload = payload;
            return builder;
          },
          delete() {
            mode = "delete";
            return builder;
          },
          eq(col: keyof DbCollectionRow, val: any) {
            filters.push((r) => r[col] === val);
            return builder;
          },
          order(col: string, opts?: { ascending?: boolean }) {
            orderCol = col;
            orderAsc = opts?.ascending !== false;
            return builder;
          },
          async single() {
            const res = await exec();
            return { data: res.data?.[0] ?? null, error: res.error };
          },
          async maybeSingle() {
            const res = await exec();
            return { data: res.data?.[0] ?? null, error: res.error };
          },
          then(resolve: any, reject: any) {
            return exec().then(resolve, reject);
          },
        };

        async function exec(): Promise<{ data: any; error: any }> {
          if (!hasPhotoCollectionsTable) {
            return {
              data: null,
              error: { code: "PGRST205", message: "Could not find the table 'public.photo_collections' in the schema cache" },
            };
          }

          if (mode === "upsert") {
            const existing = collectionRows.find(
              (c) => c.user_id === upsertPayload.user_id && c.name === upsertPayload.name
            );
            if (existing) {
              return { data: [existing], error: null };
            }
            const created: DbCollectionRow = {
              id: `00000000-0000-4000-8000-${String(collectionRows.length + 1).padStart(12, "0")}`,
              user_id: upsertPayload.user_id,
              name: upsertPayload.name,
              created_at: new Date().toISOString(),
            };
            collectionRows.push(created);
            return { data: [created], error: null };
          }

          if (mode === "delete") {
            const toDelete = collectionRows.filter((r) => filters.every((f) => f(r)));
            const deletedIds = new Set(toDelete.map((d) => d.id));
            collectionRows = collectionRows.filter((r) => !deletedIds.has(r.id));
            photoRows = photoRows.map((p) =>
              p.collection_id && deletedIds.has(p.collection_id)
                ? { ...p, collection_id: null }
                : p
            );
            return { data: toDelete, error: null };
          }

          let out = collectionRows.filter((r) => filters.every((f) => f(r)));
          if (orderCol === "created_at") {
            out = [...out].sort((a, b) =>
              orderAsc
                ? a.created_at.localeCompare(b.created_at)
                : b.created_at.localeCompare(a.created_at)
            );
          }
          return { data: out, error: null };
        }

        return builder;
      }

      if (table === "photo_archive") {
        let mode: "select" | "update" | "upsert" = "select";
        let selectCols = "*";
        const filters: Array<(row: DbPhotoRow) => boolean> = [];
        let payloadData: any = null;
        let upsertOpts: { ignoreDuplicates?: boolean } = {};
        let orderCol: string | null = null;
        let orderAsc = true;
        let limitNum: number | null = null;

        const builder: any = {
          select(cols = "*") {
            selectCols = cols;
            return builder;
          },
          update(payload: any) {
            mode = "update";
            payloadData = payload;
            return builder;
          },
          upsert(payload: any, opts: any = {}) {
            mode = "upsert";
            payloadData = payload;
            upsertOpts = opts;
            return builder;
          },
          eq(col: keyof DbPhotoRow, val: any) {
            if (
              !hasBookmarkColumns &&
              (col === "is_bookmarked" || col === "collection_id")
            ) {
              filters.push(() => {
                throw { code: "42703", message: `column photo_archive.${col} does not exist` };
              });
            } else {
              filters.push((r) => r[col] === val);
            }
            return builder;
          },
          is(col: keyof DbPhotoRow, val: any) {
            filters.push((r) => r[col] === val);
            return builder;
          },
          ilike(col: keyof DbPhotoRow, pattern: string) {
            const needle = pattern.replace(/%/g, "").toLowerCase();
            filters.push((r) =>
              String(r[col] || "").toLowerCase().includes(needle)
            );
            return builder;
          },
          or(expr: string) {
            if (expr.includes("user_id.eq.")) {
              const uid = expr.match(/user_id\.eq\.([^,]+)/)?.[1];
              filters.push((r) => r.user_id === uid || r.user_id === null);
            }
            return builder;
          },
          order(col: string, opts?: { ascending?: boolean }) {
            orderCol = col;
            orderAsc = opts?.ascending !== false;
            return builder;
          },
          limit(n: number) {
            limitNum = n;
            return builder;
          },
          async maybeSingle() {
            const res = await exec();
            return { data: res.data?.[0] ?? null, error: res.error };
          },
          then(resolve: any, reject: any) {
            return exec().then(resolve, reject);
          },
        };

        async function exec(): Promise<{ data: any; error: any }> {
          if (!hasPhotoArchiveTable) {
            return {
              data: null,
              error: { code: "PGRST205", message: "Could not find the table 'public.photo_archive' in the schema cache" },
            };
          }

          const checksBookmarkCol =
            selectCols.includes("is_bookmarked") ||
            selectCols.includes("collection_id") ||
            (payloadData &&
              ("is_bookmarked" in payloadData || "collection_id" in payloadData));

          if (!hasBookmarkColumns && checksBookmarkCol) {
            return {
              data: null,
              error: { code: "42703", message: "column photo_archive.is_bookmarked does not exist" },
            };
          }

          if (mode === "update") {
            const matched: DbPhotoRow[] = [];
            photoRows = photoRows.map((row) => {
              if (!filters.every((f) => f(row))) return row;
              const updated = { ...row, ...payloadData };
              matched.push(updated);
              return updated;
            });
            return { data: matched, error: null };
          }

          if (mode === "upsert") {
            const items = Array.isArray(payloadData) ? payloadData : [payloadData];
            const out: DbPhotoRow[] = [];
            for (const item of items) {
              const idx = photoRows.findIndex(
                (r) => r.user_id === item.user_id && r.url === item.url
              );
              if (idx >= 0) {
                if (!upsertOpts.ignoreDuplicates) {
                  photoRows[idx] = { ...photoRows[idx], ...item };
                }
                out.push(photoRows[idx]);
              } else {
                const created: DbPhotoRow = {
                  id: `10000000-0000-4000-8000-${String(photoRows.length + 1).padStart(12, "0")}`,
                  user_id: item.user_id ?? null,
                  url: item.url,
                  title: item.title ?? null,
                  destination: item.destination ?? null,
                  search_term: item.search_term ?? null,
                  source: item.source ?? "generated",
                  ...(hasBookmarkColumns
                    ? {
                        is_bookmarked: Boolean(item.is_bookmarked),
                        collection_id: item.collection_id ?? null,
                      }
                    : {}),
                  metadata: item.metadata ?? {},
                  created_at: item.created_at || new Date().toISOString(),
                  updated_at: item.updated_at || new Date().toISOString(),
                };
                photoRows.push(created);
                out.push(created);
              }
            }
            return { data: out, error: null };
          }

          try {
            let out = photoRows.filter((r) => filters.every((f) => f(r)));
            if (orderCol === "created_at" || orderCol === "updated_at") {
              out = [...out].sort((a: any, b: any) =>
                orderAsc
                  ? String(a[orderCol!]).localeCompare(String(b[orderCol!]))
                  : String(b[orderCol!]).localeCompare(String(a[orderCol!]))
              );
            }
            if (limitNum !== null) {
              out = out.slice(0, limitNum);
            }
            return { data: out, error: null };
          } catch (err: any) {
            return { data: null, error: err };
          }
        }

        return builder;
      }

      throw new Error(`Unexpected table: ${table}`);
    },
  };
}

vi.mock("@/lib/supabase/server", () => ({
  createServerComponentClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: currentUser } }),
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => makeAdminMock(),
}));

import { GET, POST, PATCH } from "@/app/api/photos/route";
import {
  GET as GET_COLS,
  POST as POST_COL,
  DELETE as DELETE_COL,
} from "@/app/api/photos/collections/route";
import { usePhotoArchiveStore } from "@/store/photoArchiveStore";

describe("Photo bookmark & collection DB persistence", () => {
  beforeEach(() => {
    currentUser = { id: "user-1" };
    hasPhotoArchiveTable = true;
    hasPhotoCollectionsTable = true;
    hasBookmarkColumns = true;
    photoRows = [];
    collectionRows = [];
    usePhotoArchiveStore.setState({
      photos: [],
      collections: [],
      hasLoaded: false,
      loadedForKey: null,
      loadedForUserId: undefined,
      tableReady: true,
      schemaReady: true,
      isLoading: false,
    });
  });

  it("rejects unauthenticated PATCH requests with 401", async () => {
    currentUser = null;
    const req = new Request("http://localhost/api/photos", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://example.com/a.jpg", is_bookmarked: true }),
    });
    const res = await PATCH(req);
    expect(res.status).toBe(401);
  });

  it("returns 503 pendingMigration when photo_archive table has not been created", async () => {
    hasPhotoArchiveTable = false;
    const req = new Request("http://localhost/api/photos", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://example.com/a.jpg", is_bookmarked: true }),
    });
    const res = await PATCH(req);
    const json = await res.json();
    expect(res.status).toBe(503);
    expect(json.pendingMigration).toBe(true);

    const getRes = await GET(new Request("http://localhost/api/photos"));
    const getJson = await getRes.json();
    expect(getJson.tableReady).toBe(false);
  });

  it("persists bookmarks & collections per user so a fresh incognito fetch returns them", async () => {
    // 1. Create a category for user-1
    const colRes = await POST_COL(
      new Request("http://localhost/api/photos/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Manali Spots" }),
      })
    );
    expect(colRes.status).toBe(200);
    const { collection } = await colRes.json();
    expect(collection.id).toBeTruthy();

    // 2. Bookmark a photo from search (not previously in photo_archive) into that category
    const patchRes = await PATCH(
      new Request("http://localhost/api/photos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: "https://example.com/manali.jpg",
          is_bookmarked: true,
          collection_id: collection.id,
          collection_name: collection.name,
          title: "Solang Valley",
          destination: "Manali",
          metadata: { score: 92 },
        }),
      })
    );
    expect(patchRes.status).toBe(200);
    const patchJson = await patchRes.json();
    expect(patchJson.photo.is_bookmarked).toBe(true);
    expect(patchJson.photo.collection_id).toBe(collection.id);
    expect(patchJson.photo.metadata.score).toBe(92);

    // 3. Simulate opening incognito signed in as the SAME user (fresh GET)
    const getRes = await GET(
      new Request("http://localhost/api/photos?bookmarked=true")
    );
    const getJson = await getRes.json();
    expect(getJson.tableReady).toBe(true);
    expect(getJson.schemaReady).toBe(true);
    expect(getJson.photos).toHaveLength(1);
    expect(getJson.photos[0].url).toBe("https://example.com/manali.jpg");
    expect(getJson.photos[0].collection_id).toBe(collection.id);

    // 4. Another user (user-2) must NOT see user-1's bookmarked photos or collections
    currentUser = { id: "user-2" };
    const otherUserPhotos = await (
      await GET(new Request("http://localhost/api/photos"))
    ).json();
    const otherUserCols = await (await GET_COLS()).json();
    expect(otherUserPhotos.photos).toHaveLength(0);
    expect(otherUserCols.collections).toHaveLength(0);

    // 5. user-2 cannot assign a photo to user-1's collection
    const hijackRes = await PATCH(
      new Request("http://localhost/api/photos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: "https://example.com/manali.jpg",
          is_bookmarked: true,
          collection_id: collection.id,
        }),
      })
    );
    expect(hijackRes.status).toBe(404);
  });

  it("preserves existing photo metadata when bookmarking before 20260616 columns exist", async () => {
    // Seed existing row when only 20260611 table exists (no is_bookmarked/collection_id columns)
    hasBookmarkColumns = false;
    await POST(
      new Request("http://localhost/api/photos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: "https://example.com/existing.jpg",
          title: "Pangong Lake",
          destination: "Ladakh",
          metadata: { score: 88, commonsTitle: "Pangong_Tso.jpg" },
        }),
      })
    );

    const patchRes = await PATCH(
      new Request("http://localhost/api/photos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: "https://example.com/existing.jpg",
          is_bookmarked: true,
        }),
      })
    );
    expect(patchRes.status).toBe(200);
    const patchJson = await patchRes.json();
    expect(patchJson.schemaReady).toBe(false);
    expect(patchJson.photo.metadata.is_bookmarked).toBe(true);
    expect(patchJson.photo.metadata.score).toBe(88);
    expect(patchJson.photo.metadata.commonsTitle).toBe("Pangong_Tso.jpg");
  });

  it("prefers user's bookmarked row over global (user_id = null) row and survives >limit photos", async () => {
    photoRows.push({
      id: "global-1",
      user_id: null,
      url: "https://example.com/shared.jpg",
      title: "Shared Beach",
      destination: "Goa",
      search_term: "Goa",
      source: "generated",
      is_bookmarked: false,
      collection_id: null,
      metadata: {},
      created_at: "2026-12-01T00:00:00Z",
      updated_at: "2026-12-01T00:00:00Z",
    });

    await PATCH(
      new Request("http://localhost/api/photos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: "https://example.com/shared.jpg",
          is_bookmarked: true,
        }),
      })
    );

    // Add newer unbookmarked photos so limit=1 on recent would otherwise miss the bookmark
    photoRows.push({
      id: "newer-1",
      user_id: "user-1",
      url: "https://example.com/newer.jpg",
      title: "Newer",
      destination: "Goa",
      search_term: "Goa",
      source: "generated",
      is_bookmarked: false,
      collection_id: null,
      metadata: {},
      created_at: "2026-12-02T00:00:00Z",
      updated_at: "2026-12-02T00:00:00Z",
    });

    const getRes = await GET(new Request("http://localhost/api/photos?limit=1"));
    const getJson = await getRes.json();
    const shared = getJson.photos.find(
      (p: any) => p.url === "https://example.com/shared.jpg"
    );
    expect(shared).toBeTruthy();
    expect(shared.user_id).toBe("user-1");
    expect(shared.is_bookmarked).toBe(true);
  });

  it("clears stale collection_name from photo metadata when deleting a collection", async () => {
    const colRes = await POST_COL(
      new Request("http://localhost/api/photos/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Beaches" }),
      })
    );
    const { collection } = await colRes.json();

    await PATCH(
      new Request("http://localhost/api/photos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: "https://example.com/beach.jpg",
          is_bookmarked: true,
          collection_id: collection.id,
        }),
      })
    );

    const delRes = await DELETE_COL(
      new Request(
        `http://localhost/api/photos/collections?id=${encodeURIComponent(collection.id)}`,
        { method: "DELETE" }
      )
    );
    expect(delRes.status).toBe(200);

    const getRes = await GET(new Request("http://localhost/api/photos"));
    const getJson = await getRes.json();
    expect(getJson.photos[0].collection_id).toBeNull();
    expect(getJson.photos[0].metadata.collection_name).toBeNull();
  });

  it("store reverts optimistic bookmark when DB migration is missing instead of masking failure", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const urlStr = String(input);
      if (urlStr.includes("/api/photos")) {
        return new Response(
          JSON.stringify({
            error: "Database table photo_archive does not exist yet.",
            pendingMigration: true,
          }),
          { status: 503, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const result = await usePhotoArchiveStore
        .getState()
        .savePhotoToCollection("https://example.com/fail.jpg", {
          is_bookmarked: true,
          photoSeed: { title: "Fail Test", source: "generated" },
        });

      expect(result.ok).toBe(false);
      expect(result.pendingMigration).toBe(true);
      expect(usePhotoArchiveStore.getState().photos).toHaveLength(0);
      expect(usePhotoArchiveStore.getState().tableReady).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
