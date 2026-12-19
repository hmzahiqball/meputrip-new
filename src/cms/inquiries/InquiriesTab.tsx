import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Copy, Download, MessageCircle, Save, Trash2 } from "lucide-react";
import { downloadText, toCsv } from "../csv";
import { supabaseStore, type Store } from "../resource/store";
import {
  STATUSES,
  TEMPLATES,
  isActive,
  isOverdue,
  replyText,
  statusLabel,
  suggestedTemplate,
  timeAgo,
  whatsappShareUrl,
  type InquiryRow,
  type InquiryStatus,
  type TemplateId,
} from "./pipeline";

type View = "active" | InquiryStatus | "all";

export default function InquiriesTab({
  onSaved,
  onNewCount,
  store = supabaseStore,
}: {
  onSaved: (msg: string) => void;
  /** keeps the tab badge in the menu current */
  onNewCount?: (count: number) => void;
  store?: Store;
}) {
  const [items, setItems] = useState<InquiryRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<View>("active");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [template, setTemplate] = useState<TemplateId>("greet");
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const list = await store.list<InquiryRow>("inquiries", "*", "created_at");
      list.reverse(); // newest first
      setItems(list);
      setLoaded(true);
      onNewCount?.(list.filter((i) => i.status === "new").length);
      return list;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat inquiry.");
      return [];
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const counts = useMemo(() => {
    const map = new Map<View, number>([
      ["all", items.length],
      ["active", items.filter((i) => isActive(i.status)).length],
    ]);
    for (const s of STATUSES)
      map.set(s.id, items.filter((i) => i.status === s.id).length);
    return map;
  }, [items]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(
      (i) =>
        (view === "all" ||
          (view === "active" ? isActive(i.status) : i.status === view)) &&
        (!q ||
          `${i.customer_name} ${i.destination_or_topic} ${i.notes ?? ""} ${i.admin_notes ?? ""}`
            .toLowerCase()
            .includes(q)),
    );
  }, [items, view, search]);

  const selected = items.find((i) => i.id === selectedId) ?? null;

  function open(row: InquiryRow) {
    setError("");
    setSelectedId(row.id);
    setNotes(row.admin_notes ?? "");
    const t = suggestedTemplate(row.status);
    setTemplate(t);
    setReply(replyText(t, row));
  }

  async function setStatus(
    row: InquiryRow,
    status: InquiryStatus,
    quiet = false,
  ) {
    if (row.status === status) return;
    setBusy(true);
    setError("");
    try {
      await store.update("inquiries", row.id, { status });
      await load();
      if (!quiet)
        onSaved(`${row.customer_name || "Inquiry"} → ${statusLabel(status)}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengubah status.");
    } finally {
      setBusy(false);
    }
  }

  async function saveNotes(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    try {
      await store.update("inquiries", selected.id, {
        admin_notes: notes.trim() || null,
      });
      await load();
      onSaved("Catatan internal disimpan.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan catatan.");
    } finally {
      setBusy(false);
    }
  }

  async function copyReply() {
    try {
      await navigator.clipboard.writeText(reply);
      onSaved("Balasan disalin. Tempel di chat WhatsApp pelanggan.");
    } catch {
      setError("Browser menolak akses clipboard. Salin teksnya secara manual.");
    }
  }

  // Opens WhatsApp with the text; the admin picks the customer's chat there.
  // A new inquiry moves to "Dihubungi" at the same time.
  function openWhatsApp() {
    if (!selected) return;
    window.open(whatsappShareUrl(reply), "_blank", "noopener");
    if (selected.status === "new") void setStatus(selected, "contacted", true);
  }

  async function remove() {
    if (!selected || !confirm(`Hapus inquiry dari ${selected.customer_name}?`))
      return;
    try {
      await store.remove("inquiries", selected.id);
      setSelectedId(null);
      await load();
      onSaved("Inquiry dihapus.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus.");
    }
  }

  function exportCsv() {
    const csv = toCsv(visible, [
      {
        header: "Tanggal",
        value: (r) => new Date(r.created_at).toLocaleString("id-ID"),
      },
      { header: "Nama", value: (r) => r.customer_name },
      { header: "Tujuan / Topik", value: (r) => r.destination_or_topic },
      { header: "Peserta", value: (r) => r.people_count },
      { header: "Bulan", value: (r) => r.planned_month },
      { header: "Catatan", value: (r) => r.notes },
      { header: "Status", value: (r) => statusLabel(r.status) },
      { header: "Catatan Admin", value: (r) => r.admin_notes },
      { header: "Sumber", value: (r) => r.source_page },
    ]);
    downloadText(`inquiry-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  }

  const views: Array<{ id: View; label: string }> = [
    { id: "active", label: "Aktif" },
    ...STATUSES,
    { id: "all", label: "Semua" },
  ];

  return (
    <div className="cms-form">
      {error && <div className="cms-alert error">{error}</div>}
      <div className="cms-layout">
        <div className="cms-card">
          <div className="cms-actions" style={{ marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Inquiry ({visible.length})</h3>
            <button
              type="button"
              className="cms-btn ghost"
              disabled={!visible.length}
              onClick={exportCsv}
              title="Unduh daftar yang tampil sebagai CSV (Excel)"
            >
              <Download size={15} /> CSV
            </button>
          </div>
          <div
            className="cms-pipeline"
            role="tablist"
            aria-label="Status inquiry"
          >
            {views.map((v) => (
              <button
                key={v.id}
                type="button"
                role="tab"
                aria-selected={view === v.id}
                className={`cms-pill ${view === v.id ? "active" : ""}`}
                onClick={() => setView(v.id)}
              >
                {v.label} <span>{counts.get(v.id) ?? 0}</span>
              </button>
            ))}
          </div>
          <div className="cms-toolbar">
            <input
              placeholder="Cari nama, tujuan, catatan..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {loaded && visible.length === 0 && (
            <p className="muted">Tidak ada inquiry di sini.</p>
          )}
          <div className="cms-list">
            {visible.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`cms-list-item ${selectedId === item.id ? "active" : ""}`}
                onClick={() => open(item)}
              >
                <div>
                  <h4>{item.customer_name || "Tanpa nama"}</h4>
                  <p>
                    {item.destination_or_topic} · {item.people_count} org
                    {item.planned_month ? ` · ${item.planned_month}` : ""}
                  </p>
                  <p className={isOverdue(item) ? "cms-overdue" : ""}>
                    {timeAgo(item.created_at)}
                    {isOverdue(item) ? " · belum dibalas" : ""}
                  </p>
                </div>
                <span className={`cms-badge status-${item.status}`}>
                  {statusLabel(item.status)}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="cms-card">
          {selected ? (
            <div className="cms-form">
              <div>
                <h3 style={{ marginBottom: 4 }}>
                  {selected.customer_name || "Tanpa nama"}
                </h3>
                <p style={{ margin: "4px 0" }}>
                  {selected.destination_or_topic} · {selected.people_count}{" "}
                  peserta
                  {selected.planned_month ? ` · ${selected.planned_month}` : ""}
                </p>
                <p style={{ margin: "4px 0", color: "#5f655c" }}>
                  Catatan pelanggan: {selected.notes || "-"}
                </p>
                <small style={{ color: "#767b72" }}>
                  {new Date(selected.created_at).toLocaleString("id-ID")} ·{" "}
                  {timeAgo(selected.created_at)} · sumber{" "}
                  {selected.source_page || "-"}
                </small>
              </div>

              <div className="cms-pipeline" aria-label="Ubah status">
                {STATUSES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={busy}
                    className={`cms-pill status-${s.id} ${selected.status === s.id ? "active" : ""}`}
                    onClick={() => setStatus(selected, s.id)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="cms-subbox">
                <strong>Balas lewat WhatsApp</strong>
                <select
                  value={template}
                  onChange={(e) => {
                    const t = e.target.value as TemplateId;
                    setTemplate(t);
                    setReply(replyText(t, selected));
                  }}
                >
                  {TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <textarea
                  rows={7}
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  aria-label="Teks balasan"
                />
                <div className="cms-actions">
                  <button
                    type="button"
                    className="cms-btn olive"
                    onClick={openWhatsApp}
                  >
                    <MessageCircle size={15} /> Buka WhatsApp
                    {selected.status === "new" ? " & tandai Dihubungi" : ""}
                  </button>
                  <button
                    type="button"
                    className="cms-btn ghost"
                    onClick={copyReply}
                  >
                    <Copy size={15} /> Salin
                  </button>
                </div>
                <small className="muted">
                  WhatsApp akan meminta Anda memilih chat pelanggan; nomornya
                  tidak disimpan di sini.
                </small>
              </div>

              <form className="cms-form" onSubmit={saveNotes}>
                <label className="cms-field">
                  Catatan Internal Admin
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </label>
                <div className="cms-actions">
                  <button className="cms-btn primary" disabled={busy}>
                    <Save size={15} /> Simpan Catatan
                  </button>
                  <button
                    type="button"
                    className="cms-btn danger"
                    data-owner-only
                    disabled={busy}
                    onClick={remove}
                  >
                    <Trash2 size={15} /> Hapus
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <p>
              Pilih inquiry di sebelah kiri untuk melihat detail dan membalas.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
