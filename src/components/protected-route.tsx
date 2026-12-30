'use client';

import { useAuth } from '@/contexts/auth-context';
import { useRouter, usePathname } from 'next/navigation';
import { useEffect } from 'react';
import UniqueLoading from './ui/morph-loading';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

const protectedRoutes = [
  '/the-lab',
  '/profile',
  '/clients',
  '/crm',
  '/bookings',
  '/leads',
  '/token-usage',
];

function isProtectedAgentPath(pathname: string): boolean {
  if (protectedRoutes.some((route) => pathname === route || pathname.startsWith(`${route}/`))) {
    return true;
  }
  return pathname.startsWith('/itinerary/') && pathname.includes('/editor');
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, userProfile, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const isProtectedRoute = isProtectedAgentPath(pathname);
  const isClientRole =
    user?.app_metadata?.role === 'client' ||
    user?.user_metadata?.role === 'client' ||
    userProfile?.account_role === 'client';

  useEffect(() => {
    if (!loading && !user && isProtectedRoute) {
      const search = typeof window !== 'undefined' ? window.location.search : '';
      const redirectTarget = `${pathname}${search}`;
      router.push(`/auth/login?redirect=${encodeURIComponent(redirectTarget)}`);
    } else if (!loading && user && isClientRole && isProtectedRoute) {
      // Clients are restricted from internal agency tools and CRM surfaces
      router.push('/');
    }
  }, [user, loading, router, pathname, isProtectedRoute, isClientRole]);

  if (loading && isProtectedRoute) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#050505]">
        <div className="relative group">
          <div className="absolute -inset-4 bg-primary/20 rounded-full blur-2xl opacity-50 group-hover:opacity-75 transition-opacity" />
          <UniqueLoading variant="morph" size="lg" className="relative z-10" />
        </div>
      </div>
    );
  }

  // Prevent flash of protected agency content for unauthenticated visitors or client accounts
  if (isProtectedRoute && (!user || isClientRole)) {
    return null;
  }

  return <>{children}</>;
}
