import { NextResponse } from "next/server";
import { createServerComponentClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sanitizeText } from "@/lib/security/input-sanitizer";

// Lightweight per-instance throttle to supplement Supabase Auth's native signup rate limiting
const signupAttempts = new Map<string, { count: number; resetAt: number }>();

function checkSignupThrottle(key: string, maxAttempts = 5, windowMs = 300_000): boolean {
  const now = Date.now();
  const entry = signupAttempts.get(key);
  if (!entry || now >= entry.resetAt) {
    if (signupAttempts.size > 5000) signupAttempts.clear();
    signupAttempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxAttempts) {
    return false;
  }
  entry.count += 1;
  return true;
}

/**
 * POST /api/client-portal/signup
 * Registers a client-portal user tied to an active enquiry form and stamps
 * immutable app_metadata.role = 'client' and user_profiles.account_role = 'client'
 * so clients cannot escalate privileges via client-editable user_metadata.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const shareToken = typeof body?.shareToken === "string" ? body.shareToken.trim() : "";
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const name = typeof body?.name === "string" ? sanitizeText(body.name, 100) : "";

    if (!shareToken || shareToken.length < 10) {
      return NextResponse.json({ error: "Invalid enquiry portal link." }, { status: 400 });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }
    if (password.length < 6 || password.length > 128) {
      return NextResponse.json({ error: "Password must be between 6 and 128 characters." }, { status: 400 });
    }

    const clientIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";
    if (!checkSignupThrottle(`${clientIp}:${email}`)) {
      return NextResponse.json(
        { error: "Too many signup attempts. Please wait a few minutes and try again." },
        { status: 429, headers: { "Retry-After": "300" } }
      );
    }

    const admin = createAdminClient();
    const { data: form, error: formError } = await (admin as any)
      .from("client_enquiry_forms")
      .select("id, status, expires_at")
      .eq("share_token", shareToken)
      .maybeSingle();

    if (formError || !form || form.status !== "active") {
      return NextResponse.json({ error: "This enquiry form is no longer active." }, { status: 410 });
    }
    if (form.expires_at && new Date(form.expires_at) < new Date()) {
      return NextResponse.json({ error: "This enquiry form has expired." }, { status: 410 });
    }

    const supabase = await createServerComponentClient();
    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name || email.split("@")[0], role: "client" },
      },
    });

    if (signUpError) {
      const status = signUpError.status && signUpError.status >= 400 && signUpError.status < 500
        ? signUpError.status
        : 400;
      return NextResponse.json(
        { error: signUpError.message || "Unable to create account." },
        { status }
      );
    }

    if (data.user) {
      await admin.auth.admin.updateUserById(data.user.id, {
        app_metadata: {
          ...(data.user.app_metadata || {}),
          role: "client",
        },
      });

      await (admin as any)
        .from("user_profiles")
        .upsert(
          {
            id: data.user.id,
            email,
            full_name: name || email.split("@")[0],
            account_role: "client",
            plan_type: "starter",
          },
          { onConflict: "id" }
        );
    }

    return NextResponse.json({
      ok: true,
      hasSession: Boolean(data.session),
      needsEmailConfirmation: Boolean(data.user && !data.session),
    });
  } catch (err) {
    console.error("[POST /api/client-portal/signup] Error:", err);
    return NextResponse.json({ error: "Unable to create account." }, { status: 500 });
  }
}
