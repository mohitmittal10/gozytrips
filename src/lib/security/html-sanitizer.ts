/**
 * Safe HTML & URL sanitization utilities for user-editable itinerary content.
 * Strips executable elements, event-handler attributes, and unsafe URI schemes
 * without requiring DOM execution.
 */

const DANGEROUS_TAG_BLOCK_RE =
  /<\s*(script|style|iframe|object|embed|svg|math|form|input|button|textarea|select|option|link|meta|base|noscript|template)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;

const DANGEROUS_SINGLE_TAG_RE =
  /<\s*\/?\s*(script|style|iframe|object|embed|svg|math|form|input|button|textarea|select|option|link|meta|base|noscript|template)\b[^>]*\/?>/gi;

const ALLOWED_TAGS = new Set([
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'del',
  'br',
  'p',
  'div',
  'span',
  'ul',
  'ol',
  'li',
  'small',
  'sub',
  'sup',
  'mark',
  'a',
]);

const SAFE_CSS_PROP_RE =
  /^(color|background-color|font-weight|font-style|text-decoration|text-align|display|flex|flex-direction|align-items|gap|padding-left|line-height|opacity|font-size|white-space|flex-shrink)$/i;

function sanitizeStyleAttr(rawStyle: string): string {
  const normalized = rawStyle.replace(/\/\*[\s\S]*?\*\//g, '');
  if (/(?:expression|javascript:|vbscript:|data:|url\s*\()/i.test(normalized)) {
    return '';
  }

  const safeDecls: string[] = [];
  for (const decl of normalized.split(';')) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim();
    const val = decl.slice(colonIdx + 1).trim();
    if (!SAFE_CSS_PROP_RE.test(prop)) continue;
    if (!val || /[<>{}\\]/.test(val)) continue;
    safeDecls.push(`${prop}: ${val}`);
  }
  return safeDecls.join('; ');
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Validates that a URL uses http:, https:, or a safe single-slash relative path
 * (rejecting protocol-relative `//evil.com`, `javascript:`, `data:`, `vbscript:`, and control chars).
 */
export function isSafeHttpOrRelativeUrl(raw: string | null | undefined): boolean {
  if (!raw || typeof raw !== 'string') return false;
  // Reject control characters / whitespace obfuscation (e.g. "java\nscript:")
  if (/[\u0000-\u001f\u007f]/.test(raw)) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;

  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.startsWith('/\\');
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Sanitizes rich-text HTML snippets prior to rendering via dangerouslySetInnerHTML.
 * Only allows safe inline/block formatting tags and safe attributes (`style`, `href` with http/https).
 */
export function sanitizeRichHtml(input: string): string {
  if (!input || typeof input !== 'string') return '';

  // Remove dangerous element blocks (and repeat once for nested obfuscation)
  let cleaned = input
    .replace(DANGEROUS_TAG_BLOCK_RE, '')
    .replace(DANGEROUS_TAG_BLOCK_RE, '')
    .replace(DANGEROUS_SINGLE_TAG_RE, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  // Filter every remaining tag against an explicit allowlist
  cleaned = cleaned.replace(/<\s*(\/?)\s*([a-zA-Z0-9-]+)([^>]*)>/g, (_match, slash, rawTag, rawAttrs) => {
    const tag = String(rawTag).toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      return '';
    }
    if (slash) {
      return tag === 'br' ? '' : `</${tag}>`;
    }
    if (tag === 'br') {
      return '<br />';
    }

    const attrsOut: string[] = [];
    const attrPattern = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let attrMatch: RegExpExecArray | null;
    while ((attrMatch = attrPattern.exec(rawAttrs)) !== null) {
      const attrName = attrMatch[1].toLowerCase();
      const attrVal = (attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '').trim();

      // Drop all event handlers (on*) and unknown attributes
      if (attrName.startsWith('on')) continue;

      if (attrName === 'style' && attrVal) {
        const safeStyle = sanitizeStyleAttr(attrVal);
        if (safeStyle) {
          attrsOut.push(`style="${escapeHtmlAttr(safeStyle)}"`);
        }
      } else if (tag === 'a' && attrName === 'href' && attrVal) {
        if (isSafeHttpOrRelativeUrl(attrVal)) {
          attrsOut.push(`href="${escapeHtmlAttr(attrVal)}" rel="noopener noreferrer" target="_blank"`);
        }
      }
    }

    return attrsOut.length > 0 ? `<${tag} ${attrsOut.join(' ')}>` : `<${tag}>`;
  });

  return cleaned;
}
