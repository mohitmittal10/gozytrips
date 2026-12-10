import { cleanHtmlToBulletText } from '@/lib/sanitize-itinerary-html';
import { stripLeadingActivityTimestamp } from '@/components/pdf/utils';

export type TimelineDetailBlock =
  | {
      type: 'group';
      heading?: string;
      text: string;
      subpoints: string[];
    }
  | {
      type: 'plain';
      text: string;
    };

export interface InlineSegment {
  text: string;
  bold: boolean;
}

const HEADING_PREFIX_RE = /^(\*{0,2}[A-Za-z][A-Za-z0-9\s&\/,'()-]{1,48}?\*{0,2}):(?:\s+(.*)|\s*)$/;
const PRIMARY_BULLET_RE = /^(?:[•●▪◆]|\*(?=\s))\s*/;
const SUB_MARKER_RE = /^(?:[-–—▸▹◦○]|•(?=\s))\s*/;
const INDENTED_NUMBER_RE = /^\d+[\.\)]\s+/;
const TIME_END_RE = /\d{1,2}:\d{2}(?:\s*(?:AM|PM))?$/i;
const TIME_START_RE = /^\d{1,2}:\d{2}(?:\s*(?:AM|PM))?/i;

/**
 * Decodes HTML entities (including double-encoded `&amp;amp;` and malformed `&amp` without semicolon)
 * so raw entity strings never appear in the timeline UI.
 */
export function decodeHtmlEntities(input: string | undefined | null): string {
  if (!input || typeof input !== 'string') return '';
  if (!input.includes('&')) return input;

  let prev = '';
  let current = input;
  for (let pass = 0; pass < 3 && current !== prev; pass++) {
    prev = current;
    current = current
      .replace(/&amp(?:;|(?![a-zA-Z0-9]))/gi, '&')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#0*39;|&#x0*27;|&apos;|&rsquo;|&lsquo;/gi, "'")
      .replace(/&ldquo;|&rdquo;/gi, '"')
      .replace(/&ndash;/gi, '–')
      .replace(/&mdash;/gi, '—')
      .replace(/&#(\d+);/g, (match, dec) => {
        const code = Number(dec);
        return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : match;
      })
      .replace(/&#x([0-9a-f]+);/gi, (match, hex) => {
        const code = parseInt(hex, 16);
        return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : match;
      });
  }
  return current;
}

/**
 * Splits single-line concatenated bullets/subpoints (e.g. `"• Heading: - Sub 1 - Sub 2"` or
 * `"• Point A • Point B"`) onto separate lines while preserving normal hyphenated prose and time ranges.
 */
