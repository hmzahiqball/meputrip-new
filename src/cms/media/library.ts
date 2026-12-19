export interface AssetRow {
  id: string;
  url: string;
  alt_text: string;
  author: string | null;
  license: string | null;
  storage_bucket: string | null;
  storage_path: string | null;
  created_at: string;
}

/** Something on the site that shows a media asset or a stored file. */
export interface Reference {
  /** "Destinasi", "Paket", ... */
  kind: string;
  label: string;
  mediaId?: string | null;
  url?: string | null;
}

export interface StoredFile {
  path: string;
  size: number;
  created_at: string;
}

export interface LibraryAsset extends AssetRow {
  usedBy: Reference[];
}

const DAY = 24 * 60 * 60 * 1000;

/** Usage of every asset, plus stored files nothing points at. */
export function buildLibrary(
  assets: AssetRow[],
  refs: Reference[],
  files: StoredFile[],
  now = Date.now(),
) {
  const byMedia = new Map<string, Reference[]>();
  for (const ref of refs)
    if (ref.mediaId)
      byMedia.set(ref.mediaId, [...(byMedia.get(ref.mediaId) ?? []), ref]);

  const library: LibraryAsset[] = assets.map((asset) => ({
    ...asset,
    usedBy: byMedia.get(asset.id) ?? [],
  }));

  // A file counts as used when an asset row or any URL column points at it.
  const pointed = new Set(
    assets.map((a) => a.storage_path).filter((p): p is string => Boolean(p)),
  );
  const urls = [...assets.map((a) => a.url), ...refs.map((r) => r.url ?? "")]
    .filter(Boolean)
    .map((u) => decodeURIComponent(u.split("?")[0]));
  const isPointedAt = (path: string) =>
    pointed.has(path) || urls.some((u) => u.endsWith(`/${path}`));

  const orphans = files.filter((f) => !isPointedAt(f.path));
  return {
    assets: library,
    // Fresh uploads may belong to a form that is still open: never offered.
    orphans: orphans.filter((f) => now - Date.parse(f.created_at) > DAY),
    recentOrphans: orphans.filter((f) => now - Date.parse(f.created_at) <= DAY)
      .length,
  };
}

export const isUnused = (asset: LibraryAsset) => asset.usedBy.length === 0;
export const missingAlt = (asset: LibraryAsset) => !asset.alt_text.trim();
