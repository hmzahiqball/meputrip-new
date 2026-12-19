import { useEffect, useMemo, useState } from "react";
import { RotateCcw, Undo2 } from "lucide-react";
import { getSupabaseClient } from "../../services/supabase";
import { timeAgo } from "../inquiries/pipeline";
import {
  canRevert,
  changedKeys,
  deletedGroups,
  rowLabel,
  tableLabel,
  type AuditRow,
} from "./audit";

export interface HistorySource {
  recent(limit: number): Promise<AuditRow[]>;
  restore(tx: number): Promise<number>;
  revert(id: number): Promise<void>;
}

function fail(error: { message: string; code?: string } | null) {
  if (!error) return;
  // 42P01 / PGRST205: the table is missing, i.e. 006 was not run yet
  if (error.code === "42P01" || error.code === "PGRST205")
    throw Error("MISSING_AUDIT_LOG");
  throw Error(error.message);
}

export const supabaseHistory: HistorySource = {
  async recent(limit) {
    const { data, error } = await getSupabaseClient()
      .from("audit_log")
      .select("*")
      .order("id", { ascending: false })
      .limit(limit);
    fail(error);
    return (data ?? []) as AuditRow[];
  },
  async restore(tx) {
    const { data, error } = await getSupabaseClient().rpc("restore_deleted", {
      p_tx: tx,
    });
    fail(error);
    return Number(data);
  },
  async revert(id) {
    fail((await getSupabaseClient().rpc("revert_change", { p_id: id })).error);
  },
};

const LIMIT = 300;
const ACTIONS = { insert: "Dibuat", update: "Diubah", delete: "Dihapus" };

const short = (value: unknown) => {
  const text =
    value == null || value === ""
      ? "(kosong)"
      : typeof value === "string"
        ? value
        : JSON.stringify(value);
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
};

/** Recent changes with revert, and a trash of deleted rows to restore. */
export default function HistoryTab({
  onSaved,
  source = supabaseHistory,
}: {
  onSaved: (msg: string) => void;
  source?: HistorySource;
}) {
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [table, setTable] = useState("all");
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      setRows(await source.recent(LIMIT));
    } catch (err) {
      if (err instanceof Error && err.message === "MISSING_AUDIT_LOG")
        setMissing(true);
      else setError(err instanceof Error ? err.message : "Gagal memuat.");
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const trash = useMemo(
    () => deletedGroups(rows ?? []).filter((g) => !g.restored),
    [rows],
  );
  const tables = useMemo(
    () => [...new Set((rows ?? []).map((r) => r.table_name))],
    [rows],
  );
  const visible = (rows ?? []).filter(
    (r) => table === "all" || r.table_name === table,
  );

  async function act(action: () => Promise<string>) {
    setBusy(true);
    setError("");
    try {
      const message = await action();
      await load();
      onSaved(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal.");
    } finally {
      setBusy(false);
    }
  }

  if (missing)
    return (
      <div className="cms-card">
        <h3>Riwayat belum aktif</h3>
        <p>
          Jalankan <code>supabase/006_audit_log.sql</code> di Supabase SQL
          Editor. Setelah itu setiap perubahan tercatat di sini dan data yang
          terhapus bisa dipulihkan.
        </p>
      </div>
    );
  if (!rows)
    return error ? (
      <div className="cms-alert error">{error}</div>
    ) : (
      <p className="cms-card">Memuat riwayat…</p>
    );

  return (
    <div className="cms-form">
      {error && <div className="cms-alert error">{error}</div>}

      <div className="cms-card">
        <h3>Tempat Sampah ({trash.length})</h3>
        <p className="muted">
          Data yang dihapus beserta data terkait yang ikut terhapus (mis.
          itinerary sebuah paket). Disimpan 180 hari.
        </p>
        {trash.length === 0 && <p className="muted">Kosong.</p>}
        <div className="cms-list">
          {trash.map((g) => (
            <div key={g.tx} className="cms-list-item">
              <div>
                <h4>
                  {tableLabel(g.main.table_name)} “{rowLabel(g.main)}”
                  {g.related > 0 && ` + ${g.related} data terkait`}
                </h4>
                <p>
                  Dihapus {timeAgo(g.created_at)}
                  {g.actor_email ? ` oleh ${g.actor_email}` : ""}
                </p>
              </div>
              <button
                type="button"
                className="cms-btn olive"
                data-owner-only
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      `Pulihkan ${tableLabel(g.main.table_name).toLowerCase()} “${rowLabel(g.main)}”${g.related ? ` beserta ${g.related} data terkait` : ""}?`,
                    )
                  )
                    void act(async () => {
                      const n = await source.restore(g.tx);
                      return `${n} data dipulihkan.`;
                    });
                }}
              >
                <RotateCcw size={14} /> Pulihkan
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="cms-card">
        <div className="cms-actions" style={{ marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Riwayat Perubahan</h3>
          <select value={table} onChange={(e) => setTable(e.target.value)}>
            <option value="all">Semua data</option>
            {tables.map((t) => (
              <option key={t} value={t}>
                {tableLabel(t)}
              </option>
            ))}
          </select>
        </div>
        {visible.length === 0 && (
          <p className="muted">Belum ada perubahan tercatat.</p>
        )}
        <div className="cms-list">
          {visible.map((r) => {
            const keys = changedKeys(r);
            return (
              <div key={r.id} className="cms-list-item">
                <div>
                  <h4>
                    <span className={`cms-badge audit-${r.action}`}>
                      {ACTIONS[r.action]}
                    </span>{" "}
                    {tableLabel(r.table_name)} “{rowLabel(r)}”
                  </h4>
                  {keys.slice(0, 4).map((k) => (
                    <p key={k} className="cms-diff">
                      {k.replace(/_/g, " ")}: {short(r.old_data?.[k])} →{" "}
                      {short(r.new_data?.[k])}
                    </p>
                  ))}
                  {keys.length > 4 && <p>+{keys.length - 4} kolom lain</p>}
                  <p>
                    {timeAgo(r.created_at)}
                    {r.actor_email ? ` · ${r.actor_email}` : ""}
                  </p>
                </div>
                {canRevert(r) && (
                  <button
                    type="button"
                    className="cms-btn ghost"
                    data-owner-only
                    disabled={busy}
                    title="Kembalikan data ke kondisi sebelum perubahan ini"
                    onClick={() => {
                      if (
                        confirm(
                          `Kembalikan “${rowLabel(r)}” ke kondisi sebelum perubahan ini? Perubahan sesudahnya pada data ini ikut tertimpa.`,
                        )
                      )
                        void act(async () => {
                          await source.revert(r.id);
                          return `“${rowLabel(r)}” dikembalikan.`;
                        });
                    }}
                  >
                    <Undo2 size={14} /> Kembalikan
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {rows.length === LIMIT && (
          <p className="muted">Menampilkan {LIMIT} perubahan terbaru.</p>
        )}
      </div>
    </div>
  );
}
