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
    // Ignore storage quota and access errors.
  }
}

function archiveKey(itineraryKey?: string | null, userId?: string | null): string {
  return `${userId ?? "guest"}:${itineraryKey ?? "session"}`;
}

interface PhotoArchiveState {
  photos: ArchivedPhoto[];
  collections: PhotoCollection[];
  hasLoaded: boolean;
  loadedForKey: string | null;
  isLoading: boolean;
  tableReady: boolean;
  schemaReady: boolean;
  ensureLoaded: (itineraryKey?: string | null, userId?: string | null) => Promise<void>;
  refresh: (itineraryKey?: string | null, userId?: string | null) => Promise<void>;
  addPhotos: (incoming: ArchivedPhoto[]) => void;
  createCategory: (rawName: string) => Promise<{
    collection: PhotoCollection | null;
    error?: string;
    pendingMigration?: boolean;
  }>;
  deleteCategory: (id: string) => Promise<{
    ok: boolean;
    error?: string;
    pendingMigration?: boolean;
  }>;
  savePhotoToCollection: (
    url: string,
    options: {
      is_bookmarked?: boolean;
      collection_id?: string | null;
      collection_name?: string | null;
      photoSeed?: Partial<ArchivedPhoto>;
    }
  ) => Promise<{ ok: boolean; error?: string; pendingMigration?: boolean }>;
}

let inflightFetch: Promise<void> | null = null;

