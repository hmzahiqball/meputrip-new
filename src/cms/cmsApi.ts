import { getSupabaseClient } from "../services/supabase";

export const STORAGE_BUCKET = "meputrip-assets";

const MAX_IMAGE_SIDE = 1600;
const WEBP_QUALITY = 0.82;

/**
 * Shrinks a photo in the browser before upload: longest side ≤ 1600 px,
 * re-encoded as WebP. A 5–8 MB phone photo usually ends up at 150–300 KB, which
 * is what visitors on slow phones download. Returns the original file when it
 * is not a JPEG/PNG/WebP, when the browser cannot encode WebP, or when the
 * result would not be smaller.
 */
export async function optimizeImage(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    const scale = Math.min(
      1,
      MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas
      .getContext("2d")
      ?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", WEBP_QUALITY),
    );
    if (!blob || blob.type !== "image/webp" || blob.size >= file.size)
      return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", {
      type: "image/webp",
    });
  } catch {
    return file;
  }
}

export function formatBytes(bytes: number) {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export async function uploadToStorage(
  original: File,
  folder:
    | "destinations"
    | "packages"
    | "industry"
    | "gallery"
    | "pdfs"
    | "testimonials"
    | "legal"
    | "seo",
): Promise<{
  publicUrl: string;
  storagePath: string;
  originalSize: number;
  finalSize: number;
}> {
  const supabase = getSupabaseClient();
  // Legal scans and PDFs keep full resolution so they stay legible.
  const file =
    folder === "legal" || folder === "pdfs"
      ? original
      : await optimizeImage(original);
  const safeName = file.name
    .toLowerCase()
    .replace(/[^a-z0-9.\-_]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const storagePath = `${folder}/${Date.now()}-${safeName}`;

  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, file, {
      cacheControl: "3600",
      upsert: false,
    });
  if (error) throw Error(`Upload gagal: ${error.message}`);

  const { data } = supabase.storage
    .from(STORAGE_BUCKET)
    .getPublicUrl(storagePath);

  return {
    publicUrl: data.publicUrl,
    storagePath,
    originalSize: original.size,
    finalSize: file.size,
  };
}

export interface MediaAssetInput {
  url: string;
  storageBucket?: string | null;
  storagePath?: string | null;
  altText: string;
  caption?: string | null;
  title?: string | null;
  author?: string | null;
  sourceUrl?: string | null;
  license?: string | null;
  licenseUrl?: string | null;
}

export async function upsertMediaAsset(
  input: MediaAssetInput,
  existingId?: string | null,
): Promise<string> {
  const supabase = getSupabaseClient();
  const payload = {
    url: input.url.trim(),
    storage_bucket: input.storageBucket ?? null,
    storage_path: input.storagePath ?? null,
    alt_text: input.altText.trim(),
    caption: input.caption?.trim() || null,
    title: input.title?.trim() || null,
    author: input.author?.trim() || null,
    source_url: input.sourceUrl?.trim() || null,
    license: input.license?.trim() || null,
    license_url: input.licenseUrl?.trim() || null,
  };

  if (existingId) {
    const { error } = await supabase
      .from("media_assets")
      .update(payload)
      .eq("id", existingId);
    if (error) throw Error(error.message);
    return existingId;
  }

  const { data, error } = await supabase
    .from("media_assets")
    .insert(payload)
    .select("id")
    .single();
  if (error) throw Error(error.message);
  return data.id;
}

export function slugifyId(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
