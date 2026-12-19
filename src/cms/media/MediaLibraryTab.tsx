import { useEffect, useMemo, useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { formatBytes } from "../cmsApi";
import {
  buildLibrary,
  isUnused,
  missingAlt,
  type LibraryAsset,
  type StoredFile,
} from "./library";
import { supabaseMediaSource, type MediaSource } from "./source";

type Filter = "all" | "unused" | "noalt";

/** Every media asset with where it is used, plus storage cleanup. */
export default function MediaLibraryTab({
  onSaved,
  source = supabaseMediaSource,
}: {
  onSaved: (msg: string) => void;
  source?: MediaSource;
}) {
  const [assets, setAssets] = useState<LibraryAsset[] | null>(null);
  const [orphans, setOrphans] = useState<StoredFile[]>([]);
  const [recentOrphans, setRecentOrphans] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  const [altDrafts, setAltDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [a, r, f] = await Promise.all([
        source.assets(),
        source.references(),
        source.files(),
      ]);
      const lib = buildLibrary(a, r, f);
      setAssets(lib.assets);
      setOrphans(lib.orphans);
      setRecentOrphans(lib.recentOrphans);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat media.");
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unused = useMemo(() => (assets ?? []).filter(isUnused), [assets]);
  const visible = useMemo(
    () =>
      (assets ?? []).filter((a) =>
        filter === "unused"
          ? isUnused(a)
          : filter === "noalt"
            ? missingAlt(a)
            : true,
      ),
    [assets, filter],
  );

  async function act(action: () => Promise<void>, message: string) {
    setBusy(true);
    setError("");
    try {
      await action();
      await load();
      onSaved(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal.");
    } finally {
      setBusy(false);
    }
  }

  function deleteAssets(list: LibraryAsset[]) {
    const uploaded = list.filter((a) => a.storage_path).length;
    if (
      !confirm(
        `Hapus ${list.length} media yang tidak dipakai?` +
          (uploaded ? ` ${uploaded} file di storage ikut dihapus.` : "") +
          " Tindakan ini tidak bisa dibatalkan.",
      )
    )
      return;
    void act(() => source.deleteAssets(list), `${list.length} media dihapus.`);
  }

  function deleteOrphans() {
    const total = orphans.reduce((sum, f) => sum + f.size, 0);
    if (
      !confirm(
        `Hapus ${orphans.length} file yatim (${formatBytes(total)}) dari storage? Tidak ada data yang memakainya. Tindakan ini tidak bisa dibatalkan.`,
      )
    )
      return;
    void act(
      () => source.deleteFiles(orphans.map((f) => f.path)),
      `${orphans.length} file yatim dihapus (${formatBytes(total)}).`,
    );
  }

  function saveAlt(asset: LibraryAsset) {
    const text = (altDrafts[asset.id] ?? "").trim();
    if (!text) return;
    void act(async () => {
      await source.updateAlt(asset.id, text);
      setAltDrafts(({ [asset.id]: _, ...rest }) => rest);
    }, "Alt text disimpan.");
  }

  if (!assets)
    return error ? (
      <div className="cms-alert error">{error}</div>
    ) : (
      <p className="cms-card">Memuat media…</p>
    );

  const filters: Array<{ id: Filter; label: string; count: number }> = [
    { id: "all", label: "Semua", count: assets.length },
    { id: "unused", label: "Tidak dipakai", count: unused.length },
    {
      id: "noalt",
      label: "Tanpa alt text",
      count: assets.filter(missingAlt).length,
    },
  ];

  return (
    <div className="cms-form">
      {error && <div className="cms-alert error">{error}</div>}

      <div className="cms-card">
        <div className="cms-actions" style={{ marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Pustaka Media</h3>
          {unused.length > 0 && (
            <button
              type="button"
              className="cms-btn danger"
              data-owner-only
              disabled={busy}
              onClick={() => deleteAssets(unused)}
            >
              <Trash2 size={15} /> Hapus {unused.length} yang tidak dipakai
            </button>
          )}
        </div>
        <div className="cms-pipeline">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`cms-pill ${filter === f.id ? "active" : ""}`}
              onClick={() => setFilter(f.id)}
            >
              {f.label} <span>{f.count}</span>
            </button>
          ))}
        </div>
        <div className="cms-media-grid">
          {visible.map((asset) => (
            <figure key={asset.id} className="cms-media-item">
              <img
                src={asset.url}
                alt={asset.alt_text}
                loading="lazy"
                decoding="async"
              />
              <figcaption>
                {asset.usedBy.length ? (
                  <small
                    title={asset.usedBy
                      .map((u) => `${u.kind}: ${u.label}`)
                      .join("\n")}
                  >
                    Dipakai:{" "}
                    {asset.usedBy.map((u) => `${u.kind} ${u.label}`).join(", ")}
                  </small>
                ) : (
                  <small className="cms-overdue">Tidak dipakai</small>
                )}
                {missingAlt(asset) ? (
                  <span className="cms-media-alt">
                    <input
                      placeholder="Tulis alt text…"
                      value={altDrafts[asset.id] ?? ""}
                      onChange={(e) =>
                        setAltDrafts({
                          ...altDrafts,
                          [asset.id]: e.target.value,
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveAlt(asset);
                      }}
                    />
                    <button
                      type="button"
                      className="cms-btn olive"
                      disabled={busy || !(altDrafts[asset.id] ?? "").trim()}
                      onClick={() => saveAlt(asset)}
                    >
                      Simpan
                    </button>
                  </span>
                ) : (
                  <small className="muted">{asset.alt_text}</small>
                )}
                {asset.author && (
                  <small className="muted">
                    © {asset.author}
                    {asset.license ? ` · ${asset.license}` : ""}
                  </small>
                )}
                <span className="cms-actions">
                  <button
                    type="button"
                    className="cms-btn ghost"
                    aria-label="Salin URL"
                    title="Salin URL"
                    onClick={() =>
                      navigator.clipboard
                        .writeText(asset.url)
                        .then(() => onSaved("URL disalin."))
                    }
                  >
                    <Copy size={14} />
                  </button>
                  {isUnused(asset) && (
                    <button
                      type="button"
                      className="cms-btn danger"
                      data-owner-only
                      aria-label="Hapus media"
                      disabled={busy}
                      onClick={() => deleteAssets([asset])}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>

      <div className="cms-card">
        <div className="cms-actions" style={{ marginBottom: 8 }}>
          <h3 style={{ margin: 0 }}>
            File yatim di Storage ({orphans.length})
          </h3>
          {orphans.length > 0 && (
            <button
              type="button"
              className="cms-btn danger"
              data-owner-only
              disabled={busy}
              onClick={deleteOrphans}
            >
              <Trash2 size={15} /> Hapus semua (
              {formatBytes(orphans.reduce((sum, f) => sum + f.size, 0))})
            </button>
          )}
        </div>
        <p className="muted">
          File yang diunggah tapi tidak dipakai data mana pun, mis. foto yang
          diganti atau form yang batal disimpan.
          {recentOrphans > 0 &&
            ` ${recentOrphans} file yang diunggah < 24 jam lalu tidak ditampilkan (mungkin form-nya belum disimpan).`}
        </p>
        <div className="cms-import-rows">
          {orphans.map((f) => (
            <div key={f.path} className="cms-import-row exists">
              <span>{formatBytes(f.size)}</span>
              <span>{f.path}</span>
              <span>{new Date(f.created_at).toLocaleDateString("id-ID")}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
