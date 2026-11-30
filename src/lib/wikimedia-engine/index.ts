/**
 * @fileOverview Public entrypoint for the Wanderlabs Wikimedia Image Retrieval,
 * Filtering, Ranking and Selection Engine.
 */

export * from './types';
export * from './config';
export * from './text-utils';
export * from './commons-client';
export * from './metadata-extractor';
export * from './image-processor';
export * from './hard-filter';
export * from './scoring-engine';
export * from './selection-engine';
export * from './cache-repository';
export * from './retrieval-pipeline';

import { WikimediaCommonsClient } from './commons-client';
import { createEngineConfig, type WikimediaEngineConfig } from './config';
import { WikimediaRetrievalPipeline } from './retrieval-pipeline';
import type { EngineSelectionResponse, EngineStopInput } from './types';

/**
 * Resolves the single best verified Wikimedia Commons photograph (with alternatives
 * and attribution) for an itinerary stop.
 */
export async function resolveStopImage(
  stop: EngineStopInput,
  configOverrides?: Partial<WikimediaEngineConfig>
): Promise<EngineSelectionResponse> {
  const config = createEngineConfig(configOverrides);
  const pipeline = new WikimediaRetrievalPipeline({ config });
  return pipeline.resolveStop(stop);
}

/**
 * Resolves verified Wikimedia Commons photographs for a batch of itinerary stops
 * sharing a single rate-limited Commons client so global concurrency stays <= 3.
 */
export async function resolveItineraryStopImages(
  stops: EngineStopInput[],
  configOverrides?: Partial<WikimediaEngineConfig>
): Promise<EngineSelectionResponse[]> {
  if (!stops || stops.length === 0) return [];
  const baseConfig = createEngineConfig(configOverrides);
  const batchConfig = createEngineConfig({
    ...configOverrides,
    totalRequestBudget: baseConfig.totalRequestBudget * stops.length,
  });
  const sharedClient = new WikimediaCommonsClient({ config: batchConfig });
  const pipeline = new WikimediaRetrievalPipeline({
    config: batchConfig,
    client: sharedClient,
  });

  const results: EngineSelectionResponse[] = new Array(stops.length);
  const stopConcurrency = 3;
  let nextIdx = 0;

  async function worker() {
    while (nextIdx < stops.length) {
      const idx = nextIdx++;
      results[idx] = await pipeline.resolveStop(stops[idx]);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(stopConcurrency, stops.length) }, () => worker())
  );
  return results;
}
