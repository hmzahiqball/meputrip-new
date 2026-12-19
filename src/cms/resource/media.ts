import { emptyMediaState, type MediaFormState } from "../MediaField";

export interface MediaRow {
  id: string;
  url: string;
  alt_text: string;
  caption: string | null;
  title: string | null;
  author: string | null;
  source_url: string | null;
  license: string | null;
  license_url: string | null;
  storage_bucket: string | null;
  storage_path: string | null;
}

export function unwrapMediaRow(
  media: MediaRow | MediaRow[] | null | undefined,
): MediaRow | null {
  if (!media) return null;
  return Array.isArray(media) ? (media[0] ?? null) : media;
}

export function mediaRowToState(media?: MediaRow | null): MediaFormState {
  if (!media) return emptyMediaState();
  return {
    mediaId: media.id,
    url: media.url,
    altText: media.alt_text ?? "",
    caption: media.caption ?? "",
    title: media.title ?? "",
    author: media.author ?? "",
    sourceUrl: media.source_url ?? "",
    license: media.license ?? "",
    licenseUrl: media.license_url ?? "",
    storageBucket: media.storage_bucket ?? null,
    storagePath: media.storage_path ?? null,
  };
}
