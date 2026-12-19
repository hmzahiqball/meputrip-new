import { getSupabaseClient } from "../../services/supabase";
import { STORAGE_BUCKET } from "../cmsApi";
import type { AssetRow, Reference, StoredFile } from "./library";

/** Data access of the media library (swappable for tests). */
export interface MediaSource {
  assets(): Promise<AssetRow[]>;
  references(): Promise<Reference[]>;
  files(): Promise<StoredFile[]>;
  updateAlt(id: string, altText: string): Promise<void>;
  /** deletes the rows and, for uploaded ones, their stored files */
  deleteAssets(assets: AssetRow[]): Promise<void>;
  deleteFiles(paths: string[]): Promise<void>;
}

// Upload folders used by uploadToStorage.
const FOLDERS = [
  "destinations",
  "packages",
  "industry",
  "gallery",
  "testimonials",
  "pdfs",
  "legal",
];

function check(error: { message: string } | null) {
  if (error) throw Error(error.message);
}

async function rows<T>(table: string, select: string): Promise<T[]> {
  const { data, error } = await getSupabaseClient().from(table).select(select);
  check(error);
  return (data ?? []) as T[];
}

type Named = { id: string; name: string; media_id: string | null };

export const supabaseMediaSource: MediaSource = {
  async assets() {
    const { data, error } = await getSupabaseClient()
      .from("media_assets")
      .select(
        "id, url, alt_text, author, license, storage_bucket, storage_path, created_at",
      )
      .order("created_at", { ascending: false });
    check(error);
    return (data ?? []) as AssetRow[];
  },

  async references() {
    const [dest, pkgs, sites, gallery, tMedia, pdfs, legal] = await Promise.all(
      [
        rows<Named & { fallback_image_url: string | null }>(
          "destinations",
          "id, name, media_id, fallback_image_url",
        ),
        rows<Named & { fallback_image_url: string | null }>(
          "packages",
          "id, name, media_id, fallback_image_url",
        ),
        rows<Named & { photo_reference_url: string | null }>(
          "industry_sites",
          "id, name, media_id, photo_reference_url",
        ),
        rows<{ title: string; media_id: string }>(
          "documentation_gallery",
          "title, media_id",
        ),
        rows<{ testimonial_id: string; url: string }>(
          "testimonial_media",
          "testimonial_id, url",
        ),
        rows<{ title: string; file_url: string }>(
          "catalog_pdfs",
          "title, file_url",
        ),
        rows<{ title: string; url: string }>("legal_documents", "title, url"),
      ],
    );
    return [
      ...dest.map((d) => ({
        kind: "Destinasi",
        label: d.name,
        mediaId: d.media_id,
        url: d.fallback_image_url,
      })),
      ...pkgs.map((p) => ({
        kind: "Paket",
        label: p.name,
        mediaId: p.media_id,
        url: p.fallback_image_url,
      })),
      ...sites.map((s) => ({
        kind: "Instansi",
        label: s.name,
        mediaId: s.media_id,
        url: s.photo_reference_url,
      })),
      ...gallery.map((g) => ({
        kind: "Galeri",
        label: g.title,
        mediaId: g.media_id,
      })),
      ...tMedia.map((t) => ({
        kind: "Testimoni",
        label: t.testimonial_id,
        url: t.url,
      })),
      ...pdfs.map((p) => ({ kind: "PDF", label: p.title, url: p.file_url })),
      ...legal.map((l) => ({ kind: "Legal", label: l.title, url: l.url })),
    ];
  },

  async files() {
    const bucket = getSupabaseClient().storage.from(STORAGE_BUCKET);
    const lists = await Promise.all(
      FOLDERS.map(async (folder) => {
        const { data, error } = await bucket.list(folder, { limit: 1000 });
        check(error);
        return (data ?? [])
          .filter((f) => f.id && !f.name.startsWith("."))
          .map((f) => ({
            path: `${folder}/${f.name}`,
            size: Number(f.metadata?.size ?? 0),
            created_at: f.created_at ?? new Date(0).toISOString(),
          }));
      }),
    );
    return lists.flat();
  },

  async updateAlt(id, altText) {
    check(
      (
        await getSupabaseClient()
          .from("media_assets")
          .update({ alt_text: altText })
          .eq("id", id)
      ).error,
    );
  },

  async deleteAssets(assets) {
    if (!assets.length) return;
    const supabase = getSupabaseClient();
    check(
      (
        await supabase
          .from("media_assets")
          .delete()
          .in(
            "id",
            assets.map((a) => a.id),
          )
      ).error,
    );
    const paths = assets
      .filter((a) => a.storage_bucket === STORAGE_BUCKET && a.storage_path)
      .map((a) => a.storage_path as string);
    if (paths.length) await supabaseMediaSource.deleteFiles(paths);
  },

  async deleteFiles(paths) {
    if (!paths.length) return;
    check(
      (await getSupabaseClient().storage.from(STORAGE_BUCKET).remove(paths))
        .error,
    );
  },
};
