'use client';

import React, { createContext, useContext, useEffect, useState, useMemo, useCallback, useRef } from 'react';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { useRouter, usePathname } from 'next/navigation';
import type { AgencySettings } from '@/types/agency-settings';

interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  company_name: string | null;
  business_email: string | null;
  business_phone: string | null;
  website: string | null;
  brand_color: string | null;
  logo_url?: string | null;
  has_google_backup?: boolean;
  account_role?: 'agent' | 'client';
  plan_type?: string | null;
  google_drive_folder_id: string | null;
  backup_frequency: string | null;
  last_backup_date: string | null;
  created_at: string;
  updated_at: string;
}

interface UserPreferences {
  user_id: string;
  default_pdf_theme: string | null;
  my_trips_preferences: any;
  crm_visible_columns: any;
  crm_sort: any;
  crm_filters: any;
  crm_filter_presets: any;
  crm_last_viewed_activity_at: string | null;
  pdf_preview_zoom: number | null;
  backup_prompt_dismissed: boolean | null;
  pending_import_backup: boolean | null;
  updated_at: string | null;
}

interface AuthContextType {
  user: User | null;
  userProfile: UserProfile | null;
  agencySettings: AgencySettings | null;
  userPreferences: UserPreferences | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  refreshPreferences: () => Promise<void>;
  updatePreferences: (updates: Partial<UserPreferences>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const PUBLIC_ANON_PATHS = new Set(['/', '/pricing', '/privacy', '/terms', '/security']);

function hasSupabaseAuthIndicators(): boolean {
  if (typeof window === 'undefined') return false;
  const cookie = document.cookie || '';
  if (cookie.includes('sb-') && cookie.includes('auth-token')) {
    return true;
  }
  const search = window.location.search || '';
  if (search.includes('code=') || search.includes('token_hash=')) {
    return true;
  }
  const hash = window.location.hash || '';
  if (hash.includes('access_token=') || hash.includes('refresh_token=')) {
    return true;
  }
  return false;
}

function shouldLoadAuthClient(pathname: string | null): boolean {
  if (!pathname || !PUBLIC_ANON_PATHS.has(pathname)) {
    return true;
  }
  return hasSupabaseAuthIndicators();
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [agencySettings, setAgencySettings] = useState<AgencySettings | null>(null);
  const [userPreferences, setUserPreferences] = useState<UserPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [authEnabled, setAuthEnabled] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  const supabaseRef = useRef<SupabaseClient | null>(null);
  const authInitializedRef = useRef(false);

  const getSupabase = useCallback(async (): Promise<SupabaseClient> => {
    if (supabaseRef.current) {
      return supabaseRef.current;
    }
    const { createClient } = await import('@/lib/supabase/client');
    const client = createClient();
    supabaseRef.current = client;
    return client;
  }, []);

  // One-way latch: keep @supabase/supabase-js out of public marketing pages
  // when there is no auth cookie or OAuth callback, and activate it as soon
  // as the user navigates to an app/auth route or has an auth cookie.
  useEffect(() => {
    if (authEnabled) return;
    if (shouldLoadAuthClient(pathname)) {
      const rafId = window.requestAnimationFrame(() => {
        setLoading(true);
        setAuthEnabled(true);
      });
      return () => window.cancelAnimationFrame(rafId);
    }
    const rafId = window.requestAnimationFrame(() => setLoading(false));
    return () => window.cancelAnimationFrame(rafId);
  }, [pathname, authEnabled]);

  useEffect(() => {
    if (!authEnabled || authInitializedRef.current) {
      return;
    }

    authInitializedRef.current = true;
    let cancelled = false;
    let subscription: { unsubscribe: () => void } | null = null;

    const AUTH_LOADING_FALLBACK_MS = 5000;
    const timeout = setTimeout(() => {
      if (!cancelled) {
        setAuthReady(true);
        setLoading((prev) => {
          if (prev) {
            console.warn('[Auth] Fallback: resolving loading state after timeout');
          }
          return false;
        });
      }
    }, AUTH_LOADING_FALLBACK_MS);

    getSupabase()
      .then((supabase) => {
        if (cancelled) return;

        // Set up auth state listener — only update user state synchronously.
        // Do NOT perform any async Supabase calls (like fetching profile) inside
        // this callback, as it holds the auth lock and will cause contention.
        const { data } = supabase.auth.onAuthStateChange((_event, session) => {
          setUser(session?.user || null);
          setAuthReady(true);
          if (!session?.user) {
            setUserProfile(null);
            setAgencySettings(null);
            setUserPreferences(null);
            setLoading(false);
          }

          // Log login events (fire-and-forget, outside of the auth lock)
          if (_event === 'SIGNED_IN' && session?.user) {
            const signedInUser = session.user;
            setTimeout(() => {
              import('@/lib/audit-logger')
                .then(({ logAuditEvent }) =>
                  logAuditEvent(signedInUser.id, 'LOGIN', 'User signed in', {
                    entityType: 'session',
                    metadata: { provider: signedInUser.app_metadata?.provider || 'email' },
                  })
                )
                .catch(() => {});
            }, 0);
          }
        });

        subscription = data.subscription;
      })
      .catch((error) => {
        console.error('[Auth] Failed to initialize auth client:', error);
        if (!cancelled) {
          setAuthReady(true);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      clearTimeout(timeout);
      subscription?.unsubscribe();
      authInitializedRef.current = false;
    };
  }, [authEnabled, getSupabase]);

  const fetchUserProfile = useCallback(async (userId: string) => {
    try {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .from('user_profiles')
        .select('id, email, full_name, avatar_url, bio, company_name, business_email, business_phone, website, brand_color, logo_url, google_drive_folder_id, backup_frequency, last_backup_date, plan_type, account_role, created_at, updated_at')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        console.error('Error fetching user profile:', error.message || error);
      } else if (data) {
        setUserProfile(data as UserProfile);
      }
    } catch (error) {
      console.error('Error fetching user profile:', error);
    }
  }, [getSupabase]);

  const fetchAgencySettings = useCallback(async (userId: string) => {
    try {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .from('agency_settings')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) {
        console.error('Error fetching agency settings:', error.message || error);
      } else if (data) {
        setAgencySettings(data as AgencySettings);
      }
    } catch (error) {
      console.error('Error fetching agency settings:', error);
    }
  }, [getSupabase]);

  const fetchUserPreferences = useCallback(async (userId: string) => {
    try {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .from('user_preferences')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) {
        console.error('Error fetching user preferences:', error.message || error);
      } else if (data) {
        setUserPreferences(data as UserPreferences);
      } else {
        // Create default preferences if they don't exist
        const { data: newData, error: insertError } = await supabase
          .from('user_preferences')
          .insert([{ user_id: userId }])
          .select()
          .maybeSingle();

        if (!insertError && newData) {
          setUserPreferences(newData as UserPreferences);
        }
      }
    } catch (error) {
      console.error('Error fetching user preferences:', error);
    }
  }, [getSupabase]);

  const bootstrapUserData = useCallback(async (userId: string) => {
    setLoading(true);
    try {
      const supabase = await getSupabase();
      const { data, error } = await supabase.rpc('get_user_bootstrap_data', {
        target_user_id: userId,
      });

      if (error) {
        const isNetworkError =
          typeof error.message === 'string' &&
          (error.message.includes('Failed to fetch') ||
            error.message.includes('network') ||
            error.message.includes('timeout'));

        console.warn('Error bootstrapping user data via RPC:', error.message || error);

        if (isNetworkError) {
          console.warn('[Auth] Supabase endpoint is unreachable (network timeout or offline). Skipping fallback table fetches.');
          return;
        }

        // Fallback to individual fetches if RPC fails (e.g. migration not yet applied)
        await Promise.all([
          fetchUserProfile(userId),
          fetchAgencySettings(userId),
          fetchUserPreferences(userId),
        ]);
        return;
      }

      if (data) {
        const { profile, settings, preferences } = data as any;
        if (profile) setUserProfile(profile as UserProfile);
        if (settings) setAgencySettings(settings as AgencySettings);
        if (preferences) setUserPreferences(preferences as UserPreferences);
      }
    } catch (error) {
      console.error('Error in bootstrapUserData:', error);
    } finally {
      setLoading(false);
    }
  }, [getSupabase, fetchUserProfile, fetchAgencySettings, fetchUserPreferences]);

  // Fetch user profile separately — runs AFTER the auth lock is released.
  useEffect(() => {
    if (user?.id) {
      bootstrapUserData(user.id);
    }
  }, [user?.id, bootstrapUserData]);

  const refreshProfile = useCallback(async () => {
    if (user) {
      await fetchUserProfile(user.id);
    }
  }, [user, fetchUserProfile]);

  const refreshSettings = useCallback(async () => {
    if (user) {
      await fetchAgencySettings(user.id);
    }
  }, [user, fetchAgencySettings]);

  const refreshPreferences = useCallback(async () => {
    if (user) {
      await fetchUserPreferences(user.id);
    }
  }, [user, fetchUserPreferences]);

  const updatePreferences = useCallback(async (updates: Partial<UserPreferences>) => {
    if (!user) return;

    try {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .from('user_preferences')
        .upsert({
          ...updates,
          user_id: user.id,
          updated_at: new Date().toISOString(),
        })
        .select()
        .maybeSingle();

      if (error) {
        console.error('Error updating user preferences:', error.message || error);
        throw error;
      } else if (data) {
        setUserPreferences(data as UserPreferences);
      }
    } catch (error) {
      console.error('Error updating user preferences:', error);
      throw error;
    }
  }, [user, getSupabase]);

  const signOut = useCallback(async () => {
    try {
      const supabase = await getSupabase();
      // Log logout before clearing the session
      if (user) {
        try {
          const { logAuditEvent } = await import('@/lib/audit-logger');
          await logAuditEvent(user.id, 'LOGOUT', 'User signed out', {
            entityType: 'session',
          });
        } catch {
          // Audit logging must not block sign out
        }
      }
      await supabase.auth.signOut();
      setUser(null);
      setUserProfile(null);
      setAgencySettings(null);
      router.push('/auth/login');
    } catch (error) {
      console.error('Error signing out:', error);
    }
  }, [user, getSupabase, router]);

  const needsAuthForCurrentPath = !pathname || !PUBLIC_ANON_PATHS.has(pathname);
  const effectiveLoading = loading || (needsAuthForCurrentPath && !authReady);

  const contextValue = useMemo(
    () => ({
      user,
      userProfile,
      agencySettings,
      userPreferences,
      loading: effectiveLoading,
      signOut,
      refreshProfile,
      refreshSettings,
      refreshPreferences,
      updatePreferences,
    }),
    [
      user,
      userProfile,
      agencySettings,
      userPreferences,
      effectiveLoading,
      signOut,
      refreshProfile,
      refreshSettings,
      refreshPreferences,
      updatePreferences,
    ]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
