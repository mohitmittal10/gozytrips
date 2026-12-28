/**
 * @fileOverview Responsible, rate-limited Wikimedia Commons API & GeoData client.
 *
 * Implements:
 * - Meaningful User-Agent header
 * - Bounded concurrency queue (default <= 3)
 * - HTTP 429 & 503 handling with Retry-After and exponential backoff
 * - maxlag parameter for background jobs
 * - Request budget tracking
 * - Staged metadata retrieval (lightweight first, extmetadata only for shortlist)
 * - Short-lived in-memory API response caching
 */

import { DEFAULT_ENGINE_CONFIG, type WikimediaEngineConfig } from './config';

export interface CommonsSearchHit {
  pageid: number;
  title: string;
}

export interface CommonsGeoHit {
  pageid: number;
  title: string;
  lat: number;
  lon: number;
  dist: number;
}

export interface CommonsApiImageInfo {
  url?: string;
  descriptionurl?: string;
  descriptionshorturl?: string;
  thumburl?: string;
  width?: number;
  height?: number;
  size?: number;
  mime?: string;
  timestamp?: string;
  sha1?: string;
  extmetadata?: Record<string, { value?: string; source?: string; hidden?: string }>;
}

export interface CommonsApiPage {
  pageid: number;
  ns?: number;
  title: string;
  missing?: boolean;
  imageinfo?: CommonsApiImageInfo[];
  categories?: Array<{ ns?: number; title: string }>;
  coordinates?: Array<{ lat: number; lon: number; primary?: string; globe?: string }>;
}

export interface CommonsClientOptions {
  config?: WikimediaEngineConfig;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
}

interface CacheEntry {
  expiresAt: number;
  data: unknown;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Parses Retry-After HTTP header (seconds or HTTP-date) into milliseconds.
 */
export function parseRetryAfterMs(headerVal: string | null, nowMs = Date.now()): number | null {
  if (!headerVal) return null;
  const trimmed = headerVal.trim();
  if (/^\d+$/.test(trimmed)) {
    return Math.max(0, parseInt(trimmed, 10) * 1000);
  }
  const dateMs = Date.parse(trimmed);
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, dateMs - nowMs);
  }
  return null;
}

export class WikimediaCommonsClient {
  private readonly config: WikimediaEngineConfig;
  private readonly fetchImpl: typeof fetch;
  private readonly sleepImpl: (ms: number) => Promise<void>;
  private readonly responseCache = new Map<string, CacheEntry>();

  private activeRequests = 0;
  private readonly waitQueue: Array<() => void> = [];
  private totalRequestsMade = 0;

  constructor(options: CommonsClientOptions = {}) {
    this.config = options.config || DEFAULT_ENGINE_CONFIG;
    this.fetchImpl = options.fetchImpl || fetch;
    this.sleepImpl = options.sleepImpl || defaultSleep;
  }

  public getRequestCount(): number {
    return this.totalRequestsMade;
  }

  public resetRequestCount(): void {
    this.totalRequestsMade = 0;
  }

  public clearCache(): void {
    this.responseCache.clear();
  }

  private async acquireSlot(): Promise<void> {
    if (this.activeRequests < this.config.maxConcurrency) {
      this.activeRequests++;
      return;
    }
    await new Promise<void>((resolve) => this.waitQueue.push(resolve));
    this.activeRequests++;
  }

  private releaseSlot(): void {
    this.activeRequests = Math.max(0, this.activeRequests - 1);
    const next = this.waitQueue.shift();
    if (next) next();
  }

  /**
   * Executes a GET request against Wikimedia Commons API with concurrency cap,
   * budget enforcement, response cache, Retry-After support, and exponential backoff.
   */
  public async queryApi<T = any>(
    params: Record<string, string | number>,
    opts: { isBackgroundJob?: boolean; skipCache?: boolean } = {}
  ): Promise<T | null> {
    const url = new URL(this.config.commonsEndpoint);
    url.searchParams.set('format', 'json');
    url.searchParams.set('formatversion', '2');

    // Sort params for deterministic cache keys
    const sortedKeys = Object.keys(params).sort();
    for (const k of sortedKeys) {
      url.searchParams.set(k, String(params[k]));
    }
    if (opts.isBackgroundJob && this.config.applyMaxlagForBackground) {
      url.searchParams.set('maxlag', String(this.config.maxlagSeconds));
    }

    const cacheKey = url.toString();
    if (!opts.skipCache) {
      const cached = this.responseCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.data as T;
      }
    }

    if (this.totalRequestsMade >= this.config.totalRequestBudget) {
      return null;
    }

