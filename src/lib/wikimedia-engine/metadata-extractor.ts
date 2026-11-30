/**
 * @fileOverview Extracts and normalizes Wikimedia Commons metadata, categories,
 * coordinates, strict commercial licence classifications, and attribution text.
 */

import type { CommonsApiPage } from './commons-client';
import type {
  AttributionInfo,
  EnrichedCommonsCandidate,
  LicenceClassification,
  LicenceFamily,
  RawCommonsCandidate,
} from './types';
import { haversineDistanceMeters, stripHtml } from './text-utils';

/**
 * Normalizes a Wikimedia Commons licence name + URL into a canonical LicenceFamily
 * and explicit obligation flags. Missing, unknown, NC, ND, or copyrighted licences
 * are strictly marked unapproved for commercial production.
 */
export function classifyLicence(
  rawName: string | null | undefined,
  rawUrl: string | null | undefined,
  usageTerms?: string | null
): LicenceClassification {
  const combined = `${rawName || ''} ${rawUrl || ''} ${usageTerms || ''}`.toLowerCase().trim();
  const cleanName = rawName ? stripHtml(rawName) : null;
  const cleanUrl = rawUrl ? rawUrl.trim() : null;

  if (!cleanName && !cleanUrl) {
    return {
      family: 'UNKNOWN',
      raw_name: null,
      url: null,
      approved: false,
      commercial_allowed: false,
      requires_attribution: true,
      requires_share_alike: false,
      reason: 'Missing licence metadata',
    };
  }

  // Reject Non-Commercial (NC) and No-Derivatives (ND) Creative Commons variants
  if (/\bcc[\s-]*by[\s-]*[a-z-]*\bnc\b|non-commercial|noncommercial/.test(combined) || /-nc\b/.test(combined)) {
    return {
      family: 'NON_COMMERCIAL',
      raw_name: cleanName,
      url: cleanUrl,
      approved: false,
      commercial_allowed: false,
      requires_attribution: true,
      requires_share_alike: false,
      reason: 'Non-commercial Creative Commons licence is restricted',
    };
  }

  if (/\bcc[\s-]*by[\s-]*[a-z-]*\bnd\b|no-derivatives|noderivs/.test(combined) || /-nd\b/.test(combined)) {
    return {
      family: 'NO_DERIVS',
      raw_name: cleanName,
      url: cleanUrl,
      approved: false,
      commercial_allowed: false,
      requires_attribution: true,
      requires_share_alike: false,
      reason: 'No-derivatives Creative Commons licence is restricted',
    };
  }

  // Reject explicit copyrighted / fair-use / restricted markers
  if (/copyrighted|all rights reserved|fair use|non-free|permission only/.test(combined)) {
    return {
      family: 'RESTRICTED',
      raw_name: cleanName,
      url: cleanUrl,
      approved: false,
      commercial_allowed: false,
      requires_attribution: true,
      requires_share_alike: false,
      reason: 'Restricted or copyrighted licence',
    };
  }

  // CC0
  if (/\bcc0\b|creative commons zero|cc-zero/.test(combined)) {
    return {
      family: 'CC0',
      raw_name: cleanName || 'CC0',
      url: cleanUrl || 'https://creativecommons.org/publicdomain/zero/1.0/',
      approved: true,
      commercial_allowed: true,
      requires_attribution: false,
      requires_share_alike: false,
      reason: 'CC0 Public Domain Dedication',
    };
  }

  // Public Domain
  if (/\bpublic domain\b|\bpd-|\bpd\b/.test(combined)) {
    return {
      family: 'PUBLIC_DOMAIN',
      raw_name: cleanName || 'Public domain',
      url: cleanUrl || '',
      approved: true,
      commercial_allowed: true,
      requires_attribution: false,
      requires_share_alike: false,
      reason: 'Public domain work',
    };
  }

  // CC BY-SA (must check before CC BY)
  if (/cc[\s-]*by[\s-]*sa|creativecommons\.org\/licenses\/by-sa/.test(combined)) {
    return {
      family: 'CC_BY_SA',
      raw_name: cleanName || 'CC BY-SA',
      url: cleanUrl || '',
      approved: true,
      commercial_allowed: true,
      requires_attribution: true,
      requires_share_alike: true,
      reason: 'CC BY-SA (attribution and share-alike required)',
    };
  }

  // CC BY
  if (/\bcc[\s-]*by\b|creativecommons\.org\/licenses\/by\//.test(combined)) {
    return {
      family: 'CC_BY',
      raw_name: cleanName || 'CC BY',
      url: cleanUrl || '',
      approved: true,
      commercial_allowed: true,
      requires_attribution: true,
      requires_share_alike: false,
      reason: 'CC BY (attribution required)',
    };
  }

  return {
    family: 'UNKNOWN',
    raw_name: cleanName,
    url: cleanUrl,
    approved: false,
    commercial_allowed: false,
    requires_attribution: true,
    requires_share_alike: false,
    reason: `Unrecognized or unverified licence: ${cleanName || cleanUrl}`,
  };
}