function splitInlineDashSubpoints(line: string, isSubLine: boolean): string[] {
  const results: string[] = [];
  let current = line;

  // Iteratively locate valid inline " - " / " – " / " — " subpoint boundaries
  while (true) {
    const match = /\s+([-–—])\s+/.exec(current);
    if (!match || match.index === undefined) {
      results.push(current);
      break;
    }

    // Search all occurrences in `current` until we find a real subpoint split
    const re = /\s+([-–—])\s+/g;
    let splitIdx = -1;
    let sepLen = 0;
    let m: RegExpExecArray | null;

    while ((m = re.exec(current)) !== null) {
      const idx = m.index;
      const before = current.slice(0, idx).trimEnd();
      const after = current.slice(idx + m[0].length).trimStart();

      // Never split time ranges (e.g. "09:00 AM - 11:30 AM")
      if (TIME_END_RE.test(before) && TIME_START_RE.test(after)) {
        continue;
      }

      // Check word counts to avoid splitting short pairs like "Paris - Lucerne" or "CP - Breakfast"
      const afterWords = after.split(/\s+/).filter(Boolean);
      const startsCleanly = /^[A-Za-z0-9(\[\*"']/.test(after);
      if (!startsCleanly) continue;

      if (isSubLine || results.length > 0) {
        if (before.length >= 6 && afterWords.length >= 2) {
          splitIdx = idx;
          sepLen = m[0].length;
          break;
        }
      } else {
        // On a primary bullet line without a colon, require >= 3 words after the dash
        if (before.length >= 10 && afterWords.length >= 3) {
          splitIdx = idx;
          sepLen = m[0].length;
          break;
        }
      }
    }

    if (splitIdx === -1) {
      results.push(current);
      break;
    }

    const head = current.slice(0, splitIdx).trimEnd();
    const tail = current.slice(splitIdx + sepLen).trimStart();
    results.push(head);
    current = `  - ${tail}`;
    isSubLine = true;
  }

  return results;
}

function normalizeInlineStructure(text: string): string[] {
  // 1. Split inline bullet symbols (`•`, `●`, `▸`, `▪`) onto their own lines
  const withBulletBreaks = text.replace(/\s+([•●▸▪]\s*)/g, '\n$1');

  const lines = withBulletBreaks
    .replace(/\t/g, '  ')
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  const expanded: string[] = [];

  for (const rawLine of lines) {
    // 2. Split "Heading: - Subpoint" onto separate lines
    const colonSubSplit = rawLine.replace(/:\s+([-–—▸▹◦○])\s+/g, ':\n  - ');
    const segments = colonSubSplit.split('\n').filter((s) => s.trim().length > 0);

    for (const seg of segments) {
      const trimmed = seg.trim();
      const leadingSpaces = seg.match(/^\s*/)?.[0].length ?? 0;
      const isSub =
        leadingSpaces >= 2 ||
        /^(?:[-–—▸▹◦○])\s+/.test(trimmed) ||
        /^[-–—▸▹◦○](?=\S)/.test(trimmed);

      const parts = splitInlineDashSubpoints(seg, isSub);
      expanded.push(...parts);
    }
  }

  return expanded;
}

/**
 * Splits a primary bullet line into an optional `heading` (before `:`) and body `text`,
 * while avoiding false positives on URLs (`https://`) or time tokens (`09:30`).
 */
function splitHeadingPrefix(content: string): { heading?: string; text: string } {
  const trimmed = content.trim();
  const match = trimmed.match(HEADING_PREFIX_RE);
  if (!match) {
    return { text: trimmed };
  }

  const rawHeading = match[1].replace(/\*\*/g, '').trim();
  const rest = (match[2] ?? '').trim();

  if (rawHeading.length < 2 || /\d$/.test(rawHeading)) {
    return { text: trimmed };
  }

  return {
    heading: rawHeading,
    text: rest,
  };
}

/**
 * Parses raw itinerary step `details` (which may contain HTML fragments, HTML entities,
 * leading timestamps, inline or multi-line `•` primary headings/bullets, and `-` / indented subpoints)
 * into structured display blocks with one subpoint per item.
 */
export function parseTimelineDetails(details: string): TimelineDetailBlock[] {
  if (!details) return [];

  const htmlCleaned = decodeHtmlEntities(cleanHtmlToBulletText(details));
  const cleanText = decodeHtmlEntities(stripLeadingActivityTimestamp(htmlCleaned));
  if (!cleanText.trim()) return [];

  const rawLines = normalizeInlineStructure(cleanText);
  if (rawLines.length === 0) return [];

  type LineKind = 'bullet' | 'sub' | 'plain';
  const classified = rawLines.map((line) => {
    const leadingSpaces = line.match(/^\s*/)?.[0].length ?? 0;
    const trimmed = line.trim();

    if (leadingSpaces >= 2) {
      const stripped = trimmed
        .replace(SUB_MARKER_RE, '')
        .replace(PRIMARY_BULLET_RE, '')
        .replace(INDENTED_NUMBER_RE, '')
        .trim();
      return { kind: 'sub' as LineKind, text: stripped || trimmed };
    }

    if (PRIMARY_BULLET_RE.test(trimmed)) {
      const stripped = trimmed.replace(PRIMARY_BULLET_RE, '').trim();
      return { kind: 'bullet' as LineKind, text: stripped };
    }

    if (/^(?:[-–—▸▹◦○])\s+/.test(trimmed) || /^[-–—▸▹◦○](?=\S)/.test(trimmed)) {
      const stripped = trimmed.replace(SUB_MARKER_RE, '').trim();
      return { kind: 'sub' as LineKind, text: stripped };
    }

    return { kind: 'plain' as LineKind, text: trimmed };
  });

  const hasStructuredItems = classified.some((item) => item.kind !== 'plain');
  if (!hasStructuredItems) {
    return [{ type: 'plain', text: cleanText.trim() }];
  }

  const blocks: TimelineDetailBlock[] = [];
  let activeGroup: Extract<TimelineDetailBlock, { type: 'group' }> | null = null;

  for (const item of classified) {
    if (!item.text) continue;

    if (item.kind === 'bullet') {
      const { heading, text } = splitHeadingPrefix(item.text);
      activeGroup = {
        type: 'group',
        heading,
        text,
        subpoints: [],
      };
      blocks.push(activeGroup);
      continue;
    }

    if (item.kind === 'sub') {
      if (!activeGroup) {
        activeGroup = {
          type: 'group',
          text: '',
          subpoints: [],
        };
        blocks.push(activeGroup);
      }
      activeGroup.subpoints.push(item.text);
      continue;
    }

    activeGroup = null;
    blocks.push({ type: 'plain', text: item.text });
  }

  return blocks;
}

/**
 * Counts how many collapsible subpoints (or secondary bullet items) exist in parsed blocks.
 */
export function countCollapsibleItems(blocks: TimelineDetailBlock[]): number {
  let subpoints = 0;
  let groups = 0;
  for (const block of blocks) {
    if (block.type === 'group') {
      groups += 1;
      subpoints += block.subpoints.length;
    }
  }
  if (subpoints > 0) return subpoints;
  return groups > 1 ? groups - 1 : 0;
}

/**
 * Parses `**bold**` inline markdown spans into typed segments so literal asterisks never leak to the UI.
 */
export function parseInlineBold(text: string): InlineSegment[] {
  if (!text) return [];
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  const segments: InlineSegment[] = [];

  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      segments.push({ text: part.slice(2, -2), bold: true });
    } else {
      segments.push({ text: part, bold: false });
    }
  }

  return segments;
}
