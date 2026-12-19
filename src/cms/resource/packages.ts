import { createElement } from "react";
import { slugifyId } from "../cmsApi";
import PackageExtras from "./PackageExtras";
import type { ResourceConfig } from "./ResourceEditor";
import {
  cityOptions,
  firstCity,
  loadCatalogContext,
  regionOptions,
  type CatalogContext,
} from "./destinations";
import { mediaRowToState, unwrapMediaRow, type MediaRow } from "./media";
import { emptyMediaState } from "../MediaField";

const DEFAULT_COVER = "/images/forest.jpg";

export interface PackageRow {
  id: string;
  region_id: string;
  city_id: string;
  name: string;
  type: "open" | "private";
  duration_label: string;
  duration_days: number | null;
  duration_nights: number | null;
  price_display: string;
  price_amount: number | null;
  departure_summary: string;
  availability_label: string;
  min_pax: number;
  max_pax: number | null;
  media_id: string | null;
  fallback_image_url: string;
  description: string;
  is_featured: boolean;
  is_published: boolean;
  sort_order: number;
  media?: MediaRow | MediaRow[] | null;
  itineraries?: Array<{
    id: string;
    day_number: number;
    title: string;
    activities: string;
    meals: string | null;
    accommodation: string | null;
  }>;
  inclusions?: Array<{
    id: string;
    kind: "included" | "excluded";
    item_text: string;
    sort_order: number;
  }>;
  departures?: Array<{
    id: string;
    departure_date: string;
    return_date: string | null;
    quota_total: number;
    quota_booked: number;
    status: "open" | "almost_full" | "full" | "cancelled";
    notes: string | null;
  }>;
}

type PackageForm = {
  id: string;
  region_id: string;
  city_id: string;
  name: string;
  type: string;
  duration_label: string;
  price_display: string;
  departure_summary: string;
  availability_label: string;
  description: string;
  is_published: boolean;
};

/** "3 hari · 2 malam" → { days: 3, nights: 2 } (missing parts are null) */
export function parseDuration(label: string) {
  const days = /(\d+)\s*(hari|day)/i.exec(label);
  const nights = /(\d+)\s*(malam|night)/i.exec(label);
  return {
    days: days ? Number(days[1]) : null,
    nights: nights ? Number(nights[1]) : null,
  };
}

export const packagesResource: ResourceConfig<
  PackageRow,
  PackageForm,
  CatalogContext
