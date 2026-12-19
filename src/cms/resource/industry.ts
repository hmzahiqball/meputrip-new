import { createElement as h } from "react";
import { slugifyId } from "../cmsApi";
import type { ResourceConfig } from "./ResourceEditor";
import { unwrapMediaRow, type MediaRow } from "./media";
import type { Store } from "./store";

const INDUSTRY_PAGE = "#/kunjungan-industri/katalog-industri";

export interface ProgramRow {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
  is_published: boolean;
}

type ProgramForm = {
  id: string;
  name: string;
  description: string;
  is_published: boolean;
};

export const programsResource: ResourceConfig<ProgramRow, ProgramForm, null> = {
  table: "industry_programs",
  select: "*",
  noun: "Jurusan",
  nameField: "name",
  emptyForm: () => ({ id: "", name: "", description: "", is_published: true }),
  toForm: (p) => ({
    id: p.id,
    name: p.name,
    description: p.description ?? "",
    is_published: p.is_published,
  }),
  slug: (f) => f.id.trim() || slugifyId(f.name),
  toPayload: (f, info) => ({
    name: f.name.trim(),
    description: f.description.trim() || null,
    is_published: f.is_published,
    ...(info.isNew ? { sort_order: info.rows.length + 1 } : {}),
  }),
  fields: [
    { kind: "text", name: "name", label: "Nama Jurusan", required: true },
    { kind: "textarea", name: "description", label: "Fokus Studi" },
    { kind: "checkbox", name: "is_published", label: "Publish" },
  ],
  list: {
    title: (p) => p.name,
    meta: (p) => p.id,
    search: (p) => `${p.name} ${p.id}`,
  },
  checks: [{ label: "fokus studi", ok: (p) => Boolean(p.description?.trim()) }],
  publicUrl: () => INDUSTRY_PAGE,
};

export interface SiteRow {
  id: string;
  name: string;
  location_address: string;
  map_query: string | null;
  official_source_url: string | null;
  note: string | null;
  media_id: string | null;
  is_published: boolean;
  media?: MediaRow | MediaRow[] | null;
}

interface SiteContext {
  programs: Array<{ id: string; name: string }>;
  links: Array<{ program_id: string; site_id: string }>;
}

type SiteForm = {
  id: string;
  name: string;
  location_address: string;
  map_query: string;
  official_source_url: string;
  note: string;
  is_published: boolean;
  programIds: string[];
};

export const sitesResource: ResourceConfig<SiteRow, SiteForm, SiteContext> = {
  table: "industry_sites",
  select: "*, media:media_assets(*)",
  orderBy: "name",
  noun: "Instansi",
  nameField: "name",
  loadContext: async (store: Store) => {
    const [programs, links] = await Promise.all([
      store.list<SiteContext["programs"][number]>(
        "industry_programs",
        "id, name",
        "sort_order",
      ),
      store.list<SiteContext["links"][number]>(
        "industry_program_sites",
        "program_id, site_id",
        "sort_order",
      ),
    ]);
    return { programs, links };
  },
  emptyForm: () => ({
    id: "",
    name: "",
    location_address: "",
    map_query: "",
    official_source_url: "",
    note: "",
    is_published: true,
    programIds: [],
  }),
  toForm: (s, ctx) => ({
    id: s.id,
    name: s.name,
    location_address: s.location_address,
    map_query: s.map_query ?? "",
    official_source_url: s.official_source_url ?? "",
    note: s.note ?? "",
    is_published: s.is_published,
    programIds: ctx.links
      .filter((l) => l.site_id === s.id)
      .map((l) => l.program_id),
  }),
  slug: (f) => f.id.trim() || slugifyId(f.name),
  toPayload: (f, info) => ({
    name: f.name.trim(),
    location_address: f.location_address.trim(),
    map_query: f.map_query.trim() || null,
    official_source_url: f.official_source_url.trim() || null,
    note: f.note.trim() || null,
    media_id: info.mediaId,
    is_published: f.is_published,
  }),
  afterSave: async (id, f, store) => {
    await store.removeWhere("industry_program_sites", "site_id", id);
    if (f.programIds.length)
      await store.insert(
        "industry_program_sites",
        f.programIds.map((pid, i) => ({
          program_id: pid,
          site_id: id,
          sort_order: i + 1,
        })),
      );
  },
  fields: [
    {
      kind: "text",
      name: "name",
      label: "Nama Perusahaan / Instansi",
      required: true,
    },
    {
      kind: "text",
      name: "location_address",
      label: "Alamat Lokasi",
      required: true,
    },
    [
      {
        kind: "text",
        name: "official_source_url",
        label: "Sumber Resmi (URL)",
      },
      { kind: "text", name: "map_query", label: "Query Google Maps" },
    ],
    { kind: "textarea", name: "note", label: "Catatan Tambahan" },
    {
      kind: "custom",
      render: (f, update, ctx) =>
        h(
          "div",
          { className: "cms-subbox" },
          h("strong", null, "Relevan untuk Jurusan:"),
          h(
            "div",
            { className: "cms-chip-grid" },
            ctx.programs.map((p) =>
              h(
                "label",
                { key: p.id, className: "cms-checkbox" },
                h("input", {
                  type: "checkbox",
                  checked: f.programIds.includes(p.id),
                  onChange: (e: { target: { checked: boolean } }) =>
                    update({
                      programIds: e.target.checked
                        ? [...f.programIds, p.id]
                        : f.programIds.filter((x) => x !== p.id),
                    }),
                }),
                p.name,
              ),
            ),
          ),
        ),
    },
    { kind: "checkbox", name: "is_published", label: "Publish" },
  ],
  media: {
    label: "Foto Instansi",
    folder: "industry",
    altFallback: (f) => `Foto ${f.name}`,
  },
  list: {
    title: (s) => s.name,
    meta: (s) => s.location_address,
    search: (s) => `${s.name} ${s.location_address}`,
  },
  checks: [
    { label: "foto", ok: (s) => Boolean(unwrapMediaRow(s.media)?.url) },
    { label: "lokasi Maps", ok: (s) => Boolean(s.map_query?.trim()) },
    {
      label: "jurusan",
      ok: (s, ctx) => ctx.links.some((l) => l.site_id === s.id),
    },
  ],
  publicUrl: () => INDUSTRY_PAGE,
};
