import { useMemo, useState } from "react";
import { Download, Upload, X } from "lucide-react";
import { downloadText, parseCsv, toCsv } from "../csv";
import { planImport, templateHeaders } from "./importPlan";
import type {
  BaseRow,
  FormValues,
  ResourceConfig,
  SaveInfo,
} from "./ResourceEditor";
import type { Store } from "./store";

/** Paste or upload rows, preview them, then insert only the new ones. */
export default function CsvImport<R extends BaseRow, F extends FormValues, C>({
  config,
  ctx,
  rows,
  store,
  onDone,
  onClose,
}: {
  config: ResourceConfig<R, F, C>;
  ctx: C;
  rows: R[];
  store: Store;
  onDone: (message: string) => Promise<void>;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [progress, setProgress] = useState("");
  const [failures, setFailures] = useState<string[]>([]);
  const plan = useMemo(
    () => (text.trim() ? planImport(config, ctx, rows, parseCsv(text)) : null),
    [text, config, ctx, rows],
  );
  const ready = plan?.rows.filter((r) => r.status === "new") ?? [];
  const noun = config.noun.toLowerCase();

  function downloadTemplate() {
    const headers = templateHeaders(config);
    downloadText(
      `template-${config.table}.csv`,
      toCsv(
        [{}],
        headers.map((header) => ({ header, value: () => "" })),
      ),
    );
  }

  async function run() {
    const failed: string[] = [];
    const inserted: R[] = [];
    for (const [i, row] of ready.entries()) {
      setProgress(`Mengimpor ${i + 1}/${ready.length}…`);
      try {
        const info: SaveInfo<R> = {
          id: row.id,
          isNew: true,
          rows: [...rows, ...inserted],
          mediaId: null,
          mediaUrl: row.photo,
          fallbackUrl: null,
          fallbackAlt: "",
        };
        if (row.photo && config.media) {
          const altText = config.media.altFallback(row.form);
          if (config.media.allowFallback) {
            info.fallbackUrl = row.photo;
            info.fallbackAlt = altText;
          } else
            info.mediaId = await store.saveMedia(
              { url: row.photo, altText },
              null,
            );
        }
        const payload = { id: row.id, ...config.toPayload(row.form, info) };
        await store.insert(config.table, payload);
        await config.afterSave?.(row.id, row.form, store);
        // later rows see this one (sort_order, category spellings)
        inserted.push(payload as unknown as R);
      } catch (err) {
        failed.push(
          `Baris ${row.line}: ${err instanceof Error ? err.message : "gagal"}`,
        );
      }
    }
    setProgress("");
    setFailures(failed);
    if (inserted.length)
      await onDone(`${inserted.length} ${noun} diimpor sebagai data baru.`);
    // keep the panel when something was left out, so the reasons stay visible
    if (!failed.length && plan?.rows.every((r) => r.status === "new")) {
      setText("");
      onClose();
    }
  }

  async function readFile(file: File | undefined) {
    if (file) setText(await file.text());
  }

  return (
    <div className="cms-card cms-import">
      <div className="cms-actions" style={{ marginBottom: 8 }}>
        <h3 style={{ margin: 0 }}>Impor {config.noun} dari CSV</h3>
        <button
          type="button"
          className="cms-btn ghost"
          onClick={onClose}
          aria-label="Tutup impor"
        >
          <X size={15} />
        </button>
      </div>
      <p className="muted">
        Baris pertama berisi judul kolom sesuai label form (mis. "Nama",
        "Wilayah", "Kota"). Bisa unggah file CSV atau tempel langsung dari Excel
        / Google Sheets. Data yang ID-nya sudah ada dilewati, tidak ditimpa.
      </p>
      <div className="cms-actions">
        <label className="cms-btn ghost">
          <Upload size={15} /> Pilih file CSV
          <input
            type="file"
            accept=".csv,.tsv,.txt,text/csv"
            hidden
            onChange={(e) => void readFile(e.target.files?.[0])}
          />
        </label>
        <button
          type="button"
          className="cms-btn ghost"
          onClick={downloadTemplate}
        >
          <Download size={15} /> Template
        </button>
      </div>
      <textarea
        rows={5}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={templateHeaders(config).join("\t")}
        aria-label="Isi CSV"
      />
      {plan && (
        <>
          <p className="cms-import-columns">
            {plan.columns.map((c, i) => (
              <span key={i} className={c.target ? "" : "ignored"}>
                {c.header || "(kosong)"} → {c.target ?? "diabaikan"}
              </span>
            ))}
          </p>
          <div className="cms-import-rows">
            {plan.rows.map((r) => (
              <div key={r.line} className={`cms-import-row ${r.status}`}>
                <span>Baris {r.line}</span>
                <span>{String(r.form[config.nameField] ?? "") || "—"}</span>
                <span>
                  {r.status === "new" ? `baru · ${r.message}` : r.message}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
      {failures.map((f) => (
        <div key={f} className="cms-alert error">
          {f}
        </div>
      ))}
      <div className="cms-actions">
        <button
          type="button"
          className="cms-btn primary"
          disabled={!ready.length || Boolean(progress)}
          onClick={run}
        >
          {progress ||
            `Impor ${ready.length || ""} ${noun} baru`.replace("  ", " ")}
        </button>
      </div>
    </div>
  );
}
