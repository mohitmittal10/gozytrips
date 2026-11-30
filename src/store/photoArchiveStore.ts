import { create } from "zustand";

export interface PhotoCollection {
  id: string;
  name: string;
  created_at?: string;
}

export interface ArchivedPhoto {
  id: string;
  url: string;
  title?: string | null;
  destination?: string | null;
  search_term?: string | null;
  source: "uploaded" | "generated" | string;
  is_bookmarked?: boolean;
  collection_id?: string | null;
  metadata?: {
    score?: number;
    confidence?: string;
    is_selected?: boolean;
    is_bookmarked?: boolean;
    collection_id?: string | null;
    collection_name?: string | null;
    commonsTitle?: string;
    attribution?: { credit_text?: string; [key: string]: any } | null;
    [key: string]: any;
  };
  created_at?: string;
}

const LOCAL_PHOTOS_KEY = "gozy_local_photo_archive";
const LOCAL_COLLECTIONS_KEY = "gozy_photo_collections";

function readLocalJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota / storage errors
  }
}

interface PhotoArchiveState {
  photos: ArchivedPhoto[];
  collections: PhotoCollection[];
  hasLoaded: boolean;
  loadedForKey: string | null;
  isLoading: boolean;

  ensureLoaded: (itineraryKey?: string | null) => Promise<void>;
  refresh: (itineraryKey?: string | null) => Promise<void>;
  addPhotos: (incoming: ArchivedPhoto[]) => void;
  createCategory: (rawName: string) => Promise<PhotoCollection | null>;
  deleteCategory: (id: string) => Promise<void>;
  savePhotoToCollection: (
    url: string,
    options: {
      is_bookmarked?: boolean;
      collection_id?: string | null;
      collection_name?: string | null;
      photoSeed?: Partial<ArchivedPhoto>;
    }
  ) => Promise<void>;
}

// In-flight fetch deduplication so concurrent mounts share one request
let _inflightFetch: Promise<void> | null = null;
// Maps temporary optimistic collection IDs to server-persisted UUIDs
const _pendingCollectionIds = new Map<string, Promise<string | null>>();

