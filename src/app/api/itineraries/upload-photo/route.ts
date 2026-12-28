import { NextResponse } from "next/server";
import { createServerComponentClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, RateLimitError } from "@/lib/security/rate-limiter";

const BUCKET = "itinerary-photos";
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

const ALLOWED_IMAGE_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

/**
 * Verifies actual file magic bytes so client-declared MIME types and SVG XSS payloads are rejected.
 */
function detectVerifiedImageMime(buffer: Buffer): "image/jpeg" | "image/png" | "image/webp" | "image/gif" | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // GIF: GIF87a or GIF89a
  const header6 = buffer.subarray(0, 6).toString("ascii");
  if (header6 === "GIF87a" || header6 === "GIF89a") {
    return "image/gif";
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

export async function POST(request: Request) {
  try {
    const supabaseAdmin = createAdminClient();
    const supabase = await createServerComponentClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
      await checkRateLimit(user.id, "photo_upload", { maxCalls: 30, windowSeconds: 60 });
    } catch (err) {
      if (err instanceof RateLimitError) {
        return NextResponse.json(
          { error: err.message },
          { status: 429, headers: { "Retry-After": String(err.retryAfterSeconds) } }
        );
      }
      throw err;
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    if (!ALLOWED_IMAGE_MIME_TO_EXT[file.type.toLowerCase()]) {
      return NextResponse.json(
        { error: "Only JPEG, PNG, WebP, and GIF images are allowed" },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_SIZE_BYTES) {
      return NextResponse.json({ error: "File must be between 1 byte and 5MB" }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const verifiedMime = detectVerifiedImageMime(buffer);
    if (!verifiedMime) {
      return NextResponse.json(
        { error: "File content does not match a supported image format" },
        { status: 400 }
      );
    }

    const ext = ALLOWED_IMAGE_MIME_TO_EXT[verifiedMime];
    const timestamp = Date.now();
    const randomId = crypto.randomUUID().slice(0, 8);
    const filePath = `${user.id}/${timestamp}-${randomId}.${ext}`;

    const { error: uploadError } = await supabaseAdmin.storage
      .from(BUCKET)
      .upload(filePath, buffer, { upsert: false, contentType: verifiedMime });

    if (uploadError) {
      console.error("[upload-photo] Storage upload error:", uploadError);
      return NextResponse.json({ error: "Failed to upload photo" }, { status: 500 });
    }

    const { data: urlData } = supabaseAdmin.storage
      .from(BUCKET)
      .getPublicUrl(filePath);

    const publicUrl = urlData.publicUrl;

    try {
      const cleanTitle = file.name ? file.name.replace(/\.[^/.]+$/, "").slice(0, 120) : "Uploaded Photo";
      await (supabaseAdmin as any).from("photo_archive").upsert({
        user_id: user.id,
        url: publicUrl,
        title: cleanTitle,
        source: "uploaded",
        metadata: {
          size: file.size,
          type: verifiedMime,
          originalName: file.name.slice(0, 120),
        },
      }, { onConflict: "user_id,url", ignoreDuplicates: true });
    } catch (archiveErr) {
      console.warn("[upload-photo] Notice: Could not record to photo_archive:", archiveErr);
    }

    return NextResponse.json({ url: publicUrl });
  } catch (err: any) {
    console.error("[upload-photo] Unexpected error:", err);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
