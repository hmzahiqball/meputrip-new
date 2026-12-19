import { useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { parseItinerary, parseLines } from "../bulkText";
import type { ExtraApi } from "./ResourceEditor";
import type { PackageRow } from "./packages";

type Kind = "included" | "excluded";

/** Itinerary, fasilitas and departures of one saved package. */
export default function PackageExtras({
  pkg,
  api,
}: {
  pkg: PackageRow;
  api: ExtraApi;
}) {
  const { store, reload, onSaved, setError } = api;
  const [busy, setBusy] = useState(false);
  const [itinDay, setItinDay] = useState(
    String((pkg.itineraries?.length ?? 0) + 1),
  );
  const [itinTitle, setItinTitle] = useState("");
  const [itinActivities, setItinActivities] = useState("");
  const [incKind, setIncKind] = useState<Kind>("included");
  const [incText, setIncText] = useState("");
  const [depDate, setDepDate] = useState("");
  const [depQuota, setDepQuota] = useState("12");
  const [bulkItin, setBulkItin] = useState("");
  const [bulkInc, setBulkInc] = useState("");
  const [bulkIncKind, setBulkIncKind] = useState<Kind>("included");

  const itineraries = (pkg.itineraries ?? [])
    .slice()
    .sort((a, b) => a.day_number - b.day_number);
  const inclusions = pkg.inclusions ?? [];
  const bulkDays = parseItinerary(bulkItin);
  const existingInc = new Set(
    inclusions
      .filter((inc) => inc.kind === bulkIncKind)
      .map((inc) => inc.item_text.toLowerCase()),
  );
  const bulkIncItems = parseLines(bulkInc);
  const bulkIncNew = bulkIncItems.filter(
    (item) => !existingInc.has(item.toLowerCase()),
  );

  async function run(action: () => Promise<void>, message: string) {
    setBusy(true);
    setError("");
    try {
      await action();
      await reload();
      if (message) onSaved(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan.");
    } finally {
      setBusy(false);
    }
  }

  const upsertDays = (
    days: Array<{ day_number: number; title: string; activities: string }>,
  ) =>
    store.upsert(
      "package_itineraries",
      days.map((d) => ({ package_id: pkg.id, ...d })),
      "package_id,day_number",
    );

  function addItinerary() {
    if (!itinTitle.trim()) return;
    void run(async () => {
      await upsertDays([
        {
          day_number: Number(itinDay) || 1,
          title: itinTitle.trim(),
          activities: itinActivities.trim(),
        },
      ]);
      setItinTitle("");
      setItinActivities("");
      setItinDay(String((Number(itinDay) || 1) + 1));
    }, "Itinerary disimpan.");
  }

  // A day number that already exists is overwritten after confirmation.
  function saveBulkItinerary() {
    if (!bulkDays.length) return;
    const replaced = bulkDays.filter((d) =>
      itineraries.some((i) => i.day_number === d.day_number),
    ).length;
    if (
      replaced &&
      !confirm(`${replaced} hari sudah ada dan akan ditimpa. Lanjutkan?`)
    )
      return;
    void run(async () => {
      await upsertDays(bulkDays);
      setBulkItin("");
    }, `${bulkDays.length} hari itinerary disimpan.`);
  }

  const insertInclusions = (kind: Kind, items: string[]) =>
    store.insert(
      "package_inclusions",
      items.map((item_text, i) => ({
        package_id: pkg.id,
        kind,
        item_text,
        sort_order: inclusions.length + i + 1,
      })),
    );

  function addInclusion() {
    if (!incText.trim()) return;
    void run(async () => {
      await insertInclusions(incKind, [incText.trim()]);
      setIncText("");
    }, "Fasilitas ditambahkan.");
  }

  // Lines the package already has for the same kind are skipped.
  function saveBulkInclusions() {
    if (!bulkIncNew.length) return;
    void run(async () => {
      await insertInclusions(bulkIncKind, bulkIncNew);
      setBulkInc("");
    }, `${bulkIncNew.length} fasilitas ditambahkan.`);
  }

  function addDeparture() {
    if (!depDate) return;
    void run(async () => {
      await store.insert("package_departures", {
        package_id: pkg.id,
        departure_date: depDate,
        quota_total: Number(depQuota) || 12,
      });
      setDepDate("");
    }, "Jadwal keberangkatan ditambahkan.");
  }

  const removeButton = (table: string, id: string) => (
    <button
      type="button"
      className="cms-btn danger"
      data-owner-only
      disabled={busy}
      aria-label="Hapus"
      onClick={() => void run(() => store.remove(table, id), "")}
    >
      <Trash2 size={14} />
    </button>
  );

  const kindSelect = (value: Kind, onChange: (kind: Kind) => void) => (
    <select value={value} onChange={(e) => onChange(e.target.value as Kind)}>
      <option value="included">Termasuk (Included)</option>
      <option value="excluded">Tidak Termasuk (Excluded)</option>
    </select>
  );

  return (
    <>
      <div className="cms-subbox">
        <strong>Itinerary Harian</strong>
        {itineraries.map((it) => (
          <div key={it.id} className="cms-list-item">
            <div>
              <h4>
                Hari {it.day_number}: {it.title}
              </h4>
              <p>{it.activities}</p>
            </div>
            {removeButton("package_itineraries", it.id)}
          </div>
        ))}
        <div className="cms-form-row">
          <input
            type="number"
            min="1"
            value={itinDay}
            onChange={(e) => setItinDay(e.target.value)}
            placeholder="Hari"
          />
          <input
            value={itinTitle}
            onChange={(e) => setItinTitle(e.target.value)}
            placeholder="Judul hari (mis. Kedatangan & City Tour)"
          />
        </div>
        <textarea
          value={itinActivities}
          onChange={(e) => setItinActivities(e.target.value)}
          placeholder="Rincian aktivitas..."
        />
        <button
          type="button"
          className="cms-btn olive"
          disabled={busy}
          onClick={addItinerary}
        >
          <Plus size={14} /> Tambah / Update Hari
        </button>
        <details className="cms-bulk">
          <summary>Tempel banyak hari sekaligus</summary>
          <textarea
            rows={7}
            value={bulkItin}
            onChange={(e) => setBulkItin(e.target.value)}
            placeholder={
              "Hari 1: Kedatangan & city tour\n- Jemput di bandara\n- Check-in hotel\nHari 2: Bromo sunrise\n- Berangkat 02.00"
            }
          />
          {bulkDays.length > 0 && (
            <small>
              {bulkDays.length} hari terdeteksi:{" "}
              {bulkDays.map((d) => `H${d.day_number} ${d.title}`).join(" · ")}
            </small>
          )}
          <button
            type="button"
            className="cms-btn olive"
            disabled={busy || bulkDays.length === 0}
            onClick={saveBulkItinerary}
          >
            <Save size={14} /> Simpan {bulkDays.length || ""} hari
          </button>
        </details>
      </div>

      <div className="cms-subbox">
        <strong>Fasilitas (Included / Excluded)</strong>
        {inclusions.map((inc) => (
          <div key={inc.id} className="cms-list-item">
            <span>
              [{inc.kind === "included" ? "Termasuk" : "Tidak"}] {inc.item_text}
            </span>
            {removeButton("package_inclusions", inc.id)}
          </div>
        ))}
        <div className="cms-form-row">
          {kindSelect(incKind, setIncKind)}
          <input
            value={incText}
            onChange={(e) => setIncText(e.target.value)}
            placeholder="Misal: Transportasi AC & driver"
          />
        </div>
        <button
          type="button"
          className="cms-btn olive"
          disabled={busy}
          onClick={addInclusion}
        >
          <Plus size={14} /> Tambah Fasilitas
        </button>
        <details className="cms-bulk">
          <summary>Tempel banyak fasilitas sekaligus</summary>
          {kindSelect(bulkIncKind, setBulkIncKind)}
          <textarea
            rows={6}
            value={bulkInc}
            onChange={(e) => setBulkInc(e.target.value)}
            placeholder={
              "Satu fasilitas per baris:\n- Transportasi AC & driver\n- Tiket masuk wisata\n- Makan 3x"
            }
          />
          {bulkIncItems.length > 0 && (
            <small>
              {bulkIncNew.length} baru
              {bulkIncItems.length > bulkIncNew.length &&
                `, ${bulkIncItems.length - bulkIncNew.length} sudah ada (dilewati)`}
            </small>
          )}
          <button
            type="button"
            className="cms-btn olive"
            disabled={busy || bulkIncNew.length === 0}
            onClick={saveBulkInclusions}
          >
            <Save size={14} /> Tambah {bulkIncNew.length || ""} fasilitas
          </button>
        </details>
      </div>

      <div className="cms-subbox">
        <strong>Jadwal Keberangkatan</strong>
        {(pkg.departures ?? []).map((dep) => (
          <div key={dep.id} className="cms-list-item">
            <span>
              {dep.departure_date} · Kuota {dep.quota_booked}/{dep.quota_total}{" "}
              ({dep.status})
            </span>
            {removeButton("package_departures", dep.id)}
          </div>
        ))}
        <div className="cms-form-row">
          <input
            type="date"
            value={depDate}
            onChange={(e) => setDepDate(e.target.value)}
          />
          <input
            type="number"
            min="1"
            value={depQuota}
            onChange={(e) => setDepQuota(e.target.value)}
            placeholder="Kuota total"
          />
        </div>
        <button
          type="button"
          className="cms-btn olive"
          disabled={busy}
          onClick={addDeparture}
        >
          <Plus size={14} /> Tambah Jadwal
        </button>
      </div>
    </>
  );
}