export const usePhotoArchiveStore = create<PhotoArchiveState>((set, get) => ({
  photos: [],
  collections: [],
  hasLoaded: false,
  loadedForKey: null,
  isLoading: false,

  ensureLoaded: async (itineraryKey) => {
    const { hasLoaded, loadedForKey } = get();
    const normalizedKey = itineraryKey ?? null;
    // Fetch at most once per itinerary (or once per session if no key provided)
    if (hasLoaded && (normalizedKey === null || loadedForKey === normalizedKey)) {
      return;
    }
    await get().refresh(normalizedKey);
  },

  refresh: async (itineraryKey) => {
    if (_inflightFetch) {
      return _inflightFetch;
    }

    const normalizedKey = itineraryKey ?? get().loadedForKey ?? null;

    // Immediately hydrate from localStorage so UI has zero-latency initial paint
    const localPhotos = readLocalJson<ArchivedPhoto[]>(LOCAL_PHOTOS_KEY, []);
    const localCols = readLocalJson<PhotoCollection[]>(LOCAL_COLLECTIONS_KEY, []);
    if (get().photos.length === 0 && (localPhotos.length > 0 || localCols.length > 0)) {
      set({
        photos: localPhotos,
        collections: localCols,
      });
    }

    set({ isLoading: true });

    _inflightFetch = (async () => {
      try {
        const [photosRes, colsRes] = await Promise.all([
          fetch("/api/photos?limit=250"),
          fetch("/api/photos/collections"),
        ]);

        let serverPhotos: ArchivedPhoto[] = [];
        if (photosRes.ok) {
          const json = await photosRes.json();
          serverPhotos = json.photos || [];
        }

        let mergedCols = localCols;
        if (colsRes.ok) {
          const colJson = await colsRes.json();
          const serverCols: PhotoCollection[] = colJson.collections || [];
          const colMap = new Map<string, PhotoCollection>();
          for (const c of [...serverCols, ...localCols]) {
            if (c?.id && !colMap.has(c.name.toLowerCase())) {
              colMap.set(c.name.toLowerCase(), c);
            }
          }
          mergedCols = Array.from(colMap.values());
          writeLocalJson(LOCAL_COLLECTIONS_KEY, mergedCols);
        }

        // Merge & deduplicate by URL, preferring server state & any in-memory additions
        const urlMap = new Map<string, ArchivedPhoto>();
        for (const p of [...serverPhotos, ...get().photos, ...localPhotos]) {
          if (p?.url && !urlMap.has(p.url)) {
            urlMap.set(p.url, p);
          }
        }
        const mergedPhotos = Array.from(urlMap.values());

        set({
          photos: mergedPhotos,
          collections: mergedCols,
          hasLoaded: true,
          loadedForKey: normalizedKey,
          isLoading: false,
        });
      } catch (err) {
        console.error("[PhotoArchiveStore] Failed to fetch archive:", err);
        set({
          hasLoaded: true,
          loadedForKey: normalizedKey,
          isLoading: false,
        });
      } finally {
        _inflightFetch = null;
      }
    })();

    return _inflightFetch;
  },

  addPhotos: (incoming) => {
    if (!incoming || incoming.length === 0) return;

    set((state) => {
      const existingUrls = new Set(state.photos.map((p) => p.url));
      const fresh = incoming.filter((p) => p?.url && !existingUrls.has(p.url));
      if (fresh.length === 0) return state;

      const updated = [...fresh, ...state.photos];
      writeLocalJson(LOCAL_PHOTOS_KEY, updated.slice(0, 250));
      return { photos: updated };
    });
  },

  createCategory: async (rawName) => {
    const name = rawName.trim();
    if (!name) return null;

    const existing = get().collections.find(
      (c) => c.name.toLowerCase() === name.toLowerCase()
    );
    if (existing) return existing;

    const tempId = `temp-col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimisticCol: PhotoCollection = {
      id: tempId,
      name,
      created_at: new Date().toISOString(),
    };

    // Optimistic instant UI update
    set((state) => {
      const nextCols = [optimisticCol, ...state.collections];
      writeLocalJson(LOCAL_COLLECTIONS_KEY, nextCols);
      return { collections: nextCols };
    });

    const persistPromise = (async (): Promise<string | null> => {
      try {
        const res = await fetch("/api/photos/collections", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        });
        if (!res.ok) return tempId;
        const json = await res.json();
        const created: PhotoCollection | undefined = json.collection;
        if (!created?.id) return tempId;

        // Reconcile tempId -> real server UUID in collections and any photos assigned to it
        set((state) => {
          const nextCols = state.collections.map((c) =>
            c.id === tempId ? created : c
          );
          const nextPhotos = state.photos.map((p) => {
            const pColId = p.collection_id ?? p.metadata?.collection_id;
            if (pColId !== tempId) return p;
            return {
              ...p,
              collection_id: created.id,
              metadata: { ...(p.metadata || {}), collection_id: created.id },
            };
          });
          writeLocalJson(LOCAL_COLLECTIONS_KEY, nextCols);
          writeLocalJson(LOCAL_PHOTOS_KEY, nextPhotos.slice(0, 250));
          return { collections: nextCols, photos: nextPhotos };
        });

        return created.id;
      } catch {
        return tempId;
      } finally {
        _pendingCollectionIds.delete(tempId);
      }
    })();

    _pendingCollectionIds.set(tempId, persistPromise);
    const resolvedId = await persistPromise;
    return get().collections.find((c) => c.id === resolvedId) || optimisticCol;
  },

  deleteCategory: async (id) => {
    set((state) => {
      const nextCols = state.collections.filter((c) => c.id !== id);
      const nextPhotos = state.photos.map((p) => {
        const pColId = p.collection_id ?? p.metadata?.collection_id;
        if (pColId !== id) return p;
        return {
          ...p,
          collection_id: null,
          metadata: { ...(p.metadata || {}), collection_id: null, collection_name: null },
        };
      });
      writeLocalJson(LOCAL_COLLECTIONS_KEY, nextCols);
      writeLocalJson(LOCAL_PHOTOS_KEY, nextPhotos.slice(0, 250));
      return { collections: nextCols, photos: nextPhotos };
    });

    if (!id.startsWith("temp-col-") && !id.startsWith("local-col-")) {
      fetch(`/api/photos/collections?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      }).catch((err) => console.warn("[PhotoArchiveStore] Delete category error:", err));
    }
  },

  savePhotoToCollection: async (url, options) => {
    const current = get().photos.find((p) => p.url === url);
    const nextBookmarked =
      options.is_bookmarked !== undefined
        ? options.is_bookmarked
        : Boolean(options.collection_id) ||
          !Boolean(current?.is_bookmarked ?? current?.metadata?.is_bookmarked);

    let nextCollectionId =
      options.collection_id !== undefined
        ? options.collection_id
        : (current?.collection_id ?? current?.metadata?.collection_id ?? null);

    // Optimistic instant update (or insert if photo came from Search Sights)
    set((state) => {
      const exists = state.photos.some((p) => p.url === url);
      const baseItem: ArchivedPhoto = exists
        ? state.photos.find((p) => p.url === url)!
        : {
            id: `search-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            url,
            title: options.photoSeed?.title || null,
            destination: options.photoSeed?.destination || null,
            search_term: options.photoSeed?.search_term || null,
            source: options.photoSeed?.source || "generated",
            created_at: new Date().toISOString(),
            metadata: options.photoSeed?.metadata || {},
          };

      const updatedItem: ArchivedPhoto = {
        ...baseItem,
        is_bookmarked: nextBookmarked,
        collection_id: nextCollectionId,
        metadata: {
          ...(baseItem.metadata || {}),
          is_bookmarked: nextBookmarked,
          collection_id: nextCollectionId,
          ...(options.collection_name !== undefined
            ? { collection_name: options.collection_name }
            : {}),
        },
      };

      const nextPhotos = exists
        ? state.photos.map((p) => (p.url === url ? updatedItem : p))
        : [updatedItem, ...state.photos];

      writeLocalJson(LOCAL_PHOTOS_KEY, nextPhotos.slice(0, 250));
      return { photos: nextPhotos };
    });

    // If the collection is still being created on the server, wait for its real UUID first
    if (nextCollectionId && _pendingCollectionIds.has(nextCollectionId)) {
      nextCollectionId = await _pendingCollectionIds.get(nextCollectionId)!;
    }

    const latest = get().photos.find((p) => p.url === url);
    try {
      await fetch("/api/photos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url,
          is_bookmarked: nextBookmarked,
          collection_id: nextCollectionId,
          collection_name: options.collection_name,
          title: latest?.title ?? options.photoSeed?.title,
          destination: latest?.destination ?? options.photoSeed?.destination,
          search_term: latest?.search_term ?? options.photoSeed?.search_term,
          source: latest?.source ?? options.photoSeed?.source ?? "generated",
        }),
      });
    } catch (err) {
      console.warn("[PhotoArchiveStore] Failed to persist bookmark:", err);
    }
  },
}));
