import { emptyMediaState } from "../MediaField";
import { slugifyId } from "../cmsApi";
import { canonicalLabel, labelOptions } from "../labels";
import type { ResourceConfig } from "./ResourceEditor";
import { mediaRowToState, unwrapMediaRow, type MediaRow } from "./media";
import type { Store } from "./store";

export interface RegionRow {
  id: string;
  name: string;
}
export interface CityRow {
  id: string;
  region_id: string;
  name: string;
}
export interface CatalogContext {
  regions: RegionRow[];
  cities: CityRow[];
}

export async function loadCatalogContext(
  store: Store,
): Promise<CatalogContext> {
  const [regions, cities] = await Promise.all([
    store.list<RegionRow>("regions", "id, name", "sort_order"),
    store.list<CityRow>("cities", "id, region_id, name", "sort_order"),
  ]);
  return { regions, cities };
}

export const regionOptions = (ctx: CatalogContext) =>
  ctx.regions.map((r) => ({ value: r.id, label: r.name }));
export const cityOptions = (ctx: CatalogContext, regionId: string) =>
  ctx.cities
    .filter((c) => c.region_id === regionId)
    .map((c) => ({ value: c.id, label: c.name }));
export const firstCity = (ctx: CatalogContext, regionId: string) =>
  ctx.cities.find((c) => c.region_id === regionId)?.id ?? "";

export interface DestinationRow {
  id: string;
  region_id: string;
  city_id: string;
  name: string;
  category: string;
  description: string | null;
  media_id: string | null;
  fallback_image_url: string | null;
  fallback_image_alt: string | null;
  map_query: string | null;
  is_featured: boolean;
  is_published: boolean;
  sort_order: number;
  media?: MediaRow | MediaRow[] | null;
}

type DestinationForm = {
  id: string;
  region_id: string;
  city_id: string;
  name: string;
  category: string;
  description: string;
  map_query: string;
  is_featured: boolean;
  is_published: boolean;
};

const hasPhoto = (d: DestinationRow) =>
  Boolean(unwrapMediaRow(d.media)?.url || d.fallback_image_url);

export const destinationsResource: ResourceConfig<
  DestinationRow,
  DestinationForm,
  CatalogContext
> = {
  table: "destinations",
  select: "*, media:media_assets(*)",
  noun: "Destinasi",
  nameField: "name",
  loadContext: loadCatalogContext,
  emptyForm: (ctx, _rows, filterValue) => {
    const region =
      filterValue !== "all" ? filterValue : (ctx.regions[0]?.id ?? "jawa");
    return {
      id: "",
      region_id: region,
      city_id: firstCity(ctx, region),
      name: "",
      category: "Alam",
      description: "",
      map_query: "",
      is_featured: false,
      is_published: true,
    };
  },
  toForm: (d) => ({
    id: d.id,
    region_id: d.region_id,
    city_id: d.city_id,
    name: d.name,
    category: d.category,
    description: d.description ?? "",
    map_query: d.map_query ?? "",
    is_featured: d.is_featured,
    is_published: d.is_published,
  }),
  slug: (f) => f.id.trim() || slugifyId(`${f.city_id}-${f.name}`),
  toPayload: (f, info) => ({
    region_id: f.region_id,
    city_id: f.city_id,
    name: f.name.trim(),
    // "alam " joins the existing "Alam" instead of splitting the public filter
    category: canonicalLabel(
      f.category,
      labelOptions(info.rows.map((d) => d.category)),
    ),
    description: f.description.trim(),
    media_id: info.mediaId,
    fallback_image_url: info.fallbackUrl,
    fallback_image_alt: info.fallbackAlt,
    map_query: f.map_query.trim() || null,
    is_featured: f.is_featured,
    is_published: f.is_published,
    ...(info.isNew ? { sort_order: info.rows.length + 1 } : {}),
  }),
  fields: [
    [
      { kind: "text", name: "name", label: "Nama Destinasi", required: true },
      {
        kind: "suggest",
        name: "category",
        label: "Kategori",
        required: true,
        placeholder: "Pilih atau ketik kategori baru",
        suggestions: (rows) => labelOptions(rows.map((d) => d.category)),
      },
    ],
    [
      {
        kind: "select",
        name: "region_id",
        label: "Wilayah",
        options: (_f, ctx) => regionOptions(ctx),
        onChange: (region, _f, ctx) => ({ city_id: firstCity(ctx, region) }),
      },
      {
        kind: "select",
        name: "city_id",
        label: "Kota / Kawasan",
        required: true,
        options: (f, ctx) => cityOptions(ctx, f.region_id),
      },
    ],
    [
      {
        kind: "text",
        name: "id",
        label: "ID Slug",
        placeholder: "otomatis jika kosong",
        lockedWhenEditing: true,
      },
      { kind: "text", name: "map_query", label: "Query Google Maps" },
    ],
    { kind: "textarea", name: "description", label: "Deskripsi" },
    [
      { kind: "checkbox", name: "is_published", label: "Publish di web" },
      { kind: "checkbox", name: "is_featured", label: "Featured" },
    ],
  ],
  media: {
    label: "Foto Destinasi",
    folder: "destinations",
    allowFallback: true,
    altFallback: (f) => `Foto ${f.name}`,
    fromRow: (d) => {
      const m = unwrapMediaRow(d.media);
      return m
        ? mediaRowToState(m)
        : {
            ...emptyMediaState(),
            url: d.fallback_image_url ?? "",
            altText: d.fallback_image_alt ?? "",
          };
    },
  },
  list: {
    title: (d) => d.name,
    meta: (d, ctx) =>
      `${ctx.cities.find((c) => c.id === d.city_id)?.name ?? d.city_id} · ${d.category}`,
    search: (d) => `${d.name} ${d.city_id} ${d.category}`,
  },
  filter: {
    all: "Semua Wilayah",
    options: regionOptions,
    match: (d, region) => d.region_id === region,
  },
  checks: [
    { label: "foto", ok: hasPhoto },
    {
      label: "deskripsi",
      ok: (d) => (d.description ?? "").trim().length >= 40,
    },
    { label: "lokasi Maps", ok: (d) => Boolean(d.map_query?.trim()) },
  ],
  // Opens the city catalog on the public map (#/pesan-perjalanan/<region>/<city>).
  publicUrl: (d) => `#/pesan-perjalanan/${d.region_id}/${d.city_id}`,
  duplicate: (f) => ({
    ...f,
    id: "",
    name: `${f.name} (salinan)`,
    is_published: false,
  }),
};