/**
 * Formats compliant attribution credit text from Commons metadata.
 */
export function buildAttribution(
  creator: string | null,
  licence: LicenceClassification,
  sourcePageUrl: string,
  credit?: string | null
): AttributionInfo {
  const cleanCreator = (creator && creator.trim()) || (credit && credit.trim()) || 'Wikimedia Commons contributor';
  const licenceLabel = licence.raw_name || licence.family;
  const licenceUrl = licence.url || '';

  const creditText = licence.requires_attribution
    ? `${cleanCreator} / Wikimedia Commons (${licenceLabel})`
    : `${cleanCreator} / Wikimedia Commons (${licenceLabel})`;

  return {
    creator: cleanCreator,
    licence_name: licenceLabel,
    licence_url: licenceUrl,
    source_page_url: sourcePageUrl,
    credit_text: creditText,
  };
}

/**
 * Builds a thumbnail URL from an upload.wikimedia.org original URL when thumburl is absent.
 */
export function deriveThumbnailUrl(
  originalUrl: string,
  thumbUrlFromApi?: string | null,
  targetWidth: number = 640
): string | null {
  if (thumbUrlFromApi) return thumbUrlFromApi;
  if (!originalUrl) return null;
  // Standard Commons URL: .../commons/a/ab/File.jpg -> .../commons/thumb/a/ab/File.jpg/<width>px-File.jpg
  const match = originalUrl.match(/^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/([0-9a-f]\/[0-9a-f]{2}\/([^/?#]+))$/i);
  if (!match) return originalUrl;
  const [, base, pathPart, fileName] = match;
  if (/\.(svg|pdf)$/i.test(fileName)) return originalUrl;
  return `${base}/thumb/${pathPart}/${targetWidth}px-${fileName}`;
}

/**
 * Converts a lightweight Commons API page into a RawCommonsCandidate.
 */
export function toRawCandidate(
  page: CommonsApiPage,
  matchedQuery?: string,
  stage?: RawCommonsCandidate['discovery_stages'][number],
  geoDist?: number | null,
  geoLat?: number | null,
  geoLon?: number | null
): RawCommonsCandidate | null {
  const info = page.imageinfo?.[0];
  if (!info?.url || page.missing) return null;

  const coord = page.coordinates?.[0];
  const lat = typeof coord?.lat === 'number' ? coord.lat : (typeof geoLat === 'number' ? geoLat : null);
  const lon = typeof coord?.lon === 'number' ? coord.lon : (typeof geoLon === 'number' ? geoLon : null);
  const pageUrl =
    info.descriptionurl ||
    `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`;

  return {
    commons_page_id: page.pageid,
    commons_file_title: page.title,
    original_url: info.url,
    thumbnail_url: info.thumburl || deriveThumbnailUrl(info.url, null, 800),
    commons_page_url: pageUrl,
    width: Number(info.width ?? 0),
    height: Number(info.height ?? 0),
    mime_type: String(info.mime || '').toLowerCase(),
    file_size: typeof info.size === 'number' ? info.size : null,
    revision_timestamp: info.timestamp || null,
    sha1: info.sha1 || null,
    latitude: lat,
    longitude: lon,
    geosearch_dist_m: geoDist ?? null,
    matched_queries: matchedQuery ? [matchedQuery] : [],
    discovery_stages: stage ? [stage] : [],
    extmetadata_loaded: Boolean(info.extmetadata),
  };
}

function parseExtCoord(val: string | undefined): number | null {
  if (!val) return null;
  const n = Number(stripHtml(val));
  return Number.isFinite(n) ? n : null;
}

/**
 * Enriches a RawCommonsCandidate with full Commons extmetadata, categories,
 * Haversine distance, licence classification, and attribution.
 */
export function enrichCandidateFromApiPage(
  raw: RawCommonsCandidate,
  apiPage?: CommonsApiPage | null,
  stopLat?: number | null,
  stopLon?: number | null
): EnrichedCommonsCandidate {
  const info = apiPage?.imageinfo?.[0];
  const ext = info?.extmetadata || {};

  const descriptionRaw = ext.ImageDescription?.value || null;
  const objectNameRaw = ext.ObjectName?.value || null;
  const artistRaw = ext.Artist?.value || null;
  const creditRaw = ext.Credit?.value || null;
  const licenceNameRaw = ext.LicenseShortName?.value || null;
  const licenceUrlRaw = ext.LicenseUrl?.value || null;
  const usageTermsRaw = ext.UsageTerms?.value || null;

  const description = descriptionRaw ? stripHtml(descriptionRaw) : null;
  const objectName = objectNameRaw ? stripHtml(objectNameRaw) : null;
  const creator = artistRaw ? stripHtml(artistRaw) : null;
  const credit = creditRaw ? stripHtml(creditRaw) : null;

  const licence = classifyLicence(licenceNameRaw, licenceUrlRaw, usageTermsRaw);

  const coord = apiPage?.coordinates?.[0];
  const lat =
    raw.latitude ??
    (typeof coord?.lat === 'number' ? coord.lat : parseExtCoord(ext.GPSLatitude?.value));
  const lon =
    raw.longitude ??
    (typeof coord?.lon === 'number' ? coord.lon : parseExtCoord(ext.GPSLongitude?.value));

  let distanceMetres: number | null = raw.geosearch_dist_m ?? null;
  if (
    typeof stopLat === 'number' &&
    typeof stopLon === 'number' &&
    typeof lat === 'number' &&
    typeof lon === 'number'
  ) {
    distanceMetres = haversineDistanceMeters(stopLat, stopLon, lat, lon);
  }

  const categories = (apiPage?.categories || [])
    .map((c) => c.title.replace(/^Category:/i, '').trim())
    .filter(Boolean);

  const pageUrl = info?.descriptionurl || raw.commons_page_url;
  const originalUrl = info?.url || raw.original_url;
  const displayThumbUrl = raw.thumbnail_url || deriveThumbnailUrl(originalUrl, null, 1200);
  const analysisThumbUrl = info?.thumburl || deriveThumbnailUrl(originalUrl, null, 320);

  return {
    ...raw,
    original_url: originalUrl,
    thumbnail_url: displayThumbUrl,
    analysis_thumbnail_url: analysisThumbUrl,
    commons_page_url: pageUrl,
    width: Number(info?.width ?? raw.width),
    height: Number(info?.height ?? raw.height),
    mime_type: String(info?.mime || raw.mime_type).toLowerCase(),
    file_size: typeof info?.size === 'number' ? info.size : raw.file_size,
    revision_timestamp: info?.timestamp || raw.revision_timestamp,
    sha1: info?.sha1 || raw.sha1,
    latitude: lat,
    longitude: lon,
    extmetadata_loaded: Boolean(info?.extmetadata) || raw.extmetadata_loaded,
    description,
    object_name: objectName,
    original_file_name: raw.commons_file_title.replace(/^File:/i, ''),
    categories,
    creator,
    credit,
    licence,
    attribution: buildAttribution(creator, licence, pageUrl, credit),
    distance_metres: distanceMetres,
    quality_metrics: null,
    url_verified: null,
    duplicate_group_id: null,
  };
}

export function isLicenceFamilyAllowed(
  family: LicenceFamily,
  allowed: LicenceFamily[]
): boolean {
  return allowed.includes(family);
}
