import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

const PROTECTED_PAGE_PREFIXES = [
  '/the-lab',
  '/profile',
  '/clients',
  '/crm',
  '/bookings',
  '/leads',
  '/token-usage',
];

function isProtectedAgentRoute(pathname: string): boolean {
  if (PROTECTED_PAGE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return true;
  }
  return pathname.startsWith('/itinerary/') && pathname.includes('/editor');
}

const REQUEST_ID_RE = /^[A-Za-z0-9._-]{8,64}$/;

function resolveRequestId(request: NextRequest): string {
  const incoming = request.headers.get('x-request-id');
  if (incoming && REQUEST_ID_RE.test(incoming)) {
    return incoming;
  }
  return crypto.randomUUID();
}

/**
 * Refreshes the auth session cookie and enforces authenticated agent access
 * on internal application routes and token-stats API surfaces at the edge.
 */
export async function middleware(request: NextRequest) {
  const requestId = resolveRequestId(request);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-request-id', requestId);

  let response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  const withRequestId = (res: NextResponse): NextResponse => {
    res.headers.set('x-request-id', requestId);
    return res;
  };

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  let user: {
    id: string;
    app_metadata?: Record<string, unknown>;
    user_metadata?: Record<string, unknown>;
  } | null = null;

  const { pathname } = request.nextUrl;
  const needsAuthCheck =
    isProtectedAgentRoute(pathname) || pathname.startsWith('/api/token-stats');
  const hasAuthCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith('sb-') && cookie.name.includes('auth-token'));

  if (supabaseUrl && supabaseAnonKey && (needsAuthCheck || hasAuthCookie)) {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request: { headers: requestHeaders } });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    });

    const { data } = await supabase.auth.getUser();
    user = data.user;
  }

  const isClientRole =
    user?.app_metadata?.role === 'client' ||
    user?.user_metadata?.role === 'client';

  if (pathname.startsWith('/api/token-stats')) {
    const hasApiKeyHeader = Boolean(request.headers.get('x-api-key'));
    if (!hasApiKeyHeader) {
      if (!user) {
        return withRequestId(NextResponse.json({ error: 'Unauthorized' }, { status: 401 }));
      }
      if (isClientRole) {
        return withRequestId(NextResponse.json({ error: 'Forbidden' }, { status: 403 }));
      }
    }
  }

  if (isProtectedAgentRoute(pathname)) {
    if (!user) {
      const loginUrl = new URL('/auth/login', request.url);
      const redirectTarget = `${pathname}${request.nextUrl.search}`;
      loginUrl.searchParams.set('redirect', redirectTarget);
      return withRequestId(NextResponse.redirect(loginUrl));
    }
    if (isClientRole) {
      return withRequestId(NextResponse.redirect(new URL('/', request.url)));
    }
  }

  return withRequestId(response);
}

export const config = {
  matcher: [
    '/api/token-stats/:path*',
    '/token-usage',
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|mp4|woff2?|ico)$).*)',
  ],
};
