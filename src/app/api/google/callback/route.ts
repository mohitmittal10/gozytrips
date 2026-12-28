import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerComponentClient } from '@/lib/supabase/server';
import { getGoogleOAuth2Client, resolveAppOrigin } from '@/lib/google-auth';
import { logger } from '@/lib/logger';

export async function GET(request: Request) {
  const { searchParams, origin: requestOrigin } = new URL(request.url);
  const origin = resolveAppOrigin(requestOrigin);
  const code = searchParams.get('code');
  const state = searchParams.get('state');

  if (!code) {
    return NextResponse.redirect(`${origin}/profile?error=NoCode`);
  }

  // Validate OAuth CSRF state parameter
  const cookieStore = await cookies();
  const savedState = cookieStore.get('google_oauth_state')?.value;
  cookieStore.delete('google_oauth_state');

  if (!state || !savedState || state !== savedState) {
    logger.warn('google_oauth.state_mismatch');
    return NextResponse.redirect(`${origin}/profile?error=StateMismatch`);
  }

  const supabase = await createServerComponentClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(`${origin}/profile?error=Unauthorized`);
  }

  const oauth2Client = getGoogleOAuth2Client(origin);

  try {
    const { tokens } = await oauth2Client.getToken(code);

    if (tokens.refresh_token) {
      const { error: dbError } = await supabase
        .from('user_profiles')
        .update({ google_refresh_token: tokens.refresh_token })
        .eq('id', user.id);

      if (dbError) {
        logger.error('google_oauth.save_refresh_token_failed', { userId: user.id, error: dbError });
        return NextResponse.redirect(`${origin}/profile?error=SaveFailed`);
      }

      return NextResponse.redirect(`${origin}/profile?google_connected=true`);
    }

    // Check if user already had a refresh_token stored before redirecting as connected
    const { data: existingProfile } = await supabase
      .from('user_profiles')
      .select('id')
      .eq('id', user.id)
      .not('google_refresh_token', 'is', null)
      .maybeSingle();

    if (!existingProfile) {
      logger.warn('google_oauth.missing_refresh_token', { userId: user.id });
      return NextResponse.redirect(`${origin}/profile?error=NoRefreshToken`);
    }

    return NextResponse.redirect(`${origin}/profile?google_connected=true`);
  } catch (error) {
    logger.error('google_oauth.exchange_failed', { userId: user.id, error });
    return NextResponse.redirect(`${origin}/profile?error=OAuthFailed`);
  }
}
