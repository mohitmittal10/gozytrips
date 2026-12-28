import { describe, it, expect } from 'vitest';
import { authorizeCron } from '@/lib/security/cron-auth';

describe('cron auth (fail-closed, header-only)', () => {
  it('rejects when CRON_SECRET is unset', () => {
    const req = {
      headers: new Headers({ authorization: 'Bearer anything' }),
    };
    expect(authorizeCron(req, undefined)).toBe(false);
  });

  it('accepts matching Authorization Bearer header', () => {
    const secret = 'super-secret-cron';
    const req = {
      headers: new Headers({ authorization: `Bearer ${secret}` }),
    };
    expect(authorizeCron(req, secret)).toBe(true);
  });

  it('accepts matching x-cron-secret header', () => {
    const secret = 'super-secret-cron';
    const req = {
      headers: new Headers({ 'x-cron-secret': secret }),
    };
    expect(authorizeCron(req, secret)).toBe(true);
  });

  it('rejects wrong secret', () => {
    const req = {
      headers: new Headers({ authorization: 'Bearer wrong-secret-xx' }),
    };
    expect(authorizeCron(req, 'super-secret-cron')).toBe(false);
  });

  it('rejects requests without auth headers (query secrets are not accepted)', () => {
    const req = {
      headers: new Headers(),
    };
    expect(authorizeCron(req, 'super-secret-cron')).toBe(false);
  });
});