export const usePhotoArchiveStore = create<PhotoArchiveState>((set, get) => ({
  photos: [],
  collections: [],
  hasLoaded: false,
  loadedForKey: null,
  isLoading: false,
  tableReady: true,
  schemaReady: true,

  ensureLoaded: async (itineraryKey, userId) => {
    const key = archiveKey(itineraryKey, userId);
    if (get().hasLoaded && get().loadedForKey === key) return;
    await get().refresh(itineraryKey, userId);
  },

  refresh: async (itineraryKey, userId) => {
    if (inflightFetch) return inflightFetch;

    const key = archiveKey(itineraryKey, userId);
    const localPhotos = readLocalJson<ArchivedPhoto[]>(LOCAL_PHOTOS_KEY, []);
    const localCollections = readLocalJson<PhotoCollection[]>(LOCAL_COLLECTIONS_KEY, []);
    if (get().photos.length === 0 && (localPhotos.length || localCollections.length)) {
      set({ photos: localPhotos, collections: localCollections });
    }
    set({ isLoading: true });

    inflightFetch = (async () => {
      try {
        const [photosResponse, collectionsResponse] = await Promise.all([
          fetch("/api/photos?limit=250"),
          fetch("/api/photos/collections"),
        ]);
        const photosData = photosResponse.ok ? await photosResponse.json() : {};
        const collectionsData = collectionsResponse.ok
          ? await collectionsResponse.json()
          : {};
        const serverPhotos: ArchivedPhoto[] = photosData.photos || [];
        const serverCollections: PhotoCollection[] = collectionsData.collections || [];

        const collectionMap = new Map<string, PhotoCollection>();
        for (const collection of [...serverCollections, ...localCollections]) {
          if (collection?.id && !collectionMap.has(collection.name.toLowerCase())) {
            collectionMap.set(collection.name.toLowerCase(), collection);
          }
        }
        const mergedCollections = Array.from(collectionMap.values());

        const photoMap = new Map<string, ArchivedPhoto>();
        for (const photo of [...serverPhotos, ...get().photos, ...localPhotos]) {
          if (photo?.url && !photoMap.has(photo.url)) photoMap.set(photo.url, photo);
        }
        const mergedPhotos = Array.from(photoMap.values());

        writeLocalJson(LOCAL_COLLECTIONS_KEY, mergedCollections);
        writeLocalJson(LOCAL_PHOTOS_KEY, mergedPhotos.slice(0, 250));
        set({
          photos: mergedPhotos,
          collections: mergedCollections,
          hasLoaded: true,
          loadedForKey: key,
          isLoading: false,
          tableReady:
            photosData.tableReady !== false && collectionsData.tableReady !== false,
          schemaReady: photosData.schemaReady !== false,
        });
      } catch (error) {
        console.error("[PhotoArchiveStore] Failed to fetch archive:", error);
        set({ hasLoaded: true, loadedForKey: key, isLoading: false });
      } finally {
        inflightFetch = null;
      }
    })();

    return inflightFetch;
  },

  addPhotos: (incoming) => {
    if (!incoming?.length) return;
    set((state) => {
      const existingUrls = new Set(state.photos.map((photo) => photo.url));
      const fresh = incoming.filter((photo) => photo?.url && !existingUrls.has(photo.url));
      if (!fresh.length) return state;
      const photos = [...fresh, ...state.photos];
      writeLocalJson(LOCAL_PHOTOS_KEY, photos.slice(0, 250));
      return { photos };
    });
  },

  createCategory: async (rawName) => {
    const name = rawName.trim();
    if (!name) return { collection: null, error: "Category name is required." };

    const existing = get().collections.find(
      (collection) => collection.name.toLowerCase() === name.toLowerCase()
    );
    if (existing) return { collection: existing };

    try {
      const response = await fetch("/api/photos/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.collection?.id) {
        if (data.pendingMigration) set({ tableReady: false });
        return {
          collection: null,
          error: data.error || "Could not save category to database.",
          ...(data.pendingMigration ? { pendingMigration: true } : {}),
        };
      }

      const collection = data.collection as PhotoCollection;
      set((state) => {
        const collections = [
          collection,
          ...state.collections.filter((item) => item.id !== collection.id),
        ];
        writeLocalJson(LOCAL_COLLECTIONS_KEY, collections);
        return { collections };
      });
      return { collection };
    } catch (error) {
      return {
        collection: null,
        error: error instanceof Error ? error.message : "Could not save category.",
      };
    }
  },

  deleteCategory: async (id) => {
    const previousCollections = get().collections;
    const previousPhotos = get().photos;
    const collections = previousCollections.filter((item) => item.id !== id);
    const photos = previousPhotos.map((photo) => {
      const photoCollectionId = photo.collection_id ?? photo.metadata?.collection_id;
      if (photoCollectionId !== id) return photo;
      return {
        ...photo,
        collection_id: null,
        metadata: {
          ...(photo.metadata || {}),
          collection_id: null,
          collection_name: null,
        },
      };
    });
    set({ collections, photos });
    writeLocalJson(LOCAL_COLLECTIONS_KEY, collections);
    writeLocalJson(LOCAL_PHOTOS_KEY, photos.slice(0, 250));

    try {
      const response = await fetch(
        `/api/photos/collections?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        if (data.pendingMigration) set({ tableReady: false });
        set({ collections: previousCollections, photos: previousPhotos });
        writeLocalJson(LOCAL_COLLECTIONS_KEY, previousCollections);
        writeLocalJson(LOCAL_PHOTOS_KEY, previousPhotos.slice(0, 250));
        return {
          ok: false,
          error: data.error || "Database update failed.",
          ...(data.pendingMigration ? { pendingMigration: true } : {}),
        };
      }
      return { ok: true };
    } catch (error) {
      console.warn("[PhotoArchiveStore] Delete category error:", error);
      set({ collections: previousCollections, photos: previousPhotos });
      writeLocalJson(LOCAL_COLLECTIONS_KEY, previousCollections);
      writeLocalJson(LOCAL_PHOTOS_KEY, previousPhotos.slice(0, 250));
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Database update failed.",
      };
    }
  },

  savePhotoToCollection: async (url, options) => {
    const previous = get().photos.find((photo) => photo.url === url);
    const isBookmarked =
      options.is_bookmarked !== undefined
        ? options.is_bookmarked
        : Boolean(options.collection_id) ||
          !Boolean(previous?.is_bookmarked ?? previous?.metadata?.is_bookmarked);
    const collectionId =
      options.collection_id !== undefined
        ? options.collection_id
        : (previous?.collection_id ?? previous?.metadata?.collection_id ?? null);

    const basePhoto: ArchivedPhoto = previous || {
      id: `search-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      url,
      title: options.photoSeed?.title || null,
      destination: options.photoSeed?.destination || null,
      search_term: options.photoSeed?.search_term || null,
      source: options.photoSeed?.source || "generated",
      created_at: new Date().toISOString(),
      metadata: options.photoSeed?.metadata || {},
    };
    const updatedPhoto: ArchivedPhoto = {
      ...basePhoto,
      is_bookmarked: isBookmarked,
      collection_id: collectionId,
      metadata: {
        ...(basePhoto.metadata || {}),
        is_bookmarked: isBookmarked,
        collection_id: collectionId,
        ...(options.collection_name !== undefined
          ? { collection_name: options.collection_name }
          : {}),
      },
    };

    const updateLocalPhoto = (photo: ArchivedPhoto | null) => {
      set((state) => {
        const photos = photo
          ? state.photos.some((item) => item.url === url)
            ? state.photos.map((item) => (item.url === url ? photo : item))
            : [photo, ...state.photos]
          : state.photos.filter((item) => item.url !== url);
        writeLocalJson(LOCAL_PHOTOS_KEY, photos.slice(0, 250));
        return { photos };
      });
    };
    updateLocalPhoto(updatedPhoto);

    try {
      const response = await fetch("/api/photos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url,
          is_bookmarked: isBookmarked,
          collection_id: collectionId,
          collection_name: options.collection_name,
          title: updatedPhoto.title,
          destination: updatedPhoto.destination,
          search_term: updatedPhoto.search_term,
          source: updatedPhoto.source,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        updateLocalPhoto(previous || null);
        if (data.pendingMigration) set({ tableReady: false });
        return {
          ok: false,
          error: data.error || "Failed to update database.",
          ...(data.pendingMigration ? { pendingMigration: true } : {}),
        };
      }

      if (data.schemaReady === false) set({ schemaReady: false });
      if (data.photo?.id) updateLocalPhoto({ ...updatedPhoto, ...data.photo });
      return { ok: true };
    } catch (error) {
      updateLocalPhoto(previous || null);
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Failed to update database.",
      };
    }
  },
}));