    await this.acquireSlot();
    try {
      for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
        if (this.totalRequestsMade >= this.config.totalRequestBudget) {
          return null;
        }
        this.totalRequestsMade++;

        try {
          const res = await this.fetchImpl(cacheKey, {
            method: 'GET',
            headers: {
              'User-Agent': this.config.userAgent,
              Accept: 'application/json',
            },
            signal: AbortSignal.timeout(this.config.requestTimeoutMs),
          });

          if (res.status === 429 || res.status === 503) {
            if (attempt >= this.config.maxRetries) return null;
            const retryAfterMs = parseRetryAfterMs(res.headers.get('retry-after'));
            const backoffMs =
              retryAfterMs ?? this.config.baseBackoffMs * Math.pow(2, attempt);
            await this.sleepImpl(Math.min(backoffMs, 15000));
            continue;
          }

          if (!res.ok) {
            if (res.status >= 500 && attempt < this.config.maxRetries) {
              await this.sleepImpl(this.config.baseBackoffMs * Math.pow(2, attempt));
              continue;
            }
            return null;
          }

          const json = (await res.json()) as any;
          // MediaWiki maxlag returns HTTP 200 or 503 with { error: { code: 'maxlag' } }
          if (json?.error?.code === 'maxlag' && attempt < this.config.maxRetries) {
            const retryAfterMs = parseRetryAfterMs(res.headers.get('retry-after'));
            await this.sleepImpl(retryAfterMs ?? this.config.baseBackoffMs * Math.pow(2, attempt + 1));
            continue;
          }

          this.responseCache.set(cacheKey, {
            expiresAt: Date.now() + this.config.apiResponseCacheTtlMs,
            data: json,
          });
          return json as T;
        } catch {
          if (attempt >= this.config.maxRetries) return null;
          await this.sleepImpl(this.config.baseBackoffMs * Math.pow(2, attempt));
        }
      }
      return null;
    } finally {
      this.releaseSlot();
    }
  }

  /**
   * 4A. Text-based search using MediaWiki list=search (File namespace 6).
   */
  public async searchTextFiles(
    query: string,
    limit: number = this.config.textResultsPerQuery,
    opts: { isBackgroundJob?: boolean } = {}
  ): Promise<CommonsSearchHit[]> {
    const clean = query.trim();
    if (!clean) return [];

    const data = await this.queryApi(
      {
        action: 'query',
        list: 'search',
        srsearch: clean,
        srnamespace: 6,
        srlimit: Math.min(Math.max(1, limit), 50),
      },
      opts
    );

    const hits = data?.query?.search;
    if (!Array.isArray(hits)) return [];
    return hits
      .filter((h: any) => typeof h?.pageid === 'number' && typeof h?.title === 'string')
      .map((h: any) => ({ pageid: h.pageid, title: h.title }));
  }

  /**
   * 4B. Geographical search using Wikimedia GeoData list=geosearch (File namespace 6).
   */
  public async searchGeoFiles(
    latitude: number,
    longitude: number,
    radiusMetres: number,
    limit: number = this.config.geoResultsLimit,
    opts: { isBackgroundJob?: boolean } = {}
  ): Promise<CommonsGeoHit[]> {
    const clampedRadius = Math.max(100, Math.min(10000, Math.round(radiusMetres)));
    const data = await this.queryApi(
      {
        action: 'query',
        list: 'geosearch',
        gscoord: `${latitude}|${longitude}`,
        gsradius: clampedRadius,
        gsnamespace: 6,
        gsprimary: 'all',
        gslimit: Math.min(Math.max(1, limit), 50),
      },
      opts
    );

    const hits = data?.query?.geosearch;
    if (!Array.isArray(hits)) return [];
    return hits
      .filter((h: any) => typeof h?.pageid === 'number' && typeof h?.title === 'string')
      .map((h: any) => ({
        pageid: h.pageid,
        title: h.title,
        lat: Number(h.lat),
        lon: Number(h.lon),
        dist: Number(h.dist ?? 0),
      }));
  }

  /**
   * Controlled Stage 4 category traversal: lists File members in a Commons category.
   */
  public async searchCategoryFiles(
    categoryTitle: string,
    limit: number = this.config.categoryMembersLimit,
    opts: { isBackgroundJob?: boolean } = {}
  ): Promise<CommonsSearchHit[]> {
    const normalizedCat = categoryTitle.startsWith('Category:')
      ? categoryTitle
      : `Category:${categoryTitle}`;

    const data = await this.queryApi(
      {
        action: 'query',
        list: 'categorymembers',
        cmtitle: normalizedCat,
        cmnamespace: 6,
        cmtype: 'file',
        cmlimit: Math.min(Math.max(1, limit), 50),
      },
      opts
    );

    const members = data?.query?.categorymembers;
    if (!Array.isArray(members)) return [];
    return members
      .filter((m: any) => typeof m?.pageid === 'number' && typeof m?.title === 'string')
      .map((m: any) => ({ pageid: m.pageid, title: m.title }));
  }

  /**
   * Controlled category discovery by title prefix / search in Category namespace (14).
   */
  public async findMatchingCategories(
    query: string,
    limit: number = 5,
    opts: { isBackgroundJob?: boolean } = {}
  ): Promise<string[]> {
    const clean = query.trim();
    if (!clean) return [];

    const data = await this.queryApi(
      {
        action: 'query',
        list: 'search',
        srsearch: clean,
        srnamespace: 14,
        srlimit: Math.min(Math.max(1, limit), 10),
      },
      opts
    );

    const hits = data?.query?.search;
    if (!Array.isArray(hits)) return [];
    return hits
      .map((h: any) => h?.title)
      .filter((t: any): t is string => typeof t === 'string' && t.length > 0);
  }

  /**
   * Stage A Metadata: Fetches lightweight imageinfo + primary coordinates (NO extmetadata)
   * in batches of up to 50 page IDs.
   */
  public async fetchLightweightImageInfo(
    pageIds: number[],
    opts: { isBackgroundJob?: boolean } = {}
  ): Promise<CommonsApiPage[]> {
    if (!pageIds.length) return [];
    const results: CommonsApiPage[] = [];
    const batchSize = 50;

    for (let i = 0; i < pageIds.length; i += batchSize) {
      const batch = pageIds.slice(i, i + batchSize);
      const data = await this.queryApi(
        {
          action: 'query',
          pageids: batch.join('|'),
          prop: 'imageinfo|coordinates',
          iiprop: 'url|size|mime|timestamp|sha1',
          iiurlwidth: 1200,
          colimit: 5,
        },
        opts
      );

      const pages = data?.query?.pages;
      if (Array.isArray(pages)) {
        results.push(...pages);
      } else if (pages && typeof pages === 'object') {
        results.push(...(Object.values(pages) as CommonsApiPage[]));
      }
    }

    return results;
  }

  /**
   * Stage B Metadata: Fetches expensive extmetadata + visible categories ONLY for
   * shortlisted candidates (in batches of 20 page IDs).
   */
  public async fetchShortlistExtMetadata(
    pageIds: number[],
    opts: { isBackgroundJob?: boolean } = {}
  ): Promise<CommonsApiPage[]> {
    if (!pageIds.length) return [];
    const results: CommonsApiPage[] = [];
    const batchSize = 20;

    for (let i = 0; i < pageIds.length; i += batchSize) {
      const batch = pageIds.slice(i, i + batchSize);
      const data = await this.queryApi(
        {
          action: 'query',
          pageids: batch.join('|'),
          prop: 'imageinfo|categories|coordinates',
          iiprop: 'url|size|mime|timestamp|sha1|extmetadata',
          iiurlwidth: this.config.analysisThumbnailWidth,
          clshow: '!hidden',
          cllimit: 50,
          colimit: 5,
        },
        opts
      );

      const pages = data?.query?.pages;
      if (Array.isArray(pages)) {
        results.push(...pages);
      } else if (pages && typeof pages === 'object') {
        results.push(...(Object.values(pages) as CommonsApiPage[]));
      }
    }

    return results;
  }

  /**
   * Downloads an appropriately sized thumbnail buffer for CPU quality analysis & pHash,
   * while verifying URL accessibility.
   */
  public async fetchImageBuffer(
    url: string,
    opts: { maxBytes?: number } = {}
  ): Promise<{ ok: boolean; buffer: Buffer | null; contentType: string | null; status: number }> {
    const maxBytes = opts.maxBytes ?? 5 * 1024 * 1024;
    if (!url) {
      return { ok: false, buffer: null, contentType: null, status: 0 };
    }
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.toLowerCase();
      const allowedHost =
        host === 'upload.wikimedia.org' ||
        host === 'commons.wikimedia.org' ||
        host.endsWith('.wikimedia.org') ||
        host.endsWith('.wikipedia.org');
      if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !allowedHost) {
        return { ok: false, buffer: null, contentType: null, status: 0 };
      }
    } catch {
      return { ok: false, buffer: null, contentType: null, status: 0 };
    }

    await this.acquireSlot();
    try {
      for (let attempt = 0; attempt <= 2; attempt++) {
        try {
          const res = await this.fetchImpl(url, {
            method: 'GET',
            redirect: 'error',
            headers: {
              'User-Agent': this.config.userAgent,
            },
            signal: AbortSignal.timeout(this.config.requestTimeoutMs),
          });

          if ((res.status === 429 || res.status === 503) && attempt < 2) {
            const retryMs = parseRetryAfterMs(res.headers.get('retry-after')) ?? 500 * (attempt + 1);
            await this.sleepImpl(Math.min(retryMs, 5000));
            continue;
          }

          if (!res.ok) {
            return { ok: false, buffer: null, contentType: res.headers.get('content-type'), status: res.status };
          }

          const contentLength = Number(res.headers.get('content-length') || 0);
          if (contentLength > maxBytes) {
            return { ok: true, buffer: null, contentType: res.headers.get('content-type'), status: res.status };
          }

          const ab = await res.arrayBuffer();
          if (ab.byteLength === 0 || ab.byteLength > maxBytes) {
            return { ok: ab.byteLength > 0, buffer: null, contentType: res.headers.get('content-type'), status: res.status };
          }

          return {
            ok: true,
            buffer: Buffer.from(ab),
            contentType: res.headers.get('content-type'),
            status: res.status,
          };
        } catch {
          if (attempt >= 2) {
            return { ok: false, buffer: null, contentType: null, status: 0 };
          }
          await this.sleepImpl(300 * (attempt + 1));
        }
      }
      return { ok: false, buffer: null, contentType: null, status: 0 };
    } finally {
      this.releaseSlot();
    }
  }
}
