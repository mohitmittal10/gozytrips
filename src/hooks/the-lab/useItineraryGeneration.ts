import { useState, useCallback } from "react";
import { useToast } from "@/hooks/use-toast";
import { generateTravelItinerary, type TravelItineraryOutput } from "@/ai/flows/generate-travel-itinerary";
import {
  planItineraryImageStops,
  resolveSingleItineraryStopImage,
  searchSiteCandidatePhotos,
} from "@/ai/flows/fetch-itinerary-images";
import { generateDaySummaries } from "@/ai/flows/generate-day-summaries";
import { useLabStore } from "@/store/the-lab/labStore";
import { usePhotoArchiveStore } from "@/store/photoArchiveStore";
import { format } from "date-fns";
import type { TheLabFormValues, TripMetadata } from "@/types/the-lab";
import { formatTitleCase } from "@/components/pdf/utils";
import {
  containsTransitNoise,
  pickVerifiedImageFromSelection,
  sanitizePhotoSearchTerm,
  stripTransitFromDescription,
} from "@/lib/photo-search-sanitizer";

/** Preloads an image URL in the browser (with timeout) so the skeleton transitions smoothly to a painted photo. */
function preloadBrowserImage(url: string, timeoutMs: number = 2500): Promise<void> {
  if (typeof window === "undefined" || !url) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, timeoutMs);
    const img = new Image();
    img.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve();
    };
    img.src = url;
  });
}

function applyDayPatches(
  current: TravelItineraryOutput | null,
  patches: Array<{ dayIndex: number; fields: Record<string, unknown> }>
): TravelItineraryOutput | null {
  if (!current || patches.length === 0) return current;
  return {
    ...current,
    itinerary: current.itinerary.map((day, idx) => {
      const patch = patches.find((p) => p.dayIndex === idx);
      return patch ? { ...day, ...patch.fields } : day;
    }),
  };
}

