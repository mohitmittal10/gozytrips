import { describe, expect, it } from 'vitest';
import { DEFAULT_POST_AUTH_REDIRECT, getSafeRedirectPath } from '@/lib/security/redirect';

describe('getSafeRedirectPath', () => {
  it('falls back to /the-lab when redirect is missing or empty', () => {
    expect(DEFAULT_POST_AUTH_REDIRECT).toBe('/the-lab');
    expect(getSafeRedirectPath(null)).toBe('/the-lab');
    expect(getSafeRedirectPath(undefined)).toBe('/the-lab');
    expect(getSafeRedirectPath('')).toBe('/the-lab');
    expect(getSafeRedirectPath('   ')).toBe('/the-lab');
  });

  it('preserves valid internal paths and query parameters', () => {
    expect(getSafeRedirectPath('/crm')).toBe('/crm');
    expect(getSafeRedirectPath('/crm?tab=clients')).toBe('/crm?tab=clients');
    expect(getSafeRedirectPath('/the-lab?itineraryId=abc-123')).toBe('/the-lab?itineraryId=abc-123');
    expect(getSafeRedirectPath('/pricing')).toBe('/pricing');
    expect(getSafeRedirectPath('/leads?status=new')).toBe('/leads?status=new');
  });

  it('rejects external, protocol-relative, backslash, and control-character redirects', () => {
    expect(getSafeRedirectPath('https://evil.com')).toBe('/the-lab');
    expect(getSafeRedirectPath('//evil.com')).toBe('/the-lab');
    expect(getSafeRedirectPath('/\\evil.com')).toBe('/the-lab');
    expect(getSafeRedirectPath('javascript:alert(1)')).toBe('/the-lab');
    expect(getSafeRedirectPath('/crm\r\nSet-Cookie: a=b')).toBe('/the-lab');
  });

  it('prevents redirect loops back to login or signup pages', () => {
    expect(getSafeRedirectPath('/auth/login')).toBe('/the-lab');
    expect(getSafeRedirectPath('/auth/login?redirect=/crm')).toBe('/the-lab');
    expect(getSafeRedirectPath('/auth/signup')).toBe('/the-lab');
  });
});
