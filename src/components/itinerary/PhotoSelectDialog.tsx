"use client";

import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useDeferredValue,
  useRef,
} from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { uploadItineraryPhoto } from "@/lib/upload-itinerary-photo";
import { searchSiteCandidatePhotos } from "@/ai/flows/fetch-itinerary-images";
import {
  usePhotoArchiveStore,
  type ArchivedPhoto,
  type PhotoCollection,
} from "@/store/photoArchiveStore";
import {
  FolderArchive,
  Upload,
  Search,
  Check,
  Loader2,
  Image as ImageIcon,
  Sparkles,
  CloudUpload,
  RefreshCw,
  X,
  Bookmark,
  FolderPlus,
  ArrowUpDown,
  Plus,
  Trash2,
  AlertTriangle,
} from "@/components/icons";
import { useAuth } from "@/contexts/auth-context";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export type { ArchivedPhoto, PhotoCollection };

interface PhotoSelectDialogProps {
  open: boolean;
  onClose: () => void;
  onSelectPhoto: (url: string) => void;
  currentPhotoUrl?: string;
  dayNumber?: number;
  dayTitle?: string;
  destination?: string;
  itineraryKey?: string;
}

const PAGE_SIZE = 24;
const SEARCH_PAGE_SIZE = 8;

/**
 * Rewrites Wikimedia Commons `/thumb/.../<size>px-...` URLs to a compact 400px
 * thumbnail for fast grid rendering while leaving non-Wikimedia URLs untouched.
 */
function toArchiveThumbUrl(url: string, width: number = 400): string {
  if (!url || !url.includes("upload.wikimedia.org/wikipedia/commons/thumb/")) {
    return url;
  }
  return url.replace(/\/(\d+)px-([^/]+)$/, `/${width}px-$2`);
}

interface ArchivePhotoCardProps {
  item: ArchivedPhoto;
  isSelected: boolean;
  collectionName?: string | null;
  hideDefaultBadge?: boolean;
  onSelect: (url: string) => void;
  onBookmarkClick: (item: ArchivedPhoto) => void;
}

