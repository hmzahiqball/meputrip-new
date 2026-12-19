import type {
  BaseRow,
  Field,
  FormValues,
  ResourceConfig,
} from "./ResourceEditor";

type ValueField<F extends FormValues, C, R> = Exclude<
  Field<F, C, R>,
  { kind: "custom" }
>;

const norm = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
const PHOTO_HEADERS = [
  "foto",
  "fotourl",
  "urlfoto",
  "gambar",
  "image",
  "photo",
];
const YES = /^(1|y|ya|yes|true|publish|aktif|v|x)$/i;
const NO = /^(0|t|n|tidak|no|false|draft|nonaktif)$/i;

/** Fields a CSV column can fill (custom fields such as checklists can't). */
export function importableFields<R extends BaseRow, F extends FormValues, C>(
  config: ResourceConfig<R, F, C>,
): ValueField<F, C, R>[] {
  return config.fields
    .flat()
    .filter((f): f is ValueField<F, C, R> => f.kind !== "custom");
}

export function templateHeaders<R extends BaseRow, F extends FormValues, C>(
  config: ResourceConfig<R, F, C>,
) {
  const headers = importableFields(config).map((f) => f.label);
  return config.media ? [...headers, "Foto (URL)"] : headers;
}

export interface PlannedRow<F> {
  line: number;
  form: F;
  id: string;
  photo: string;
  status: "new" | "exists" | "error";
  message: string;
}

export interface ImportPlan<F> {
  /** header text → field label it fills, or null when ignored */
  columns: Array<{ header: string; target: string | null }>;
  rows: PlannedRow<F>[];
}

/**
 * Maps a parsed CSV (first row = headers) onto new forms. Headers match a
 * field's label or name, also by prefix ("Nama" → "Nama Destinasi"); select
 * cells may hold the option value or its label ("Jawa" or "jawa"). Rows whose
 * id already exists are reported, never overwritten.
 */
export function planImport<R extends BaseRow, F extends FormValues, C>(
  config: ResourceConfig<R, F, C>,
  ctx: C,
  existing: R[],
  table: string[][],
): ImportPlan<F> {
  const [headerRow = [], ...body] = table;
  const fields = importableFields(config);
  const used = new Set<ValueField<F, C, R>>();
  let photoCol = -1;
  const mapping = headerRow.map((header, col) => {
    const key = norm(header);
    if (config.media && photoCol < 0 && PHOTO_HEADERS.includes(key)) {
      photoCol = col;
      return null;
    }
    const exact = fields.find(
      (f) =>
        !used.has(f) && key && (norm(f.label) === key || norm(f.name) === key),
    );
    const prefix = fields.filter(
      (f) => !used.has(f) && key.length >= 3 && norm(f.label).startsWith(key),
    );
    const field = exact ?? (prefix.length === 1 ? prefix[0] : undefined);
    if (field) used.add(field);
    return field ?? null;
  });

  const seen = new Set(existing.map((r) => r.id));
  const inFile = new Set<string>();
  const rows = body.map((cells, index): PlannedRow<F> => {
    const form = { ...config.emptyForm(ctx, existing, "all") } as F;
    const errors: string[] = [];
    const cellOf = (field: ValueField<F, C, R>) => {
      const col = mapping.indexOf(field);
      return col >= 0 ? (cells[col] ?? "").trim() : "";
    };
    // in config order, so a region is set before its city is looked up
    for (const field of fields) {
      const raw = cellOf(field);
      if (!raw) continue;
      const target = form as Record<string, unknown>;
      if (field.kind === "checkbox") {
        if (YES.test(raw)) target[field.name] = true;
        else if (NO.test(raw)) target[field.name] = false;
        else errors.push(`${field.label}: "${raw}" bukan ya/tidak`);
      } else if (field.kind === "select") {
        const option = field
          .options(form, ctx)
          .find(
            (o) => norm(o.value) === norm(raw) || norm(o.label) === norm(raw),
          );
        if (!option) errors.push(`${field.label} "${raw}" tidak dikenal`);
        else {
          Object.assign(target, field.onChange?.(option.value, form, ctx));
          target[field.name] = option.value;
        }
      } else target[field.name] = raw;
    }
    for (const field of fields)
      if (
        "required" in field &&
        field.required &&
        !String(form[field.name] ?? "").trim()
      )
        errors.push(`${field.label} kosong`);
    const photo = photoCol >= 0 ? (cells[photoCol] ?? "").trim() : "";
    if (photo && !/^(https:\/\/|\/images\/)/.test(photo))
      errors.push("Foto harus URL https:// atau /images/");

    const id = errors.length ? "" : config.slug(form).trim();
    let status: PlannedRow<F>["status"] = "new";
    let message = id;
    if (errors.length) {
      status = "error";
      message = errors.join("; ");
    } else if (seen.has(id)) {
      status = "exists";
      message = `${id} sudah ada, dilewati`;
    } else if (inFile.has(id)) {
      status = "error";
      message = `${id} muncul dua kali di file`;
    }
    if (status === "new") inFile.add(id);
    return { line: index + 2, form, id, photo, status, message };
  });

  return {
    columns: headerRow.map((header, col) => ({
      header,
      target: col === photoCol ? "Foto" : (mapping[col]?.label ?? null),
    })),
    rows,
  };
}
