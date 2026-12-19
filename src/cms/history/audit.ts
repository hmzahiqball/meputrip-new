export interface AuditRow {
  id: number;
  table_name: string;
  row_id: string;
  action: "insert" | "update" | "delete";
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  actor_email: string | null;
  tx: number;
  created_at: string;
}

export const TABLE_LABELS: Record<string, string> = {
  media_assets: "Media",
  regions: "Wilayah",
  cities: "Kota",
  destinations: "Destinasi",
  packages: "Paket",
  package_destinations: "Destinasi paket",
  package_itineraries: "Itinerary",
  package_inclusions: "Fasilitas",
  package_departures: "Jadwal",
  industry_programs: "Jurusan",
  industry_sites: "Instansi",
  industry_program_sites: "Relasi jurusan",
  testimonials: "Testimoni",
  testimonial_media: "Media testimoni",
  documentation_gallery: "Galeri",
  catalog_pdfs: "PDF katalog",
  legal_documents: "Dokumen legal",
  company_profile: "Profil perusahaan",
  contact_settings: "Kontak",
};

// Same order as public.audit_table_order: the first one is the "main" row.
const ORDER = Object.keys(TABLE_LABELS);

export const tableLabel = (table: string) => TABLE_LABELS[table] ?? table;

const IGNORED = new Set(["id", "created_at", "updated_at"]);

/** Columns an update changed (timestamps left out). */
export function changedKeys(row: AuditRow): string[] {
  if (row.action !== "update" || !row.old_data || !row.new_data) return [];
  const before = row.old_data;
  const after = row.new_data;
  return Object.keys(after).filter(
    (k) =>
      !IGNORED.has(k) && JSON.stringify(before[k]) !== JSON.stringify(after[k]),
  );
}

export function rowLabel(row: AuditRow): string {
  const data = row.new_data ?? row.old_data ?? {};
  const text = (key: string) =>
    typeof data[key] === "string" && (data[key] as string).trim()
      ? (data[key] as string)
      : null;
  if (typeof data.day_number === "number")
    return `Hari ${data.day_number}${text("title") ? `: ${text("title")}` : ""}`;
  return (
    text("name") ??
    text("title") ??
    text("item_text") ??
    text("departure_date") ??
    row.row_id
  );
}

/** Only rows with a single id column can be put back to an older version. */
export const canRevert = (row: AuditRow) =>
  row.action === "update" &&
  !row.row_id.includes(":") &&
  changedKeys(row).length > 0;

export interface DeletedGroup {
  tx: number;
  main: AuditRow;
  related: number;
  created_at: string;
  actor_email: string | null;
  restored: boolean;
}

/**
 * Deletes grouped by transaction (a package and the rows its delete cascaded
 * to), newest first. A group counts as restored once its main row was
 * inserted again later.
 */
export function deletedGroups(rows: AuditRow[]): DeletedGroup[] {
  const groups = new Map<number, AuditRow[]>();
  for (const row of rows)
    if (row.action === "delete")
      groups.set(row.tx, [...(groups.get(row.tx) ?? []), row]);
  return [...groups.entries()]
    .map(([tx, entries]) => {
      const rank = (r: AuditRow) => {
        const i = ORDER.indexOf(r.table_name);
        return i < 0 ? ORDER.length : i;
      };
      const main = [...entries].sort((a, b) => rank(a) - rank(b))[0];
      return {
        tx,
        main,
        related: entries.length - 1,
        created_at: main.created_at,
        actor_email: main.actor_email,
        restored: rows.some(
          (r) =>
            r.action === "insert" &&
            r.table_name === main.table_name &&
            r.row_id === main.row_id &&
            r.id > main.id,
        ),
      };
    })
    .sort((a, b) => b.main.id - a.main.id);
}
