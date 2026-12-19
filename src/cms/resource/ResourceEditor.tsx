import {
  useEffect,
  useMemo,
  useState,
  type DragEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  ExternalLink,
  FileUp,
  GripVertical,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import CsvImport from "./CsvImport";
import MediaField, {
  emptyMediaState,
  type MediaFormState,
} from "../MediaField";
import { supabaseStore, type Payload, type Store } from "./store";
import { mediaRowToState, unwrapMediaRow, type MediaRow } from "./media";

export type FormValues = Record<string, string | boolean | string[]>;
export interface Option {
  value: string;
  label: string;
}
export interface BaseRow {
  id: string;
  sort_order?: number;
  is_published?: boolean;
  media?: MediaRow | MediaRow[] | null;
}

type Named<F> = { name: keyof F & string; label: string };
export type Field<F extends FormValues, C, R> =
  | (Named<F> & {
      kind: "text" | "textarea" | "number";
      required?: boolean;
      placeholder?: string;
      /** e.g. the id slug: editable only while creating */
      lockedWhenEditing?: boolean;
    })
  | (Named<F> & {
      kind: "select";
      required?: boolean;
      options: (form: F, ctx: C) => Option[];
      /** extra fields to change with it (e.g. region → first city) */
      onChange?: (value: string, form: F, ctx: C) => Partial<F>;
    })
  | (Named<F> & {
      kind: "suggest";
      required?: boolean;
      placeholder?: string;
      suggestions: (rows: R[]) => string[];
    })
  | (Named<F> & { kind: "checkbox" })
  | {
      kind: "custom";
      render: (
        form: F,
        update: (patch: Partial<F>) => void,
        ctx: C,
      ) => ReactNode;
    };

export interface SaveInfo<R> {
  id: string;
  isNew: boolean;
  rows: R[];
  mediaId: string | null;
  mediaUrl: string;
  /** set when the photo is a plain URL without credit (no media asset) */
  fallbackUrl: string | null;
  fallbackAlt: string;
}

export interface ResourceConfig<R extends BaseRow, F extends FormValues, C> {
  table: string;
  select: string;
  orderBy?: string;
  /** "Destinasi", used in headings and messages */
  noun: string;
  nameField: keyof F & string;
  loadContext?: (store: Store) => Promise<C>;
  emptyForm: (ctx: C, rows: R[], filterValue: string) => F;
  toForm: (row: R, ctx: C) => F;
  slug: (form: F) => string;
  toPayload: (form: F, info: SaveInfo<R>) => Payload;
  fields: Array<Field<F, C, R> | Field<F, C, R>[]>;
  media?: {
    label: string;
    folder: "destinations" | "packages" | "industry";
    altFallback: (form: F) => string;
    showAttribution?: boolean;
    /** allow a bare URL without a media asset row (fallback_image_url) */
    allowFallback?: boolean;
    fromRow?: (row: R) => MediaFormState;
  };
  list: {
    title: (row: R) => string;
    meta: (row: R, ctx: C) => string;
    search: (row: R) => string;
  };
  filter?: {
    all: string;
    options: (ctx: C) => Option[];
    match: (row: R, value: string) => boolean;
  };
  /** completeness checklist shown per item */
  checks?: Array<{ label: string; ok: (row: R, ctx: C) => boolean }>;
  /** false for fixed sets such as the map regions: edit only */
  canCreate?: boolean;
  canDelete?: boolean;
  publicUrl?: (row: R, ctx: C) => string | null;
  /**
   * Server-side copy of the open row (e.g. with its child rows); returns the
   * new id to open. Takes precedence over `duplicate`.
   */
  copy?: (
    row: R,
    rows: R[],
    store: Store,
  ) => Promise<{ id: string; message: string }>;
  /** turn the current form into a new unsaved copy */
  duplicate?: (form: F, rows: R[]) => F;
  /** runs after the row itself is saved (e.g. link tables) */
  afterSave?: (id: string, form: F, store: Store) => Promise<void>;
  /** extra panel under the form for the selected saved row */
  extra?: (row: R, api: ExtraApi) => ReactNode;
}

export interface ExtraApi {
  store: Store;
  reload: () => Promise<void>;
  onSaved: (message: string) => void;
  setError: (message: string) => void;
}

/**
 * Generic list + form for one table: search/filter, completeness, bulk
 * publish, reordering, save/duplicate/delete, "lihat di situs". It keeps
 * the conventions the CMS shell relies on: a real <form> (Ctrl+S, unsaved
 * guard), `button.cms-list-item` entries and `data-discards-form` on "Baru".
 */
export default function ResourceEditor<
  R extends BaseRow,
  F extends FormValues,
  C,
>({
  config,
  onSaved,
  store = supabaseStore,
  reloadSignal = 0,
}: {
  config: ResourceConfig<R, F, C>;
  onSaved: (message: string) => void;
  store?: Store;
  /** bump to refetch rows/options (e.g. after a related tab saved) */
  reloadSignal?: number;
}) {
  const [rows, setRows] = useState<R[]>([]);
  const [ctx, setCtx] = useState<C | null>(null);
  // separate flag: a config without loadContext has a null context
  const [loaded, setLoaded] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<F | null>(null);
  const [media, setMedia] = useState<MediaFormState>(emptyMediaState());
  const [filterValue, setFilterValue] = useState("all");
  const [search, setSearch] = useState("");
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dragId, setDragId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const orderBy = config.orderBy ?? "sort_order";
  const reorderable = orderBy === "sort_order";

  async function reload() {
    const [nextCtx, list] = await Promise.all([
      config.loadContext ? config.loadContext(store) : Promise.resolve(null),
      store.list<R>(config.table, config.select, orderBy),
    ]);
    setCtx(nextCtx as C);
    setRows(list);
    setLoaded(true);
    return { ctx: nextCtx as C, list };
  }

  function openRow(row: R, c: C) {
    setError("");
    setEditingId(row.id);
    setForm(config.toForm(row, c));
    setMedia(
      config.media?.fromRow
        ? config.media.fromRow(row)
        : mediaRowToState(unwrapMediaRow(row.media)),
    );
  }

  useEffect(() => {
    reload()
      .then(({ ctx: c, list }) => {
        if (config.canCreate === false) {
          if (list[0]) openRow(list[0], c);
        } else setForm(config.emptyForm(c, list, "all"));
      })
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "Gagal memuat data."),
      );
    // config and store are static per tab
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (reloadSignal)
      reload().catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "Gagal memuat data."),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadSignal]);

  const failing = (row: R) =>
    loaded
      ? (config.checks ?? []).filter((check) => !check.ok(row, ctx as C))
      : [];

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (row) =>
        (filterValue === "all" ||
          !config.filter ||
          config.filter.match(row, filterValue)) &&
        (!q || config.list.search(row).toLowerCase().includes(q)) &&
        (!onlyIncomplete || failing(row).length > 0),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, ctx, loaded, filterValue, search, onlyIncomplete]);

  if (!loaded && !error)
    return <p className="cms-card">Memuat {config.noun}…</p>;
  if (!loaded) return <div className="cms-alert error">{error}</div>;
  if (!form)
    return <p className="cms-card">Belum ada {config.noun.toLowerCase()}.</p>;
  const c = ctx as C;
  const f = form;
  const editingRow = rows.find((row) => row.id === editingId) ?? null;
  const update = (patch: Partial<F>) => setForm({ ...f, ...patch });

  function startNew() {
    setError("");
    setEditingId(null);
    setForm(config.emptyForm(c, rows, filterValue));
    setMedia(emptyMediaState());
  }

  const startEdit = (row: R) => openRow(row, c);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const isNew = editingId === null;
      let mediaId: string | null = null;
      let fallbackUrl: string | null = null;
      let fallbackAlt = "";
      const mediaUrl = media.url.trim();
      if (config.media && mediaUrl) {
        const altText = media.altText.trim() || config.media.altFallback(f);
        const hasCredit =
          media.mediaId || media.author || media.storagePath || media.sourceUrl;
        if (!config.media.allowFallback || hasCredit) {
          mediaId = await store.saveMedia(
            {
              url: mediaUrl,
              altText,
              caption: media.caption,
              title: media.title,
              author: media.author,
              sourceUrl: media.sourceUrl,
              license: media.license,
              licenseUrl: media.licenseUrl,
              storageBucket: media.storageBucket,
              storagePath: media.storagePath,
            },
            media.mediaId,
          );
        } else {
          fallbackUrl = mediaUrl;
          fallbackAlt = altText;
        }
      }
      const id = (isNew ? config.slug(f) : editingId).trim();
      if (!id) throw Error("ID kosong: isi nama terlebih dahulu.");
      if (isNew && rows.some((row) => row.id === id))
        throw Error(
          `ID "${id}" sudah dipakai. Ubah nama atau isi ID slug yang lain.`,
        );
      const payload = config.toPayload(f, {
        id,
        isNew,
        rows,
        mediaId,
        mediaUrl,
        fallbackUrl,
        fallbackAlt,
      });
      if (isNew) await store.insert(config.table, { id, ...payload });
      else await store.update(config.table, id, payload);
      await config.afterSave?.(id, f, store);
      await reload();
      // Stay on the saved row so it can be refined without searching again.
      setEditingId(id);
      setMedia((m) => ({ ...m, mediaId }));
      onSaved(`${config.noun} ${String(f[config.nameField])} disimpan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (
      !editingId ||
      !confirm(`Hapus ${config.noun.toLowerCase()} ${editingId}?`)
    )
      return;
    setBusy(true);
    try {
      await store.remove(config.table, editingId);
      const { list } = await reload();
      setEditingId(null);
      setForm(config.emptyForm(c, list, filterValue));
      setMedia(emptyMediaState());
      onSaved(`${config.noun} ${editingId} dihapus.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus.");
    } finally {
      setBusy(false);
    }
  }

  async function duplicate() {
    if (config.copy && editingRow) {
      setBusy(true);
      setError("");
      try {
        const copied = await config.copy(editingRow, rows, store);
        const { list } = await reload();
        const row = list.find((r) => r.id === copied.id);
        if (row) openRow(row, c);
        onSaved(copied.message);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Gagal menduplikat.");
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!config.duplicate) return;
    setEditingId(null);
    setForm(config.duplicate(f, rows));
    // the copy keeps the same media asset, so its credit travels with it
  }

  async function setPublished(value: boolean) {
    const ids = [...selected];
    setBusy(true);
    try {
      await store.updateMany(config.table, ids, { is_published: value });
      await reload();
      setSelected(new Set());
      onSaved(
        `${ids.length} ${config.noun.toLowerCase()} ${value ? "dipublikasikan" : "dijadikan draft"}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memperbarui.");
    } finally {
      setBusy(false);
    }
  }

  // Reorders within what is visible: the visible rows swap their existing
  // sort_order values, so hidden rows keep their positions.
  async function reorder(fromId: string, toIndex: number) {
    const ids = visible.map((row) => row.id);
    const from = ids.indexOf(fromId);
    if (from < 0 || toIndex < 0 || toIndex >= ids.length || from === toIndex)
      return;
    ids.splice(toIndex, 0, ...ids.splice(from, 1));
    let values = visible
      .map((row) => row.sort_order ?? 0)
      .sort((a, b) => a - b);
    if (new Set(values).size !== values.length)
      values = values.map((_, i) => (values[0] ?? 0) + i);
    const changes = ids
      .map((id, i) => ({ id, sort_order: values[i] }))
      .filter(
        (ch) =>
          rows.find((row) => row.id === ch.id)?.sort_order !== ch.sort_order,
      );
    if (!changes.length) return;
    const next = new Map(changes.map((ch) => [ch.id, ch.sort_order]));
    setRows((current) =>
      current
        .map((row) =>
          next.has(row.id) ? { ...row, sort_order: next.get(row.id) } : row,
        )
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
    );
    try {
      await Promise.all(
        changes.map((ch) =>
          store.update(config.table, ch.id, { sort_order: ch.sort_order }),
        ),
      );
      onSaved("Urutan disimpan.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan urutan.");
      await reload();
    }
  }

  function renderField(field: Field<F, C, R>, key: number) {
    if (field.kind === "custom")
      return <div key={key}>{field.render(f, update, c)}</div>;
    if (field.kind === "checkbox")
      return (
        <label key={key} className="cms-checkbox">
          <input
            type="checkbox"
            checked={Boolean(f[field.name])}
            onChange={(e) =>
              update({ [field.name]: e.target.checked } as Partial<F>)
            }
          />
          {field.label}
        </label>
      );
    const value = String(f[field.name] ?? "");
    const set = (v: string) => update({ [field.name]: v } as Partial<F>);
    let control: ReactNode;
    if (field.kind === "select") {
      control = (
        <select
          value={value}
          required={field.required}
          onChange={(e) =>
            update({
              [field.name]: e.target.value,
              ...field.onChange?.(e.target.value, f, c),
            } as Partial<F>)
          }
        >
          {field.options(f, c).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    } else if (field.kind === "suggest") {
      const listId = `cms-${config.table}-${field.name}`;
      control = (
        <>
          <input
            value={value}
            list={listId}
            required={field.required}
            placeholder={field.placeholder}
            onChange={(e) => set(e.target.value)}
          />
          <datalist id={listId}>
            {field.suggestions(rows).map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </>
      );
    } else if (field.kind === "textarea") {
      control = (
        <textarea
          value={value}
          required={field.required}
          placeholder={field.placeholder}
          onChange={(e) => set(e.target.value)}
        />
      );
    } else {
      control = (
        <input
          type={field.kind === "number" ? "number" : "text"}
          step={field.kind === "number" ? "any" : undefined}
          value={value}
          required={field.required}
          placeholder={field.placeholder}
          disabled={field.lockedWhenEditing && editingId !== null}
          onChange={(e) => set(e.target.value)}
        />
      );
    }
    return (
      <label key={key} className="cms-field">
        {field.label}
        {control}
      </label>
    );
  }

  const publicUrl =
    editingRow && editingRow.is_published !== false
      ? config.publicUrl?.(editingRow, c)
      : null;
  const name = String(f[config.nameField] ?? "");

  return (
    <div className="cms-form">
      {error && <div className="cms-alert error">{error}</div>}
      {importing && (
        <CsvImport
          config={config}
          ctx={c}
          rows={rows}
          store={store}
          onClose={() => setImporting(false)}
          onDone={async (message) => {
            await reload();
            onSaved(message);
          }}
        />
      )}
      <div className="cms-layout">
        <div className="cms-card">
          <div className="cms-actions" style={{ marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>
              {config.noun} ({visible.length})
            </h3>
            {config.canCreate !== false && (
              <span className="cms-actions">
                <button
                  type="button"
                  className="cms-btn ghost"
                  onClick={() => setImporting((v) => !v)}
                  title="Tambah banyak data dari CSV / Excel"
                >
                  <FileUp size={15} /> Impor
                </button>
                <button
                  type="button"
                  className="cms-btn ghost"
                  data-discards-form
                  onClick={startNew}
                >
                  <Plus size={15} /> Baru
                </button>
              </span>
            )}
          </div>
          <div className="cms-toolbar">
            {config.filter && (
              <select
                value={filterValue}
                onChange={(e) => setFilterValue(e.target.value)}
              >
                <option value="all">{config.filter.all}</option>
                {config.filter.options(c).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            )}
            <input
              placeholder={`Cari ${config.noun.toLowerCase()}...`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {config.checks && (
            <label className="cms-checkbox cms-list-option">
              <input
                type="checkbox"
                checked={onlyIncomplete}
                onChange={(e) => setOnlyIncomplete(e.target.checked)}
              />
              Hanya yang belum lengkap
            </label>
          )}
          {selected.size > 0 && (
            <div className="cms-bulkbar" role="toolbar">
              <span>{selected.size} dipilih</span>
              <button
                type="button"
                className="cms-btn olive"
                disabled={busy}
                onClick={() => setPublished(true)}
              >
                Publish
              </button>
              <button
                type="button"
                className="cms-btn ghost"
                disabled={busy}
                onClick={() => setPublished(false)}
              >
                Jadikan draft
              </button>
              <button
                type="button"
                className="cms-btn ghost"
                onClick={() => setSelected(new Set())}
              >
                Batal
              </button>
            </div>
          )}
          <div className="cms-list">
            {visible.map((row, index) => {
              const missing = failing(row);
              const active = row.id === editingId;
              return (
                <div
                  key={row.id}
                  className={`cms-list-row ${dragId === row.id ? "dragging" : ""}`}
                  draggable={reorderable}
                  onDragStart={(e: DragEvent) => {
                    setDragId(row.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) =>
                    reorderable && dragId && e.preventDefault()
                  }
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragId) void reorder(dragId, index);
                    setDragId(null);
                  }}
                  onDragEnd={() => setDragId(null)}
                >
                  <input
                    type="checkbox"
                    aria-label={`Pilih ${config.list.title(row)}`}
                    checked={selected.has(row.id)}
                    onChange={(e) => {
                      const next = new Set(selected);
                      if (e.target.checked) next.add(row.id);
                      else next.delete(row.id);
                      setSelected(next);
                    }}
                  />
                  {reorderable && (
                    <GripVertical size={14} className="cms-grip" aria-hidden />
                  )}
                  <button
                    type="button"
                    className={`cms-list-item ${active ? "active" : ""}`}
                    onClick={() => startEdit(row)}
                  >
                    <div>
                      <h4>{config.list.title(row)}</h4>
                      <p>{config.list.meta(row, c)}</p>
                    </div>
                    <span className="cms-list-badges">
                      {config.checks && (
                        <span
                          className={`cms-badge ${missing.length ? "draft" : ""}`}
                          title={
                            missing.length
                              ? `Belum ada: ${missing.map((m) => m.label).join(", ")}`
                              : "Lengkap"
                          }
                        >
                          {missing.length
                            ? `${config.checks.length - missing.length}/${config.checks.length}`
                            : "✓"}
                        </span>
                      )}
                      {row.is_published !== undefined && (
                        <span
                          className={`cms-badge ${row.is_published ? "" : "draft"}`}
                        >
                          {row.is_published ? "Publish" : "Draft"}
                        </span>
                      )}
                    </span>
                  </button>
                  {active && reorderable && (
                    <span className="cms-move">
                      <button
                        type="button"
                        aria-label="Naikkan urutan"
                        disabled={index === 0}
                        onClick={() => reorder(row.id, index - 1)}
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label="Turunkan urutan"
                        disabled={index === visible.length - 1}
                        onClick={() => reorder(row.id, index + 1)}
                      >
                        <ArrowDown size={13} />
                      </button>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="cms-card">
          <h3>
            {editingId
              ? `Edit ${config.noun}: ${name}`
              : `Tambah ${config.noun}`}
          </h3>
          {editingRow && config.checks && failing(editingRow).length > 0 && (
            <p className="cms-alert warn">
              Belum lengkap:{" "}
              {failing(editingRow)
                .map((m) => m.label)
                .join(", ")}
            </p>
          )}
          <form className="cms-form" onSubmit={save}>
            {config.fields.map((entry, i) =>
              Array.isArray(entry) ? (
                <div key={i} className="cms-form-row">
                  {entry.map(renderField)}
                </div>
              ) : (
                renderField(entry, i)
              ),
            )}
            {config.media && (
              <MediaField
                label={config.media.label}
                folder={config.media.folder}
                value={media}
                onChange={setMedia}
                showAttribution={config.media.showAttribution}
              />
            )}
            <div className="cms-actions">
              <button className="cms-btn primary" disabled={busy}>
                <Save size={15} /> Simpan {config.noun}
              </button>
              {editingId && (config.duplicate || config.copy) && (
                <button
                  type="button"
                  className="cms-btn ghost"
                  disabled={busy}
                  onClick={duplicate}
                  title="Salin jadi draft baru, lalu ubah seperlunya"
                >
                  <Copy size={15} /> Duplikat
                </button>
              )}
              {publicUrl && (
                <a
                  className="cms-btn ghost"
                  href={publicUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink size={15} /> Lihat di situs
                </a>
              )}
              {editingId && config.canDelete !== false && (
                <button
                  type="button"
                  className="cms-btn danger"
                  data-owner-only
                  disabled={busy}
                  onClick={remove}
                >
                  <Trash2 size={15} /> Hapus
                </button>
              )}
            </div>
          </form>
          {editingRow && config.extra && (
            // keyed so per-row sub-editor inputs reset when switching rows
            <div key={editingRow.id}>
              {config.extra(editingRow, {
                store,
                reload: async () => {
                  await reload();
                },
                onSaved,
                setError,
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
