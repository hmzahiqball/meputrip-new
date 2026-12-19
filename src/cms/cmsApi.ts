import { getSupabaseClient } from "../services/supabase";

export const STORAGE_BUCKET = "meputrip-assets";

export async function uploadToStorage(
  file: File,
  folder:
    | "destinations"
    | "packages"
    | "industry"
    | "gallery"
    | "pdfs"
    | "testimonials"
    | "legal",
): Promise<{ publicUrl: string; storagePath: string }> {
  const supabase = getSupabaseClient();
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

  return { publicUrl: data.publicUrl, storagePath };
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
