"use client";

import React, { useState, useEffect, useCallback } from "react";
import { searchSiteCandidatePhotos } from "@/ai/flows/fetch-itinerary-images";
import { uploadItineraryPhoto } from "@/lib/upload-itinerary-photo";
import { Search, Upload, Link as LinkIcon, Loader2, X, Check, FolderArchive, RefreshCw, Bookmark } from "@/components/icons";

interface ImagePickerProps {
    open: boolean;
    onClose: () => void;
    onSelectImage: (url: string) => void;
    title?: string;
    initialQuery?: string;
}

interface ArchivedPhoto {
    id: string;
    url: string;
    title?: string | null;
    destination?: string | null;
    source?: string;
    is_bookmarked?: boolean;
    metadata?: { is_bookmarked?: boolean; [key: string]: any } | null;
}

export function ImagePicker({
    open,
    onClose,
    onSelectImage,
    title = "Choose Image",
    initialQuery = "travel destination",
}: ImagePickerProps) {
    const [tab, setTab] = useState<"archive" | "search" | "upload" | "url">("archive");
    const [searchQuery, setSearchQuery] = useState(initialQuery);
    const [images, setImages] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [customUrl, setCustomUrl] = useState("");
    const [selectedUrl, setSelectedUrl] = useState<string | null>(null);

    // Archive state
    const [archivePhotos, setArchivePhotos] = useState<ArchivedPhoto[]>([]);
    const [loadingArchive, setLoadingArchive] = useState(false);
    const [archiveSearch, setArchiveSearch] = useState("");
    const [archiveSavedOnly, setArchiveSavedOnly] = useState(false);

    const fetchArchive = useCallback(async () => {
        setLoadingArchive(true);
        try {
            const res = await fetch("/api/photos?limit=250", { cache: "no-store" });
            if (res.ok) {
                const data = await res.json();
                const serverList: ArchivedPhoto[] = data.photos || [];
                const map = new Map<string, ArchivedPhoto>();
                for (const p of serverList) {
                    if (p?.url && !map.has(p.url)) {
                        map.set(p.url, p);
                    }
                }
                setArchivePhotos(Array.from(map.values()));
            }
        } catch (e) {
            console.error("Failed to load archive:", e);
        } finally {
            setLoadingArchive(false);
        }
    }, []);

    // Initial search when opened
    useEffect(() => {
        if (open) {
            fetchArchive();
            if (initialQuery) {
                setSearchQuery(initialQuery);
                handleSearch(initialQuery);
            }
        }
    }, [open, initialQuery, fetchArchive]);

    const handleSearch = async (query: string) => {
        if (!query.trim()) return;
        setLoading(true);
        try {
            const urls = await searchSiteCandidatePhotos(query.trim(), undefined, 30);
            setImages(urls || []);
        } catch (err) {
            console.error("Site photo search failed:", err);
            setImages([]);
        } finally {
            setLoading(false);
        }
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploading(true);
        try {
            const uploadedUrl = await uploadItineraryPhoto(file);
            onSelectImage(uploadedUrl);
            onClose();
        } catch (err: any) {
            console.error("Upload failed:", err);
            alert(err?.message || "Upload failed");
        } finally {
            setUploading(false);
        }
    };

    const handleConfirmCustomUrl = () => {
        if (!customUrl.trim()) return;
        onSelectImage(customUrl.trim());
        onClose();
    };

    if (!open) return null;

    const filteredArchive = archivePhotos.filter((p) => {
        const isBookmarked = Boolean(p.is_bookmarked ?? p.metadata?.is_bookmarked);
        if (archiveSavedOnly && !isBookmarked) return false;
        if (!archiveSearch.trim()) return true;
        const q = archiveSearch.toLowerCase();
        return (
            p.title?.toLowerCase().includes(q) ||
            p.destination?.toLowerCase().includes(q)
        );
    });

    return (
        <div
            className="fixed inset-0 z-[10000] bg-black/70 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
            onClick={onClose}
        >
            <div
                className="bg-white dark:bg-zinc-950 border border-slate-300 dark:border-zinc-800 rounded-2xl w-full max-w-xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between bg-slate-50/80 dark:bg-zinc-950/80">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100 tracking-tight">
                        {title}
                    </h3>
                    <button
                        onClick={onClose}
                        className="text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Tabs */}
                <div className="flex border-b border-slate-200 dark:border-zinc-800 bg-slate-100/50 dark:bg-zinc-900/50 p-1 gap-1 overflow-x-auto no-scrollbar shrink-0">
                    <button
                        onClick={() => setTab("archive")}
                        className={`flex-1 min-w-fit whitespace-nowrap shrink-0 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            tab === "archive"
                                ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-sm"
                                : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 hover:bg-slate-100/50 dark:hover:bg-zinc-800/40"
                        }`}
                    >
                        <FolderArchive size={14} className="text-primary" /> Archive ({archivePhotos.length})
                    </button>
                    <button
                        onClick={() => setTab("search")}
                        className={`flex-1 min-w-fit whitespace-nowrap shrink-0 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            tab === "search"
                                ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-sm"
                                : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 hover:bg-slate-100/50 dark:hover:bg-zinc-800/40"
                        }`}
                    >
                        <Search size={14} /> Search Sights
                    </button>
                    <button
                        onClick={() => setTab("upload")}
                        className={`flex-1 min-w-fit whitespace-nowrap shrink-0 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            tab === "upload"
                                ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-sm"
                                : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 hover:bg-slate-100/50 dark:hover:bg-zinc-800/40"
                        }`}
                    >
                        <Upload size={14} /> Upload Device
                    </button>
                    <button
                        onClick={() => setTab("url")}
                        className={`flex-1 min-w-fit whitespace-nowrap shrink-0 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            tab === "url"
                                ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-sm"
                                : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 hover:bg-slate-100/50 dark:hover:bg-zinc-800/40"
                        }`}
                    >
                        <LinkIcon size={14} /> URL
                    </button>
                </div>

                {/* Tab Body */}
                <div className="p-3.5 sm:p-5 overflow-y-auto flex-1 space-y-4">
                    {/* ARCHIVE TAB */}
                    {tab === "archive" && (
                        <div className="space-y-3">
                            <div className="flex flex-wrap sm:flex-nowrap gap-2 items-center">
                                <input
                                    type="text"
                                    value={archiveSearch}
                                    onChange={(e) => setArchiveSearch(e.target.value)}
                                    placeholder="Filter by destination or sight..."
                                    className="flex-1 min-w-[160px] bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-primary transition-colors"
                                />
                                <button
                                    type="button"
                                    onClick={() => setArchiveSavedOnly((v) => !v)}
                                    className={`px-2.5 py-2 border rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer shrink-0 ${
                                        archiveSavedOnly
                                            ? "bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-300"
                                            : "border-slate-300 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
                                    }`}
                                    title="Show bookmarked photos only"
                                >
                                    <Bookmark size={13} className={archiveSavedOnly ? "fill-current" : ""} />
                                    Saved
                                </button>
                                <button
                                    onClick={fetchArchive}
                                    className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-400 shrink-0"
                                    title="Refresh"
                                >
                                    <RefreshCw size={14} className={loadingArchive ? "animate-spin" : ""} />
                                </button>
                            </div>

                            {loadingArchive ? (
                                <div className="text-center py-12 text-slate-500 text-xs">
                                    <Loader2 size={18} className="animate-spin mx-auto mb-2 text-primary" />
                                    Loading archived photos...
                                </div>
                            ) : filteredArchive.length > 0 ? (
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[350px] overflow-y-auto pr-1">
                                    {filteredArchive.map((item, idx) => {
                                        const isBookmarked = Boolean(item.is_bookmarked ?? item.metadata?.is_bookmarked);
                                        return (
                                        <div
                                            key={item.id || idx}
                                            onClick={() => setSelectedUrl(item.url)}
                                            className={`relative aspect-[4/3] rounded-xl overflow-hidden cursor-pointer border group transition-all duration-200 ${
                                                selectedUrl === item.url
                                                    ? "border-primary ring-2 ring-primary/40 scale-[1.02]"
                                                    : "border-slate-200 dark:border-zinc-800/80 hover:border-slate-300 dark:hover:border-zinc-700"
                                            }`}
                                        >
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img
                                                src={item.url}
                                                alt={item.title || "Archive item"}
                                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                                loading="lazy"
                                            />
                                            {isBookmarked && (
                                                <div className="absolute top-2 left-2 bg-amber-500 text-white rounded-full p-1 shadow-md">
                                                    <Bookmark size={10} className="fill-current" />
                                                </div>
                                            )}
                                            {selectedUrl === item.url && (
                                                <div className="absolute top-2 right-2 bg-primary text-primary-foreground rounded-full p-1 shadow-md">
                                                    <Check size={12} />
                                                </div>
                                            )}
                                        </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="text-center py-12 text-slate-500 text-xs">
                                    No photos in your archive yet. Upload one or generate itineraries to build your archive.
                                </div>
                            )}
                        </div>
                    )}

                    {/* SEARCH TAB */}
                    {tab === "search" && (
                        <div className="space-y-4">
                            <div className="flex flex-col min-[400px]:flex-row gap-2">
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    onKeyDown={(e) => e.key === "Enter" && handleSearch(searchQuery)}
                                    placeholder="Search sights, monuments, beaches (e.g. Amber Fort, Baga Beach)..."
                                    className="flex-1 min-w-0 bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400 dark:focus:border-zinc-600 transition-colors"
                                />
                                <button
                                    onClick={() => handleSearch(searchQuery)}
                                    disabled={loading}
                                    className="bg-primary text-primary-foreground font-semibold px-4 py-2 rounded-xl text-xs flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition-all cursor-pointer shrink-0"
                                >
                                    {loading ? <Loader2 size={15} className="animate-spin" /> : "Search"}
                                </button>
                            </div>

                            {loading ? (
                                <div className="text-center py-12 text-slate-600 dark:text-zinc-400 text-xs font-medium">
                                    Searching Wikipedia & Travel Commons for authentic photos...
                                </div>
                            ) : images.length > 0 ? (
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                                    {images.map((imgUrl, idx) => (
                                        <div
                                            key={idx}
                                            onClick={() => setSelectedUrl(imgUrl)}
                                            className={`relative aspect-[4/3] rounded-xl overflow-hidden cursor-pointer border group transition-all duration-200 ${
                                                selectedUrl === imgUrl
                                                    ? "border-primary ring-2 ring-primary/40 scale-[1.02]"
                                                    : "border-slate-200 dark:border-zinc-800/80 hover:border-slate-300 dark:hover:border-zinc-700"
                                            }`}
                                        >
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img
                                                src={imgUrl}
                                                alt="Search result"
                                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                                loading="lazy"
                                            />
                                            {selectedUrl === imgUrl && (
                                                <div className="absolute top-2 right-2 bg-primary text-primary-foreground rounded-full p-1 shadow-md">
                                                    <Check size={12} />
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-center py-12 text-slate-500 dark:text-zinc-500 text-xs">
                                    No photos found. Try another search term.
                                </div>
                            )}
                        </div>
                    )}

                    {/* UPLOAD TAB */}
                    {tab === "upload" && (
                        <div className="flex flex-col items-center justify-center py-12 px-4 border-2 border-dashed border-slate-300 dark:border-zinc-800 hover:border-slate-400 dark:hover:border-zinc-700 rounded-2xl gap-3 transition-colors bg-slate-50/50 dark:bg-transparent">
                            <div className="w-12 h-12 rounded-xl bg-white dark:bg-zinc-900 flex items-center justify-center text-slate-700 dark:text-zinc-300">
                                <Upload size={22} />
                            </div>
                            <div className="text-center">
                                <p className="text-xs font-semibold text-slate-900 dark:text-zinc-200">
                                    Upload an image from your device
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-zinc-500 mt-1">
                                    PNG, JPG, WEBP up to 5MB (automatically saved to archive)
                                </p>
                            </div>
                            <label className="mt-2 bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-200 border border-slate-300 dark:border-zinc-800 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-2 transition-all active:scale-95">
                                {uploading ? <Loader2 size={15} className="animate-spin" /> : "Choose File"}
                                <input
                                    type="file"
                                    accept="image/*"
                                    onChange={handleFileUpload}
                                    disabled={uploading}
                                    className="hidden"
                                />
                            </label>
                        </div>
                    )}

                    {/* URL TAB */}
                    {tab === "url" && (
                        <div className="space-y-3">
                            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                                Image Web Address (URL)
                            </label>
                            <input
                                type="url"
                                value={customUrl}
                                onChange={(e) => setCustomUrl(e.target.value)}
                                placeholder="https://images.unsplash.com/..."
                                className="w-full bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-slate-400 dark:focus:border-zinc-600 transition-colors"
                            />
                            {customUrl.trim() && (
                                <div className="rounded-xl overflow-hidden max-h-48 border border-slate-200 dark:border-zinc-800">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={customUrl}
                                        alt="Preview"
                                        className="w-full h-48 object-cover"
                                        onError={(e) => {
                                            (e.target as HTMLElement).style.display = "none";
                                        }}
                                    />
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-5 py-3 border-t border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-950/80 flex justify-end gap-2.5">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-800 text-slate-700 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
                    >
                        Cancel
                    </button>
                    {(tab === "archive" || tab === "search") && selectedUrl && (
                        <button
                            onClick={() => {
                                onSelectImage(selectedUrl);
                                onClose();
                            }}
                            className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                        >
                            Use Selected Photo
                        </button>
                    )}
                    {tab === "url" && (
                        <button
                            onClick={handleConfirmCustomUrl}
                            disabled={!customUrl.trim()}
                            className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer"
                        >
                            Apply URL
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
