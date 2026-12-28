import { google } from 'googleapis';

export function resolveAppOrigin(fallbackOrigin: string): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  return fallbackOrigin.replace(/\/+$/, '');
}

export function getGoogleOAuth2Client(fallbackOrigin: string) {
  const origin = resolveAppOrigin(fallbackOrigin);
  return new google.auth.OAuth2(
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    `${origin}/api/google/callback`
  );
}