> = {
  table: "packages",
  select:
    "*, media:media_assets(*), itineraries:package_itineraries(*), inclusions:package_inclusions(*), departures:package_departures(*)",
  noun: "Paket",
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
      type: "open",
      duration_label: "3 hari · 2 malam",
      price_display: "",
      departure_summary: "",
      availability_label: "Tersedia",
      description: "",
      is_published: true,
    };
  },
  toForm: (p) => ({
    id: p.id,
    region_id: p.region_id,
    city_id: p.city_id,
    name: p.name,
    type: p.type,
    duration_label: p.duration_label,
    price_display: p.price_display,
    departure_summary: p.departure_summary,
    availability_label: p.availability_label,
    description: p.description,
    is_published: p.is_published,
  }),
  slug: (f) => f.id.trim() || slugifyId(`trip-${f.name}`),
  toPayload: (f, info) => {
    const duration = parseDuration(f.duration_label);
    return {
      region_id: f.region_id,
      city_id: f.city_id,
      name: f.name.trim(),
      type: f.type,
      duration_label: f.duration_label.trim(),
      ...(duration.days != null ? { duration_days: duration.days } : {}),
      ...(duration.nights != null ? { duration_nights: duration.nights } : {}),
      price_display: f.price_display.trim(),
      departure_summary: f.departure_summary.trim(),
      availability_label: f.availability_label.trim(),
      media_id: info.mediaId,
      // the public card falls back to this URL when there is no media asset
      fallback_image_url: info.mediaUrl || DEFAULT_COVER,
      description: f.description.trim(),
      is_published: f.is_published,
      // columns without a field: defaults on create, untouched on update
      ...(info.isNew
        ? { min_pax: 2, is_featured: true, sort_order: info.rows.length + 1 }
        : {}),
    };
  },
  fields: [
    [
      { kind: "text", name: "name", label: "Nama Paket", required: true },
      {
        kind: "select",
        name: "type",
        label: "Tipe",
        options: () => [
          { value: "open", label: "Open Trip" },
          { value: "private", label: "Private Trip" },
        ],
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
        label: "Kota Titik Kumpul",
        required: true,
        options: (f, ctx) => cityOptions(ctx, f.region_id),
      },
    ],
    [
      {
        kind: "text",
        name: "duration_label",
        label: "Label Durasi",
        required: true,
      },
      {
        kind: "text",
        name: "price_display",
        label: "Label Harga (tampil ke user)",
        placeholder: "Rp 1.850.000 / pax",
        required: true,
      },
    ],
    [
      {
        kind: "text",
        name: "departure_summary",
        label: "Ringkasan Keberangkatan",
        required: true,
      },
      {
        kind: "text",
        name: "availability_label",
        label: "Ketersediaan",
        required: true,
      },
    ],
    {
      kind: "textarea",
      name: "description",
      label: "Deskripsi Paket",
      required: true,
    },
    { kind: "checkbox", name: "is_published", label: "Publish di web" },
  ],
  media: {
    label: "Foto Cover Paket",
    folder: "packages",
    showAttribution: false,
    allowFallback: true,
    altFallback: (f) => `Foto paket ${f.name}`,
    fromRow: (p) => {
      const m = unwrapMediaRow(p.media);
      return m
        ? mediaRowToState(m)
        : { ...emptyMediaState(), url: p.fallback_image_url };
    },
  },
  list: {
    title: (p) => p.name,
    meta: (p, ctx) =>
      `${ctx.cities.find((c) => c.id === p.city_id)?.name ?? p.city_id} · ${p.type === "open" ? "Open" : "Private"} · ${p.price_display}`,
    search: (p) => `${p.name} ${p.city_id} ${p.price_display}`,
  },
  filter: {
    all: "Semua Wilayah",
    options: regionOptions,
    match: (p, region) => p.region_id === region,
  },
  checks: [
    {
      label: "foto",
      ok: (p) =>
        Boolean(unwrapMediaRow(p.media)?.url) ||
        (Boolean(p.fallback_image_url) &&
          p.fallback_image_url !== DEFAULT_COVER),
    },
    { label: "itinerary", ok: (p) => (p.itineraries?.length ?? 0) > 0 },
    { label: "fasilitas", ok: (p) => (p.inclusions?.length ?? 0) > 0 },
    {
      label: "jadwal (open trip)",
      ok: (p) => p.type !== "open" || (p.departures?.length ?? 0) > 0,
    },
  ],
  publicUrl: () => "#/pesan-perjalanan/paket",
  // Copies the package with its itinerary and fasilitas as an unpublished
  // draft. Departures are left out: their dates and quota are trip-specific.
  copy: async (src, rows, store) => {
    const base = slugifyId(`${src.id}-salinan`);
    let id = base;
    for (let n = 2; rows.some((p) => p.id === id); n++) id = `${base}-${n}`;
    // joined rows and timestamps are not columns to copy
    const {
      media: _media,
      itineraries = [],
      inclusions = [],
      departures: _departures,
      created_at: _created,
      updated_at: _updated,
      ...columns
    } = src as PackageRow & { created_at?: string; updated_at?: string };
    await store.insert("packages", {
      ...columns,
      id,
      name: `${src.name} (salinan)`,
      is_featured: false,
      is_published: false,
      sort_order: rows.length + 1,
    });
    if (itineraries.length)
      await store.insert(
        "package_itineraries",
        itineraries.map(({ id: _id, ...it }) => ({ ...it, package_id: id })),
      );
    if (inclusions.length)
      await store.insert(
        "package_inclusions",
        inclusions.map(({ id: _id, ...inc }) => ({ ...inc, package_id: id })),
      );
    return {
      id,
      message: `Paket disalin sebagai draft "${src.name} (salinan)". Jadwal keberangkatan tidak ikut disalin.`,
    };
  },
  extra: (pkg, api) => createElement(PackageExtras, { pkg, api }),
};