export function useItineraryGeneration() {
  const [isGenerating, setIsGenerating] = useState(false);
  const [itinerary, setItinerary] = useState<TravelItineraryOutput | null>(null);
  const { toast } = useToast();

  /**
   * Patches individual day entries in both local React state and the Zustand store.
   * Called progressively as each image batch resolves.
   */
  const patchDays = useCallback(
    (patches: Array<{ dayIndex: number; fields: Record<string, unknown> }>) => {
      setItinerary((prev) => applyDayPatches(prev, patches));

      // Mirror to Zustand outside React's state updater so Zustand subscribers
      // are never notified synchronously during a component render pass.
      const storeItinerary = useLabStore.getState().itinerary as TravelItineraryOutput | null;
      const nextStoreItinerary = applyDayPatches(storeItinerary, patches);
      if (nextStoreItinerary && nextStoreItinerary !== storeItinerary) {
        useLabStore.getState().setItinerary(nextStoreItinerary as any);
      }
    },
    []
  );

  /**
   * Archives a batch of image candidates to the photos database (fire-and-forget).
   * Archives BOTH the selected winner AND all alternatives so users can browse them in
   * the Photo Archive.
   */
  const archiveCandidates = useCallback(
    (
      candidates: Array<{
        url: string;
        thumbnail_url?: string;
        destination: string;
        searchTerm: string;
        is_selected: boolean;
        day_index: number;
        trip_id?: string;
        commons_title?: string;
        score?: number;
        confidence?: string;
        attribution?: { credit_text?: string; [key: string]: any } | null;
        ranking_version?: string;
      }>
    ) => {
      const validItems = candidates.filter(
        (c) => typeof c.url === "string" && c.url.length > 0
      );
      if (validItems.length === 0) return;

      // Fire-and-forget to DB
      fetch("/api/photos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          photos: validItems.map((c) => ({
            url: c.url,
            destination: c.destination,
            searchTerm: c.searchTerm,
            title: c.commons_title || c.searchTerm || c.destination,
            source: "generated",
            is_selected: c.is_selected,
            day_index: c.day_index,
            trip_id: c.trip_id,
            commons_title: c.commons_title,
            metadata: {
              commonsTitle: c.commons_title,
              score: c.score,
              confidence: c.confidence,
              attribution: c.attribution,
              rankingVersion: c.ranking_version,
              is_selected: c.is_selected,
              day_index: c.day_index,
            },
          })),
        }),
      }).catch((e) =>
        console.warn("[useItineraryGeneration] Photo archive sync notice:", e)
      );

      // Also push immediately into the in-memory photoArchiveStore (and localStorage)
      // so PhotoSelectDialog opens instantaneously without re-fetching from the server
      const newItems = validItems.map((c) => ({
        id: "gen-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7),
        url: c.url,
        title: c.commons_title || c.searchTerm || c.destination,
        destination: c.destination,
        search_term: c.searchTerm,
        source: "generated" as const,
        metadata: {
          commonsTitle: c.commons_title,
          score: c.score,
          confidence: c.confidence,
          attribution: c.attribution,
          is_selected: c.is_selected,
          day_index: c.day_index,
        },
        created_at: new Date().toISOString(),
      }));
      usePhotoArchiveStore.getState().addPhotos(newItems);
    },
    []
  );

  /**
   * Plans queries once for all days, then resolves each day in parallel so every
   * day card updates independently as soon as its photo is ready.
   */
  const fetchImagesAsync = useCallback(
    async (
      dayStops: Array<{
        destination_name: string;
        attraction_name: string;
        stop_name: string;
        stop_description: string | null;
        city: string | null;
        itinerary_context: string | null;
        force_refresh?: boolean;
      }>,
      dayAreaNames: string[],
      daySearchTerms: (string | undefined)[],
      tripId?: string | null,
      previousImageUrls?: Array<string | undefined>
    ) => {
      const resolvedByDay = new Map<number, string>();
      const usedUrls = new Set<string>();

      const pickFirstUniqueUrl = (
        candidates: Array<string | undefined | null>,
        avoidUrl?: string
      ): string | undefined => {
        const clean = candidates.filter(
          (u): u is string => typeof u === "string" && u.trim().length > 0
        );
        return (
          clean.find((u) => u !== avoidUrl && !usedUrls.has(u)) ||
          clean.find((u) => !usedUrls.has(u)) ||
          clean.find((u) => u !== avoidUrl) ||
          clean[0]
        );
      };

      const fetchFallbackPhotoForDay = async (
        dayIdx: number,
        avoidUrl?: string
      ): Promise<string | undefined> => {
        const stop = dayStops[dayIdx];
        const queries = Array.from(
          new Set(
            [
              daySearchTerms[dayIdx],
              dayAreaNames[dayIdx],
              stop?.city || undefined,
              stop?.destination_name,
            ]
              .map((q) => (q || "").trim())
              .filter((q) => q.length >= 2)
          )
        );

        for (const query of queries) {
          try {
            const results = await searchSiteCandidatePhotos(
              query,
              dayAreaNames[dayIdx] || stop?.destination_name,
              8
            );
            const picked = pickFirstUniqueUrl(results, avoidUrl);
            if (picked) return picked;
          } catch {
            // Try next broader query
          }
        }
        return undefined;
      };

      const applyFallbackForMissingDays = async () => {
        const missingIndices = dayStops
          .map((_, idx) => idx)
          .filter((idx) => !resolvedByDay.has(idx));
        if (missingIndices.length === 0) return;

        // First try a direct fast search for each missing day in parallel
        await Promise.allSettled(
          missingIndices.map(async (dayIdx) => {
            const url = await fetchFallbackPhotoForDay(
              dayIdx,
              previousImageUrls?.[dayIdx]
            );
            if (url) {
              resolvedByDay.set(dayIdx, url);
              usedUrls.add(url);
              await preloadBrowserImage(url);
              patchDays([
                {
                  dayIndex: dayIdx,
                  fields: { imageUrl: url, imageLoading: false },
                },
              ]);
            }
          })
        );

        // Final guarantee: if any day is still missing a photo, reuse the nearest resolved day photo
        const stillMissing = dayStops
          .map((_, idx) => idx)
          .filter((idx) => !resolvedByDay.has(idx));
        if (stillMissing.length === 0) return;

        const resolvedEntries = Array.from(resolvedByDay.entries());
        const finalPatches: Array<{ dayIndex: number; fields: Record<string, unknown> }> = [];

        for (const dayIdx of stillMissing) {
          let fallbackUrl: string | undefined;
          if (resolvedEntries.length > 0) {
            const nearest = resolvedEntries.reduce((best, curr) =>
              Math.abs(curr[0] - dayIdx) < Math.abs(best[0] - dayIdx) ? curr : best
            );
            fallbackUrl = nearest[1];
          }
          finalPatches.push({
            dayIndex: dayIdx,
            fields: {
              ...(fallbackUrl ? { imageUrl: fallbackUrl } : {}),
              imageLoading: false,
            },
          });
        }

        patchDays(finalPatches);
      };

      try {
        // 1. Single batched query-planning call across all itinerary days
        const plannedStops = await planItineraryImageStops(dayStops);

        if (!plannedStops || plannedStops.length === 0) {
          await applyFallbackForMissingDays();
          return;
        }

        // 2. Resolve every day concurrently; patch each day the moment it finishes
        await Promise.allSettled(
          plannedStops.map(async (engineStop, dayIdx) => {
            try {
              const res = await resolveSingleItineraryStopImage(engineStop);
              const picked = pickVerifiedImageFromSelection(
                res,
                previousImageUrls?.[dayIdx]
              );
              let finalUrl = picked.url;

              // If strict verification rejected the result (e.g. 'ambiguous'), still pick the best candidate
              if (!finalUrl && res) {
                const candidateUrls = [
                  res.selected_image?.thumbnail_url || res.selected_image?.image_url,
                  ...(res.alternatives || []).map(
                    (alt) => alt.thumbnail_url || alt.image_url
                  ),
                ];
                finalUrl = pickFirstUniqueUrl(
                  candidateUrls,
                  previousImageUrls?.[dayIdx]
                );
              }

              // If the engine returned no candidates at all, fall back to direct site photo search
              if (!finalUrl) {
                finalUrl = await fetchFallbackPhotoForDay(
                  dayIdx,
                  previousImageUrls?.[dayIdx]
                );
              }

              if (finalUrl) {
                resolvedByDay.set(dayIdx, finalUrl);
                usedUrls.add(finalUrl);
                await preloadBrowserImage(finalUrl);
              }

              patchDays([
                {
                  dayIndex: dayIdx,
                  fields: {
                    imageUrl: finalUrl || undefined,
                    imageLoading: false,
                    ...(res
                      ? {
                          imageStatus: res.status,
                          imageConfidence: picked.confidence,
                          imageScore: picked.score,
                          imageAttribution: picked.attribution,
                        }
                      : {}),
                  },
                },
              ]);

              if (!res) return;

              const archiveItems: Parameters<typeof archiveCandidates>[0] = [];
              if (res.selected_image?.image_url) {
                archiveItems.push({
                  url:
                    res.selected_image.thumbnail_url ||
                    res.selected_image.image_url,
                  destination: dayAreaNames[dayIdx],
                  searchTerm: daySearchTerms[dayIdx] || dayAreaNames[dayIdx],
                  is_selected: true,
                  day_index: dayIdx,
                  trip_id: tripId || undefined,
                  commons_title: res.selected_image.commons_title,
                  score: res.selected_image.score,
                  confidence: res.selected_image.confidence,
                  attribution: res.attribution,
                  ranking_version: res.ranking_version,
                });
              }

              for (const alt of res.alternatives || []) {
                if (alt.image_url) {
                  archiveItems.push({
                    url: alt.thumbnail_url || alt.image_url,
                    destination: dayAreaNames[dayIdx],
                    searchTerm: daySearchTerms[dayIdx] || dayAreaNames[dayIdx],
                    is_selected: false,
                    day_index: dayIdx,
                    trip_id: tripId || undefined,
                    commons_title: alt.commons_title,
                    score: alt.score,
                    confidence: alt.confidence,
                    attribution: alt.attribution,
                    ranking_version: res.ranking_version,
                  });
                }
              }

              archiveCandidates(archiveItems);
            } catch (dayErr) {
              console.warn(
                `[useItineraryGeneration] Image fetch failed for day ${dayIdx + 1}:`,
                dayErr
              );
            }
          })
        );

        await applyFallbackForMissingDays();
      } catch (planErr) {
        console.warn("[useItineraryGeneration] Image query planning failed:", planErr);
        await applyFallbackForMissingDays();
      }
    },
    [patchDays, archiveCandidates]
  );

  const generate = useCallback(
    async (
      values: TheLabFormValues,
      feedback?: string,
      tripMetadata?: TripMetadata | null,
      tripId?: string | null
    ) => {
      console.log(
        "[useItineraryGeneration] generate called. values:",
        values,
        "feedback:",
        feedback,
        "tripMetadata:",
        tripMetadata
      );
      setIsGenerating(true);
      let effectiveValues = values;

      // Fallback to tripMetadata if feedback is present but dates are missing
      if (feedback && (!values.startDate || !values.endDate) && tripMetadata) {
        console.log(
          "[useItineraryGeneration] Feedback mode & missing dates. Resolving effectiveValues using fallback tripMetadata..."
        );
        effectiveValues = {
          ...tripMetadata,
          ...values,
          startDate: values.startDate || tripMetadata.startDate,
          endDate: values.endDate || tripMetadata.endDate,
          startingLocation: values.startingLocation || tripMetadata.startingLocation,
          destinations: values.destinations || tripMetadata.destinations,
        } as any;
      }

      try {
        let { startDate, endDate } = effectiveValues;
        console.log(
          "[useItineraryGeneration] Parsing and validating dates. startDate:",
          startDate,
          "endDate:",
          endDate
        );

        if (startDate && !(startDate instanceof Date)) startDate = new Date(startDate);
        if (endDate && !(endDate instanceof Date)) endDate = new Date(endDate);

        if (
          !startDate ||
          !(startDate instanceof Date) ||
          isNaN(startDate.getTime())
        ) {
          console.error("[useItineraryGeneration] Invalid start date:", startDate);
          throw new Error(
            "Invalid start date. Please ensure a valid date is selected."
          );
        }
        if (
          !endDate ||
          !(endDate instanceof Date) ||
          isNaN(endDate.getTime())
        ) {
          console.error("[useItineraryGeneration] Invalid end date:", endDate);
          throw new Error(
            "Invalid end date. Please ensure a valid date is selected."
          );
        }

        const startDateStr = format(startDate, "yyyy-MM-dd");
        const endDateStr = format(endDate, "yyyy-MM-dd");

        const rawLeisureDay = effectiveValues.leisureDay as unknown;
        const parsedLeisureDay =
          rawLeisureDay !== undefined &&
          rawLeisureDay !== null &&
          rawLeisureDay !== ""
            ? Number(rawLeisureDay)
            : undefined;
        const validLeisureDay =
          parsedLeisureDay !== undefined && !isNaN(parsedLeisureDay)
            ? parsedLeisureDay
            : undefined;

        const generationInput = {
          startingLocation: effectiveValues.startingLocation,
          endingLocation:
            effectiveValues.endingLocation || effectiveValues.startingLocation,
          startDate: startDateStr,
          endDate: endDateStr,
          destinations: effectiveValues.destinations,
          tripType: effectiveValues.tripType,
          mealPlan: effectiveValues.mealPlan || "CP",
          travelMethods: effectiveValues.travelMethods,
          mustInclude: effectiveValues.mustInclude || "",
          avoid: effectiveValues.avoid || "",
          leisureTime: !!effectiveValues.leisureTime,
          leisureDay: validLeisureDay,
          travelTimePreference: effectiveValues.travelTimePreference,
          feedback: typeof feedback === "string" ? feedback : "",
          daywiseDestinations: effectiveValues.daywiseDestinations || "",
          hotels: (effectiveValues.hotels || []).map((h: any, i: number) => ({
            id: typeof h?.id === "string" && h.id ? h.id : `h-${Date.now()}-${i}`,
            dayIndex: typeof h?.dayIndex === "number" ? h.dayIndex : Number(h?.dayIndex ?? i) || 0,
            name: typeof h?.name === "string" ? h.name : "",
            address: typeof h?.address === "string" ? h.address : undefined,
            starRating: typeof h?.starRating === "number" ? h.starRating : undefined,
            checkIn: typeof h?.checkIn === "string" ? h.checkIn : undefined,
            checkOut: typeof h?.checkOut === "string" ? h.checkOut : undefined,
            bookingRef: typeof h?.bookingRef === "string" ? h.bookingRef : undefined,
            nights: typeof h?.nights === "number" ? h.nights : undefined,
            costAdult: typeof h?.costAdult === "number" ? h.costAdult : undefined,
            costChild: typeof h?.costChild === "number" ? h.costChild : undefined,
            costInfant: typeof h?.costInfant === "number" ? h.costInfant : undefined,
            imageUrls: Array.isArray(h?.imageUrls) ? h.imageUrls : undefined,
          })),
          hotelsText: "",
        };

        console.log(
          "[useItineraryGeneration] Calling generateTravelItinerary server action"
        );
        const res = await generateTravelItinerary(generationInput);
        console.log(
          "[useItineraryGeneration] generateTravelItinerary response received:",
          res
        );

        if (!res.success) {
          console.warn(
            `[useItineraryGeneration] Generation failed${res.code ? ` [${res.code}]` : ""}:`,
            res.error
          );
          toast({
            variant: "destructive",
            title: res.code === "UNAUTHORIZED" ? "Sign In Required" : "Generation Failed",
            description: res.error,
          });
          if (res.code === "UNAUTHORIZED" && typeof window !== "undefined") {
            setTimeout(() => {
              window.location.href = `/auth/login?redirect=${encodeURIComponent(
                window.location.pathname + window.location.search
              )}`;
            }, 1500);
          }
          return null;
        }

        const result = res.data;
        if (!result || !Array.isArray(result.itinerary) || result.itinerary.length === 0) {
          console.error("[useItineraryGeneration] Received empty itinerary payload:", result);
          toast({
            variant: "destructive",
            title: "Generation Failed",
            description: "The AI returned an incomplete itinerary. Please try generating again.",
          });
          return null;
        }

        // ── Set Itinerary at a Glance (daySummaries) ──────────────────────────
        const aiSummaries =
          Array.isArray((result as any).daySummaries) &&
          (result as any).daySummaries.length > 0
            ? (result as any).daySummaries
            : (result.itinerary || [])
                .map((d: any) => d.summary)
                .filter(Boolean);

        let initialPdfOverrides: any = {
          daySummaries: aiSummaries,
          aboutPlace: (result as any).aboutPlace ?? null,
        };

        if (!aiSummaries || aiSummaries.length === 0) {
          try {
            const dest =
              result.itinerary[0]?.areaFocus?.split(",")[0] ??
              effectiveValues.destinations?.split(",")[0] ??
              "";
            const summaryResult = await generateDaySummaries({
              destination: dest,
              days: result.itinerary.map((d: any) => ({
                day: d.day,
                date: d.date,
                areaFocus: d.areaFocus,
                timeline: (d.timeline ?? []).map((t: any) => ({
                  time: t.time,
                  details: t.details,
                })),
              })),
            });
            initialPdfOverrides = {
              daySummaries: summaryResult.summaries,
              aboutPlace: summaryResult.aboutPlace ?? null,
            };
          } catch (sumError) {
            console.warn(
              "[useItineraryGeneration] Fallback day summaries generation failed:",
              sumError
            );
          }
        }

        useLabStore.getState().setPdfOverrides(initialPdfOverrides);
        (result as any).pdfOverrides = initialPdfOverrides;
        (result as any).daySummaries = initialPdfOverrides.daySummaries;
        if (initialPdfOverrides.aboutPlace) {
          (result as any).aboutPlace = initialPdfOverrides.aboutPlace;
        }

        // ── Resolve title ──────────────────────────────────────────────────────
        const startLoc = effectiveValues.startingLocation;
        const dests = effectiveValues.destinations;
        let finalTitle = (result as any).title?.trim();

        if (!finalTitle) {
          let fallbackTitle = dests
            ? startLoc
              ? `${startLoc} to ${dests}`
              : `Trip to ${dests}`
            : "Custom Travel Package";
          if (startDate && endDate && endDate > startDate) {
            const totalDays = Math.round(
              (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
            );
            fallbackTitle += ` ${totalDays}N ${totalDays + 1}D`;
          }
          finalTitle = fallbackTitle;
        }

        const formattedTitle = formatTitleCase(finalTitle);
        (result as any).title = formattedTitle;
        (result as any).tripTitle = formattedTitle;

        const currentMeta = useLabStore.getState().tripMetadata || {};
        useLabStore.getState().setTripMetadata({
          ...currentMeta,
          ...effectiveValues,
          title: formattedTitle,
        });

        // ── PROGRESSIVE IMAGE LOADING ──────────────────────────────────────────
        // Mark every day as imageLoading=true so the timeline renders with skeletons
        // immediately while images are fetched asynchronously in the background.
        const isRegeneration = Boolean(feedback && feedback.trim());
        const previousImageUrls = isRegeneration
          ? ((useLabStore.getState().itinerary as any)?.itinerary || []).map(
              (d: any) => d?.imageUrl as string | undefined
            )
          : undefined;

        const destinationFallback = effectiveValues.destinations || "";
        const dayStops = result.itinerary.map((day) => {
          const cleanCity =
            day.stayCity && !containsTransitNoise(day.stayCity)
              ? day.stayCity
              : destinationFallback;
          const fallbackForDay = cleanCity || destinationFallback;
          const cleanTerm = sanitizePhotoSearchTerm(
            day.imageSearchTerm || day.areaFocus,
            fallbackForDay
          );
          const cleanAreaName =
            sanitizePhotoSearchTerm(day.areaFocus, fallbackForDay) || fallbackForDay;
          return {
            destination_name: destinationFallback || cleanAreaName,
            attraction_name: cleanTerm || cleanAreaName || destinationFallback,
            stop_name: cleanAreaName,
            stop_description:
              stripTransitFromDescription(
                day.timeline?.map((t) => t.details).join("; ") || ""
              ).slice(0, 600) || null,
            city: cleanCity || cleanAreaName || null,
            itinerary_context: destinationFallback || null,
            force_refresh: isRegeneration || undefined,
          };
        });
        const daySearchTerms = dayStops.map((s) => s.attraction_name);
        const dayAreaNames = dayStops.map((s) => s.stop_name);

        // Stamp every day with imageLoading: true before surfacing the itinerary
        const resultWithLoadingState = {
          ...result,
          itinerary: result.itinerary.map((day) => ({
            ...day,
            imageLoading: true,
          })),
        };

        // Show the itinerary immediately (without photos)
        setItinerary(resultWithLoadingState);
        useLabStore.getState().setItinerary(resultWithLoadingState as any);

        // Kick off async image fetching — do NOT await here so the caller
        // receives `result` and can call saveNow / switch tabs right away.
        // We pass a callback-style tripId resolver: the caller (onSubmit) will
        // call saveNow and then may invoke patchTripId if the final DB id differs.
        fetchImagesAsync(
          dayStops,
          dayAreaNames,
          daySearchTerms,
          tripId ?? null,
          previousImageUrls
        );

        return result;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Unknown error occurred during generation";
        const code = (err as any)?.code;
        console.error(
          `[useItineraryGeneration] Generation failed${code ? ` [${code}]` : ""}:`,
          message
        );
        toast({
          variant: "destructive",
          title: "Generation Failed",
          description: message,
        });
        return null;
      } finally {
        setIsGenerating(false);
      }
    },
    [toast, fetchImagesAsync]
  );

  return { isGenerating, itinerary, setItinerary, generate };
}