/** Memoized grid card to avoid unnecessary re-renders during selection/scrolling. */
const ArchivePhotoCard = React.memo(function ArchivePhotoCard({
  item,
  isSelected,
  collectionName,
  hideDefaultBadge = false,
  onSelect,
  onBookmarkClick,
}: ArchivePhotoCardProps) {
  const isBookmarked = Boolean(item.is_bookmarked ?? item.metadata?.is_bookmarked);
  const thumbUrl = toArchiveThumbUrl(item.url, 400);

  return (
    <div
      onClick={() => onSelect(item.url)}
      style={{ contentVisibility: "auto", containIntrinsicSize: "140px" }}
      className={cn(
        "group relative aspect-[4/3] rounded-xl overflow-hidden cursor-pointer border transition-[border-color,transform,box-shadow] duration-200 ease-out active:scale-[0.98] bg-slate-100 dark:bg-zinc-900",
        isSelected
          ? "border-primary ring-2 ring-primary/50 shadow-md"
          : "border-slate-200 dark:border-zinc-800 hover:border-slate-400 dark:hover:border-zinc-600"
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={thumbUrl}
        alt={item.title || "Archive photo"}
        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        loading="lazy"
        decoding="async"
      />

      {/* Source / Category Badge */}
      {(collectionName || !hideDefaultBadge) && (
        <span
          className={cn(
            "absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[9px] font-semibold tracking-wider uppercase shadow-sm max-w-[60%] truncate",
            collectionName
              ? "bg-amber-600/90 text-white"
              : item.source === "uploaded"
              ? "bg-emerald-600/90 text-white"
              : "bg-indigo-600/90 text-white"
          )}
        >
          {collectionName || (item.source === "uploaded" ? "Device" : "Generated")}
        </span>
      )}

      {/* Top-right actions: Score + Bookmark + Selected */}
      <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
        {typeof item.metadata?.score === "number" && !isSelected && (
          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-black/75 text-white">
            {Math.round(item.metadata.score)}
          </span>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onBookmarkClick(item);
          }}
          title="Bookmark or save to category"
          className={cn(
            "p-1 rounded-full transition-colors cursor-pointer shadow-sm",
            isBookmarked
              ? "bg-amber-500 text-white"
              : "bg-black/65 text-white/90 hover:bg-black/85 opacity-85 group-hover:opacity-100"
          )}
        >
          <Bookmark className={cn("w-3 h-3", isBookmarked && "fill-current")} />
        </button>
        {isSelected && (
          <div className="bg-primary text-primary-foreground rounded-full p-1 shadow-md">
            <Check className="w-3 h-3" />
          </div>
        )}
      </div>

      {/* Title Overlay */}
      {(item.title || item.destination) && (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-1.5 pt-4 pointer-events-none">
          <p className="text-[10px] text-white font-medium truncate">
            {item.title || item.destination}
          </p>
        </div>
      )}
    </div>
  );
});

export function PhotoSelectDialog({
  open,
  onClose,
  onSelectPhoto,
  currentPhotoUrl,
  dayNumber,
  dayTitle,
  destination,
  itineraryKey,
}: PhotoSelectDialogProps) {
  const { toast } = useToast();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<"archive" | "upload" | "search">("archive");

  // Shared store — fetched once per user & itinerary, never re-fetched on every dialog open
  const archivePhotos = usePhotoArchiveStore((s) => s.photos);
  const collections = usePhotoArchiveStore((s) => s.collections);
  const loadingArchive = usePhotoArchiveStore((s) => s.isLoading);
  const tableReady = usePhotoArchiveStore((s) => s.tableReady);
  const schemaReady = usePhotoArchiveStore((s) => s.schemaReady);
  const ensureLoaded = usePhotoArchiveStore((s) => s.ensureLoaded);
  const refreshArchive = usePhotoArchiveStore((s) => s.refresh);
  const addPhotosToStore = usePhotoArchiveStore((s) => s.addPhotos);
  const createCategory = usePhotoArchiveStore((s) => s.createCategory);
  const deleteCategory = usePhotoArchiveStore((s) => s.deleteCategory);
  const savePhotoToCollection = usePhotoArchiveStore((s) => s.savePhotoToCollection);

  // ── Filter & Sort State ──
  const [archiveSearch, setArchiveSearch] = useState("");
  const deferredSearch = useDeferredValue(archiveSearch);
  const [sourceFilter, setSourceFilter] = useState<"all" | "saved" | "uploaded" | "generated">("all");
  const [sortBy, setSortBy] = useState<"score_desc" | "newest" | "destination">("score_desc");
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | "all">("all");
  const [selectedUrl, setSelectedUrl] = useState<string | null>(currentPhotoUrl || null);

  // ── Category Creation & Bookmark Modal State ──
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [bookmarkTargetUrl, setBookmarkTargetUrl] = useState<string | null>(null);
  const [modalNewCategoryName, setModalNewCategoryName] = useState("");

  // ── Incremental Rendering for Smooth Scrolling ──
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // ── Upload State ──
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  // ── Search State ──
  const [searchQuery, setSearchQuery] = useState(dayTitle || destination || "");
  const [lastSearchedQuery, setLastSearchedQuery] = useState("");
  const [searchResults, setSearchResults] = useState<string[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [searchOffset, setSearchOffset] = useState(0);
  const [hasMoreSearch, setHasMoreSearch] = useState(false);
  const [bookmarkSeed, setBookmarkSeed] = useState<ArchivedPhoto | null>(null);

  // Load archive once per (user, itinerary) when dialog opens
  useEffect(() => {
    if (open) {
      ensureLoaded(itineraryKey ?? destination ?? null, user?.id ?? null);
      setSelectedUrl(currentPhotoUrl || null);
      setSelectedFile(null);
      setPreviewUrl(null);
      setBookmarkTargetUrl(null);
      setVisibleCount(PAGE_SIZE);
      if (dayTitle || destination) {
        setSearchQuery(dayTitle || destination || "");
      }
    }
  }, [open, currentPhotoUrl, dayTitle, destination, itineraryKey, user?.id, ensureLoaded]);

  // Reset pagination when filters change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [deferredSearch, sourceFilter, selectedCollectionId, sortBy]);

  // Lookup map for collection names & counts
  const { collectionNameById, collectionCounts } = useMemo(() => {
    const nameMap = new Map<string, string>();
    for (const c of collections) {
      nameMap.set(c.id, c.name);
    }
    const counts = new Map<string, number>();
    for (const p of archivePhotos) {
      const colId = p.collection_id ?? p.metadata?.collection_id;
      if (colId) {
        counts.set(colId, (counts.get(colId) || 0) + 1);
      }
    }
    return { collectionNameById: nameMap, collectionCounts: counts };
  }, [collections, archivePhotos]);

  // Filtered & Sorted Archive Photos
  const filteredArchive = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const filtered = archivePhotos.filter((item) => {
      const isBookmarked = Boolean(item.is_bookmarked ?? item.metadata?.is_bookmarked);
      const itemColId = item.collection_id ?? item.metadata?.collection_id ?? null;

      if (sourceFilter === "saved" && !isBookmarked) return false;
      if ((sourceFilter === "uploaded" || sourceFilter === "generated") && item.source !== sourceFilter) {
        return false;
      }
      if (selectedCollectionId !== "all" && itemColId !== selectedCollectionId) {
        return false;
      }
      if (!q) return true;
      return Boolean(
        item.title?.toLowerCase().includes(q) ||
          item.destination?.toLowerCase().includes(q) ||
          item.search_term?.toLowerCase().includes(q)
      );
    });

    const sorted = [...filtered];
    if (sortBy === "score_desc") {
      sorted.sort((a, b) => {
        const bBook = Boolean(b.is_bookmarked ?? b.metadata?.is_bookmarked) ? 1 : 0;
        const aBook = Boolean(a.is_bookmarked ?? a.metadata?.is_bookmarked) ? 1 : 0;
        if (bBook !== aBook) return bBook - aBook;
        return Number(b.metadata?.score ?? -1) - Number(a.metadata?.score ?? -1);
      });
    } else if (sortBy === "destination") {
      sorted.sort((a, b) =>
        (a.destination || a.title || "").localeCompare(b.destination || b.title || "")
      );
    } else {
      sorted.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
    }
    return sorted;
  }, [archivePhotos, deferredSearch, sourceFilter, selectedCollectionId, sortBy]);

  const visibleArchive = useMemo(
    () => filteredArchive.slice(0, visibleCount),
    [filteredArchive, visibleCount]
  );

  // IntersectionObserver for smooth incremental rendering as user scrolls
  useEffect(() => {
    if (!open || activeTab !== "archive") return;
    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) =>
            prev < filteredArchive.length ? prev + PAGE_SIZE : prev
          );
        }
      },
      { rootMargin: "200px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [open, activeTab, filteredArchive.length]);

  // O(1) lookup map from URL -> ArchivedPhoto so Search cards reflect live bookmark/category state
  const archiveByUrl = useMemo(() => {
    const map = new Map<string, ArchivedPhoto>();
    for (const p of archivePhotos) {
      map.set(p.url, p);
    }
    return map;
  }, [archivePhotos]);

  // Memoize Search card item objects so typing in searchQuery or selecting one photo
  // does not recreate references and re-render all Search cards.
  const searchCardItems = useMemo<ArchivedPhoto[]>(() => {
    const label = lastSearchedQuery || null;
    const dest = destination || label || null;
    return searchResults.map((url) => {
      const archived = archiveByUrl.get(url);
      if (archived) return archived;
      return {
        id: `search-preview-${url}`,
        url,
        title: label,
        destination: dest,
        search_term: label,
        source: "generated",
      };
    });
  }, [searchResults, archiveByUrl, lastSearchedQuery, destination]);

  const bookmarkTarget = useMemo(() => {
    if (!bookmarkTargetUrl) return null;
    return archiveByUrl.get(bookmarkTargetUrl) || bookmarkSeed || null;
  }, [bookmarkTargetUrl, archiveByUrl, bookmarkSeed]);

  const handleCardSelect = useCallback((url: string) => {
    setSelectedUrl(url);
  }, []);

  const handleCardBookmarkClick = useCallback((item: ArchivedPhoto) => {
    setBookmarkSeed(item);
    setBookmarkTargetUrl(item.url);
  }, []);

  // Handle file drop / select for device upload
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast({
        variant: "destructive",
        title: "Invalid file type",
        description: "Please select an image file (PNG, JPG, WEBP).",
      });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast({
        variant: "destructive",
        title: "File too large",
        description: "Please select an image under 5MB.",
      });
      return;
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  // Upload file from device and apply
  const handleConfirmUpload = async () => {
    if (!selectedFile) return;

    setIsUploading(true);
    try {
      const publicUrl = await uploadItineraryPhoto(selectedFile);

      const newItem: ArchivedPhoto = {
        id: `upload-${Date.now()}`,
        url: publicUrl,
        title: selectedFile.name.replace(/\.[^/.]+$/, ""),
        destination: destination || null,
        source: "uploaded",
        created_at: new Date().toISOString(),
      };
      addPhotosToStore([newItem]);

      onSelectPhoto(publicUrl);
      toast({
        title: "Photo updated & saved to archive",
        description: "The photo has been added to your permanent archive.",
      });
      onClose();
    } catch (err: any) {
      console.error("[PhotoSelectDialog] Device upload failed:", err);
      toast({
        variant: "destructive",
        title: "Upload failed",
        description: err?.message || "Could not upload image from device.",
      });
    } finally {
      setIsUploading(false);
    }
  };

  // Handle Online Sights Search
  const handleOnlineSearch = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setIsSearching(true);
    setLastSearchedQuery(q);
    setSearchOffset(0);
    setHasMoreSearch(false);
    try {
      const results = await searchSiteCandidatePhotos(
        q,
        destination,
        SEARCH_PAGE_SIZE,
        undefined,
        0
      );
      const unique = Array.from(new Set(results || [])).slice(0, SEARCH_PAGE_SIZE);
      setSearchResults(unique);
      setHasMoreSearch(unique.length >= SEARCH_PAGE_SIZE);
    } catch (err) {
      console.error("[PhotoSelectDialog] Online search failed:", err);
      setSearchResults([]);
      setHasMoreSearch(false);
    } finally {
      setIsSearching(false);
    }
  };

  // Load next page of Search Sights results
  const handleLoadMoreSearch = async () => {
    const q = (lastSearchedQuery || searchQuery).trim();
    if (!q || isLoadingMore) return;
    const nextOffset = searchOffset + SEARCH_PAGE_SIZE;
    setIsLoadingMore(true);
    try {
      const more = await searchSiteCandidatePhotos(
        q,
        destination,
        SEARCH_PAGE_SIZE + 4,
        undefined,
        nextOffset
      );
      const existingSet = new Set(searchResults);
      const fresh = (more || [])
        .filter((u) => u && !existingSet.has(u))
        .slice(0, SEARCH_PAGE_SIZE);
      if (fresh.length > 0) {
        setSearchResults((prev) => [...prev, ...fresh]);
      }
      setSearchOffset(nextOffset);
      setHasMoreSearch(fresh.length > 0);
    } catch (err) {
      console.error("[PhotoSelectDialog] Load more failed:", err);
      setHasMoreSearch(false);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleApplySelected = () => {
    if (!selectedUrl) return;
    onSelectPhoto(selectedUrl);
    toast({
      title: "Photo applied",
      description: "Itinerary photo updated successfully.",
    });
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-w-[calc(100vw-1rem)] sm:max-w-4xl w-full p-0 overflow-hidden bg-white dark:bg-zinc-950 border-slate-200 dark:border-zinc-800 shadow-2xl rounded-2xl h-[90vh] max-h-[780px] flex flex-col">
        {/* Consolidated Header + Tab Switcher */}
        <DialogHeader className="px-4 py-2.5 pr-11 border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/60 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <DialogTitle className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-primary shrink-0" />
              <span className="truncate max-w-[200px] sm:max-w-[260px]">
                {dayTitle || destination || "Itinerary Photo"}
              </span>
              {dayNumber !== undefined && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold shrink-0">
                  Day {dayNumber}
                </span>
              )}
            </DialogTitle>

            <div className="flex items-center bg-slate-200/70 dark:bg-zinc-950/70 p-0.5 rounded-xl gap-0.5">
              <button
                type="button"
                onClick={() => setActiveTab("archive")}
                className={cn(
                  "py-1.5 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-all duration-150 cursor-pointer",
                  activeTab === "archive"
                    ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-sm"
                    : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                )}
              >
                <FolderArchive className="w-3.5 h-3.5 text-primary" />
                <span>Archive</span>
                <span className="text-[10px] px-1.5 rounded-full bg-slate-200/80 dark:bg-zinc-700 font-bold">
                  {archivePhotos.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("upload")}
                className={cn(
                  "py-1.5 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-all duration-150 cursor-pointer",
                  activeTab === "upload"
                    ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-sm"
                    : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                )}
              >
                <Upload className="w-3.5 h-3.5 text-emerald-500" />
                <span>Device</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("search")}
                className={cn(
                  "py-1.5 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-all duration-150 cursor-pointer",
                  activeTab === "search"
                    ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-sm"
                    : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                )}
              >
                <Search className="w-3.5 h-3.5 text-blue-500" />
                <span>Search</span>
              </button>
            </div>
          </div>
        </DialogHeader>

        {/* Compact Sticky Archive Filter & Category Toolbar */}
        {activeTab === "archive" && (
          <div className="px-4 py-2 border-b border-slate-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 space-y-1.5 shrink-0">
            <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
                <input
                  type="text"
                  value={archiveSearch}
                  onChange={(e) => setArchiveSearch(e.target.value)}
                  placeholder="Search by destination, landmark, or title..."
                  className="w-full bg-slate-50 dark:bg-zinc-900 border border-slate-300 dark:border-zinc-800 rounded-xl pl-9 pr-8 py-1.5 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary"
                />
                {archiveSearch && (
                  <button
                    type="button"
                    onClick={() => setArchiveSearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1 self-start sm:self-auto">
                {(["all", "saved", "generated", "uploaded"] as const).map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setSourceFilter(filter)}
                    className={cn(
                      "px-2.5 py-1.5 rounded-lg text-[11px] font-medium capitalize transition-colors cursor-pointer flex items-center gap-1",
                      sourceFilter === filter
                        ? "bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                        : "bg-slate-100 dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 hover:bg-slate-200 dark:hover:bg-zinc-800"
                    )}
                  >
                    {filter === "saved" && <Bookmark className="w-3 h-3 fill-current" />}
                    {filter === "saved" ? "Saved" : filter}
                  </button>
                ))}

                <div className="relative flex items-center">
                  <ArrowUpDown className="w-3 h-3 absolute left-2 text-slate-500 pointer-events-none" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    aria-label="Sort archive photos"
                    className="bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-800 rounded-lg pl-6 pr-2 py-1.5 text-[11px] font-medium focus:outline-none cursor-pointer"
                  >
                    <option value="score_desc">Best Score</option>
                    <option value="newest">Newest</option>
                    <option value="destination">A–Z Place</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => refreshArchive(itineraryKey ?? destination ?? null, user?.id ?? null)}
                  title="Sync archive from database"
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 hover:bg-slate-200 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <RefreshCw className={cn("w-3.5 h-3.5", loadingArchive && "animate-spin")} />
                </button>
              </div>
            </div>

            {(!tableReady || !schemaReady) && (
              <div className="px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Photo bookmark tables/columns are not yet created in Supabase. Run the photo archive &amp; collections SQL migration so bookmarks sync across devices.
                </span>
              </div>
            )}

            {/* Category / Collection Strip (Instagram Saved style) */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedCollectionId("all")}
                className={cn(
                  "px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border transition-colors cursor-pointer",
                  selectedCollectionId === "all"
                    ? "bg-primary/15 border-primary/40 text-primary"
                    : "bg-slate-50 dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 hover:border-slate-300"
                )}
              >
                All Categories ({archivePhotos.length})
              </button>
              {collections.map((col) => {
                const count = collectionCounts.get(col.id) || 0;
                const isActive = selectedCollectionId === col.id;
                return (
                  <div
                    key={col.id}
                    className={cn(
                      "group/cat inline-flex items-center gap-1 rounded-full border transition-colors pr-1.5",
                      isActive
                        ? "bg-primary/15 border-primary/40 text-primary"
                        : "bg-slate-50 dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 hover:border-slate-300"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedCollectionId(col.id)}
                      className="pl-2.5 py-1 text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                    >
                      {col.name} ({count})
                    </button>
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        if (selectedCollectionId === col.id) setSelectedCollectionId("all");
                        const res = await deleteCategory(col.id);
                        if (!res.ok) {
                          toast({
                            variant: "destructive",
                            title: "Could not delete category",
                            description: res.error || "Database update failed.",
                          });
                        }
                      }}
                      title={`Delete ${col.name}`}
                      className="opacity-100 md:opacity-0 md:group-hover/cat:opacity-100 p-0.5 rounded-full hover:bg-red-500/15 hover:text-red-500 transition-opacity cursor-pointer"
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  </div>
                );
              })}
              {isCreatingCategory ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const name = newCategoryName.trim();
                    if (!name) return;
                    setNewCategoryName("");
                    setIsCreatingCategory(false);
                    const result = await createCategory(name);
                    if (result.collection) {
                      setSelectedCollectionId(result.collection.id);
                      toast({
                        title: "Category created",
                        description: `"${result.collection.name}" is ready for saving photos.`,
                      });
                    } else {
                      toast({
                        variant: "destructive",
                        title: "Failed to create category",
                        description: result.error || "Could not save category to database.",
                      });
                    }
                  }}
                  className="flex items-center gap-1 shrink-0"
                >
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="Category name..."
                    autoFocus
                    className="w-32 bg-white dark:bg-zinc-900 border border-primary/50 rounded-full px-2.5 py-0.5 text-[11px] text-slate-900 dark:text-zinc-100 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!newCategoryName.trim()}
                    className="px-2 py-0.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold disabled:opacity-50 cursor-pointer"
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsCreatingCategory(false);
                      setNewCategoryName("");
                    }}
                    className="text-slate-400 hover:text-slate-600 p-0.5"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsCreatingCategory(true)}
                  className="px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border border-dashed border-slate-300 dark:border-zinc-700 text-slate-600 dark:text-zinc-400 hover:text-primary hover:border-primary/50 flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <FolderPlus className="w-3 h-3" />
                  New Category
                </button>
              )}
            </div>
          </div>
        )}

        {/* Sticky Search Toolbar (mirrors Archive toolbar for smooth scroll) */}
        {activeTab === "search" && (
          <div className="px-4 py-2 border-b border-slate-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shrink-0">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleOnlineSearch()}
                  placeholder="Enter landmark or attraction (e.g. Rohtang Pass, Baga Beach)..."
                  className="w-full bg-slate-50 dark:bg-zinc-900 border border-slate-300 dark:border-zinc-800 rounded-xl pl-9 pr-8 py-1.5 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={handleOnlineSearch}
                disabled={isSearching || !searchQuery.trim()}
                className="bg-primary text-primary-foreground font-semibold px-4 py-1.5 rounded-xl text-xs flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50 transition-all cursor-pointer shrink-0"
              >
                {isSearching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                <span>Search</span>
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Tab Body */}
        <div className="relative flex-1 overflow-y-auto p-3.5">
          {/* ── TAB 1: ARCHIVE ── */}
          {activeTab === "archive" && (
            <>
              {loadingArchive && archivePhotos.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 gap-2 text-slate-500 text-xs">
                  <Loader2 className="w-6 h-6 animate-spin text-primary" />
                  <span>Loading your photo archive...</span>
                </div>
              ) : filteredArchive.length > 0 ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                    {visibleArchive.map((item) => {
                      const colId = item.collection_id ?? item.metadata?.collection_id;
                      const colName = colId
                        ? collectionNameById.get(colId) ||
                          item.metadata?.collection_name ||
                          null
                        : null;
                      return (
                        <ArchivePhotoCard
                          key={item.url}
                          item={item}
                          isSelected={selectedUrl === item.url}
                          collectionName={colName}
                          onSelect={handleCardSelect}
                          onBookmarkClick={handleCardBookmarkClick}
                        />
                      );
                    })}
                  </div>
                  {visibleCount < filteredArchive.length && (
                    <div
                      ref={sentinelRef}
                      className="py-4 flex items-center justify-center gap-3 text-[11px] text-slate-500 dark:text-zinc-400"
                    >
                      <span>
                        Showing {visibleArchive.length} of {filteredArchive.length} photos
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setVisibleCount((prev) =>
                            Math.min(filteredArchive.length, prev + PAGE_SIZE)
                          )
                        }
                        className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-100 font-semibold transition-colors cursor-pointer"
                      >
                        Show more
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-center py-16 px-4 border border-dashed border-slate-300 dark:border-zinc-800 rounded-2xl bg-slate-50/50 dark:bg-zinc-900/30">
                  <FolderArchive className="w-10 h-10 mx-auto text-slate-400 mb-2 opacity-60" />
                  <p className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                    No photos match your current filter
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 max-w-sm mx-auto">
                    Generated itinerary photos and device uploads appear here automatically. Try clearing your search or switching category.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab("upload")}
                    className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" /> Upload Photo from Device
                  </button>
                </div>
              )}
            </>
          )}

          {/* ── TAB 2: UPLOAD FROM DEVICE ── */}
          {activeTab === "upload" && (
            <div className="space-y-4">
              <label
                htmlFor="device-file-input"
                className={cn(
                  "flex flex-col items-center justify-center py-12 px-6 border-2 border-dashed rounded-2xl gap-3 transition-colors cursor-pointer",
                  previewUrl
                    ? "border-emerald-500/50 bg-emerald-500/5 dark:bg-emerald-500/10"
                    : "border-slate-300 dark:border-zinc-800 hover:border-slate-400 dark:hover:border-zinc-700 bg-slate-50/50 dark:bg-zinc-900/30"
                )}
              >
                <input
                  id="device-file-input"
                  type="file"
                  accept="image/png, image/jpeg, image/webp"
                  onChange={handleFileChange}
                  disabled={isUploading}
                  className="hidden"
                />

                {previewUrl ? (
                  <div className="flex flex-col items-center gap-3">
                    <div className="relative w-48 h-32 rounded-xl overflow-hidden border-2 border-emerald-500/80 shadow-md">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={previewUrl} alt="Preview" className="w-full h-full object-cover" />
                    </div>
                    <div className="text-center">
                      <p className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                        {selectedFile?.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {((selectedFile?.size || 0) / 1024 / 1024).toFixed(2)} MB • Ready to upload
                      </p>
                    </div>
                    <span className="text-xs text-primary font-medium hover:underline">
                      Click to choose a different photo
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="w-14 h-14 rounded-2xl bg-white dark:bg-zinc-900 flex items-center justify-center text-primary shadow-sm">
                      <CloudUpload className="w-7 h-7" />
                    </div>
                    <div className="text-center">
                      <p className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                        Click or drag to upload from this device
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                        PNG, JPG, or WEBP up to 5MB
                      </p>
                    </div>
                    <span className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold shadow-sm">
                      Select Image
                    </span>
                  </>
                )}
              </label>

              <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center gap-2.5 text-[11px] text-amber-800 dark:text-amber-300">
                <Sparkles className="w-4 h-4 flex-shrink-0" />
                <span>
                  Photos uploaded from your device are securely saved to your permanent Photo Archive for this and future trips.
                </span>
              </div>
            </div>
          )}

          {/* ── TAB 3: SEARCH ONLINE SIGHTS ── */}
          {activeTab === "search" && (
            <div className="space-y-3">
              {isSearching ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {Array.from({ length: SEARCH_PAGE_SIZE }).map((_, i) => (
                    <div
                      key={i}
                      className="aspect-[4/3] rounded-xl bg-slate-200/70 dark:bg-zinc-800/70 animate-pulse"
                    />
                  ))}
                </div>
              ) : searchCardItems.length > 0 ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                    {searchCardItems.map((cardItem) => {
                      const colId = cardItem.collection_id ?? cardItem.metadata?.collection_id;
                      const colName = colId
                        ? collectionNameById.get(colId) ||
                          cardItem.metadata?.collection_name ||
                          null
                        : null;
                      return (
                        <ArchivePhotoCard
                          key={cardItem.url}
                          item={cardItem}
                          isSelected={selectedUrl === cardItem.url}
                          collectionName={colName}
                          hideDefaultBadge
                          onSelect={handleCardSelect}
                          onBookmarkClick={handleCardBookmarkClick}
                        />
                      );
                    })}
                  </div>

                  <div className="py-3 flex items-center justify-center gap-3 text-[11px] text-slate-500 dark:text-zinc-400">
                    <span>Showing {searchCardItems.length} results</span>
                    {hasMoreSearch && (
                      <button
                        type="button"
                        onClick={handleLoadMoreSearch}
                        disabled={isLoadingMore}
                        className="px-3.5 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-100 font-semibold transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                      >
                        {isLoadingMore && <Loader2 className="w-3 h-3 animate-spin" />}
                        <span>{isLoadingMore ? "Loading..." : "Load more"}</span>
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div className="text-center py-12 px-4 border border-dashed border-slate-300 dark:border-zinc-800 rounded-2xl bg-slate-50/50 dark:bg-zinc-900/30 text-slate-500 text-xs">
                  Type a landmark name above and click Search to view photos.
                </div>
              )}
            </div>
          )}

          {/* Instagram-style "Save to Category" Overlay Sheet (shared by Archive & Search tabs) */}
          {bookmarkTarget && (
            <div
              onClick={() => setBookmarkTargetUrl(null)}
              className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 animate-in fade-in duration-150"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl p-4 space-y-3 animate-in zoom-in-95 fade-in duration-150"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={toArchiveThumbUrl(bookmarkTarget.url, 200)}
                      alt=""
                      className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-zinc-700 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                        Save to Category
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                        {bookmarkTarget.title || bookmarkTarget.destination || "Photo"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBookmarkTargetUrl(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto py-1">
                  <button
                    type="button"
                    onClick={async () => {
                      const currentlySaved = Boolean(
                        bookmarkTarget.is_bookmarked ?? bookmarkTarget.metadata?.is_bookmarked
                      );
                      const result = await savePhotoToCollection(bookmarkTarget.url, {
                        is_bookmarked: !currentlySaved,
                        collection_id: currentlySaved
                          ? null
                          : (bookmarkTarget.collection_id ?? null),
                        photoSeed: bookmarkSeed || undefined,
                      });
                      if (!result.ok) {
                        toast({
                          variant: "destructive",
                          title: "Could not save bookmark",
                          description: result.error || "Failed to update database.",
                        });
                      } else {
                        toast({
                          title: !currentlySaved ? "Photo bookmarked" : "Bookmark removed",
                          description: !currentlySaved
                            ? "Saved to your account across devices."
                            : "Removed from your saved photos.",
                        });
                      }
                    }}
                    className={cn(
                      "px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border cursor-pointer transition-colors",
                      Boolean(
                        bookmarkTarget.is_bookmarked ?? bookmarkTarget.metadata?.is_bookmarked
                      )
                        ? "bg-amber-500/20 border-amber-500/40 text-amber-700 dark:text-amber-300"
                        : "bg-slate-50 dark:bg-zinc-800 border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300"
                    )}
                  >
                    <Bookmark
                      className={cn(
                        "w-3.5 h-3.5",
                        Boolean(
                          bookmarkTarget.is_bookmarked ?? bookmarkTarget.metadata?.is_bookmarked
                        ) && "fill-current"
                      )}
                    />
                    {Boolean(
                      bookmarkTarget.is_bookmarked ?? bookmarkTarget.metadata?.is_bookmarked
                    )
                      ? "Bookmarked"
                      : "Quick Bookmark"}
                  </button>

                  {collections.map((col) => {
                    const active =
                      (bookmarkTarget.collection_id ??
                        bookmarkTarget.metadata?.collection_id) === col.id;
                    return (
                      <button
                        key={col.id}
                        type="button"
                        onClick={async () => {
                          const result = await savePhotoToCollection(bookmarkTarget.url, {
                            is_bookmarked: true,
                            collection_id: active ? null : col.id,
                            collection_name: active ? null : col.name,
                            photoSeed: bookmarkSeed || undefined,
                          });
                          if (!result.ok) {
                            toast({
                              variant: "destructive",
                              title: "Could not save to category",
                              description: result.error || "Failed to update database.",
                            });
                            return;
                          }
                          if (!active) {
                            toast({
                              title: `Saved to "${col.name}"`,
                              description: "Photo added to your category.",
                            });
                          }
                        }}
                        className={cn(
                          "px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 border cursor-pointer transition-colors",
                          active
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-slate-50 dark:bg-zinc-800 border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 hover:border-primary/50"
                        )}
                      >
                        {active && <Check className="w-3 h-3" />}
                        {col.name}
                      </button>
                    );
                  })}
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const name = modalNewCategoryName.trim();
                    if (!name) return;
                    setModalNewCategoryName("");
                    const catResult = await createCategory(name);
                    if (!catResult.collection) {
                      toast({
                        variant: "destructive",
                        title: "Failed to create category",
                        description: catResult.error || "Could not save category to database.",
                      });
                      return;
                    }
                    const saveResult = await savePhotoToCollection(bookmarkTarget.url, {
                      is_bookmarked: true,
                      collection_id: catResult.collection.id,
                      collection_name: catResult.collection.name,
                      photoSeed: bookmarkSeed || undefined,
                    });
                    if (!saveResult.ok) {
                      toast({
                        variant: "destructive",
                        title: "Could not save photo to category",
                        description: saveResult.error || "Category created, but photo bookmark failed.",
                      });
                      return;
                    }
                    toast({
                      title: `Saved to "${catResult.collection.name}"`,
                      description: "Category created and photo saved.",
                    });
                  }}
                  className="flex gap-1.5 pt-1 border-t border-slate-200 dark:border-zinc-800"
                >
                  <input
                    type="text"
                    value={modalNewCategoryName}
                    onChange={(e) => setModalNewCategoryName(e.target.value)}
                    placeholder="New category (e.g. Manali Sunset, Temples)..."
                    className="flex-1 bg-slate-50 dark:bg-zinc-950 border border-slate-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-primary"
                  />
                  <button
                    type="submit"
                    disabled={!modalNewCategoryName.trim()}
                    className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create &amp; Save
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>

        {/* Compact Footer */}
        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/60 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold transition-colors cursor-pointer"
          >
            Cancel
          </button>

          {activeTab === "upload" ? (
            <button
              type="button"
              onClick={handleConfirmUpload}
              disabled={!selectedFile || isUploading}
              className="px-5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 disabled:opacity-40 transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              {isUploading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Uploading to Archive...</span>
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload & Apply Photo</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleApplySelected}
              disabled={!selectedUrl}
              className="px-5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 disabled:opacity-40 transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Use Selected Photo</span>
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
