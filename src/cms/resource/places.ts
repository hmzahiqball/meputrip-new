import { slugifyId } from "../cmsApi";
import type { ResourceConfig } from "./ResourceEditor";
import {
  loadCatalogContext,
  regionOptions,
  type CatalogContext,
} from "./destinations";

export interface RegionRow {
  id: string;
  name: string;
  tagline: string;
  description: string;
  sort_order: number;
  is_published: boolean;
}

type RegionForm = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  is_published: boolean;
};

// Region ids are the map's island ids, so regions are edit-only.
export const regionsResource: ResourceConfig<RegionRow, RegionForm, null> = {
  table: "regions",
  select: "*",
  noun: "Wilayah",
  nameField: "name",
  canCreate: false,
  canDelete: false,
  emptyForm: () => ({
    id: "",
    name: "",
    tagline: "",
    description: "",
    is_published: true,
  }),
  toForm: (r) => ({
    id: r.id,
    name: r.name,
    tagline: r.tagline,
    description: r.description,
    is_published: r.is_published,
  }),
  slug: (f) => f.id,
  toPayload: (f) => ({
    name: f.name.trim(),
    tagline: f.tagline.trim(),
    description: f.description.trim(),
    is_published: f.is_published,
  }),
  fields: [
    { kind: "text", name: "name", label: "Nama Wilayah", required: true },
    { kind: "text", name: "tagline", label: "Tagline", required: true },
    {
      kind: "textarea",
      name: "description",
      label: "Deskripsi",
      required: true,
    },
    { kind: "checkbox", name: "is_published", label: "Tampilkan di web" },
  ],
  list: {
    title: (r) => r.name,
    meta: (r) => `${r.tagline} (ID peta: ${r.id})`,
    search: (r) => `${r.name} ${r.id}`,
  },
  publicUrl: (r) => `#/pesan-perjalanan/${r.id}`,
};

export interface CityRow {
  id: string;
  region_id: string;
  name: string;
  kind: "kota" | "kabupaten" | "kawasan" | null;
  latitude: number | null;
  longitude: number | null;
  description: string | null;
  sort_order: number;
  is_published: boolean;
}

type CityForm = {
  id: string;
  region_id: string;
  name: string;
  kind: string;
  latitude: string;
  longitude: string;
  description: string;
  is_published: boolean;
};

const toNumber = (value: string) => (value.trim() ? Number(value) : null);

export const citiesResource: ResourceConfig<CityRow, CityForm, CatalogContext> =
  {
    table: "cities",
    select: "*",
    noun: "Kota",
    nameField: "name",
    loadContext: loadCatalogContext,
    emptyForm: (ctx, _rows, filterValue) => ({
      id: "",
      region_id:
        filterValue !== "all" ? filterValue : (ctx.regions[0]?.id ?? "jawa"),
      name: "",
      kind: "kota",
      latitude: "",
      longitude: "",
      description: "",
      is_published: true,
    }),
    toForm: (c) => ({
      id: c.id,
      region_id: c.region_id,
      name: c.name,
      kind: c.kind ?? "",
      latitude: c.latitude != null ? String(c.latitude) : "",
      longitude: c.longitude != null ? String(c.longitude) : "",
      description: c.description ?? "",
      is_published: c.is_published,
    }),
    slug: (f) => f.id.trim() || slugifyId(f.name),
    toPayload: (f, info) => ({
      region_id: f.region_id,
      name: f.name.trim(),
      kind: f.kind || null,
      latitude: toNumber(f.latitude),
      longitude: toNumber(f.longitude),
      description: f.description.trim() || null,
      is_published: f.is_published,
      ...(info.isNew ? { sort_order: info.rows.length + 1 } : {}),
    }),
    fields: [
      [
        {
          kind: "text",
          name: "name",
          label: "Nama Kota / Kawasan",
          required: true,
        },
        {
          kind: "text",
          name: "id",
          label: "ID Slug",
          placeholder: "otomatis dari nama",
          lockedWhenEditing: true,
        },
      ],
      [
        {
          kind: "select",
          name: "region_id",
          label: "Wilayah",
          options: (_f, ctx) => regionOptions(ctx),
        },
        {
          kind: "select",
          name: "kind",
          label: "Jenis Lokasi",
          options: () => [
            { value: "", label: "(Kosong)" },
            { value: "kota", label: "Kota" },
            { value: "kabupaten", label: "Kabupaten" },
            { value: "kawasan", label: "Kawasan" },
          ],
        },
      ],
      [
        { kind: "number", name: "latitude", label: "Latitude" },
        { kind: "number", name: "longitude", label: "Longitude" },
      ],
      { kind: "textarea", name: "description", label: "Deskripsi Kawasan" },
      { kind: "checkbox", name: "is_published", label: "Publish" },
    ],
    list: {
      title: (c) => c.name,
      meta: (c, ctx) =>
        `${ctx.regions.find((r) => r.id === c.region_id)?.name ?? c.region_id} · ${c.kind || "-"} (${c.id})`,
      search: (c) => `${c.name} ${c.id}`,
    },
    filter: {
      all: "Semua Wilayah",
      options: regionOptions,
      match: (c, region) => c.region_id === region,
    },
    checks: [
      {
        label: "koordinat",
        ok: (c) => c.latitude != null && c.longitude != null,
      },
      { label: "deskripsi", ok: (c) => Boolean(c.description?.trim()) },
    ],
    publicUrl: (c) => `#/pesan-perjalanan/${c.region_id}/${c.id}`,
  };
