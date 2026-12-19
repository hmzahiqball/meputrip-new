import { useEffect, useState, type FormEvent } from "react";
import { Copy, Plus, Save, Trash2 } from "lucide-react";
import { getSupabaseClient } from "../services/supabase";
import MediaField, { emptyMediaState, type MediaFormState } from "./MediaField";
import { slugifyId, upsertMediaAsset } from "./cmsApi";
import { parseItinerary, parseLines } from "./bulkText";
import ResourceEditor from "./resource/ResourceEditor";
import { destinationsResource } from "./resource/destinations";
import {
  mediaRowToState,
  unwrapMediaRow,
  type MediaRow,
} from "./resource/media";

interface RegionRow {
  id: string;
  name: string;
  tagline: string;
  description: string;
  sort_order: number;
  is_published: boolean;
}

interface CityRow {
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

export function RegionsCitiesTab({
  onSaved,
}: {
  onSaved: (msg: string) => void;
}) {
  const supabase = getSupabaseClient();
  const [regions, setRegions] = useState<RegionRow[]>([]);
  const [cities, setCities] = useState<CityRow[]>([]);
  const [selectedRegion, setSelectedRegion] = useState<RegionRow | null>(null);
  const [cityForm, setCityForm] = useState({
    isNew: true,
    id: "",
    region_id: "jawa",
    name: "",
    kind: "kota" as "" | "kota" | "kabupaten" | "kawasan",
    latitude: "",
    longitude: "",
    description: "",
    sort_order: "0",
    is_published: true,
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const [rRes, cRes] = await Promise.all([
      supabase.from("regions").select("*").order("sort_order"),
      supabase.from("cities").select("*").order("sort_order"),
    ]);
    if (rRes.error) return setError(rRes.error.message);
    if (cRes.error) return setError(cRes.error.message);
    setRegions(rRes.data ?? []);
    setCities(cRes.data ?? []);
    if (!selectedRegion && rRes.data?.[0]) setSelectedRegion(rRes.data[0]);
  }

  useEffect(() => {
    void load();
  }, []);

  async function saveRegion(e: FormEvent) {
    e.preventDefault();
    if (!selectedRegion) return;
    setBusy(true);
    setError("");
    const { error: err } = await supabase
      .from("regions")
      .update({
        name: selectedRegion.name,
        tagline: selectedRegion.tagline,
        description: selectedRegion.description,
        sort_order: selectedRegion.sort_order,
        is_published: selectedRegion.is_published,
      })
      .eq("id", selectedRegion.id);
    setBusy(false);
    if (err) return setError(err.message);
    await load();
    onSaved(`Wilayah ${selectedRegion.name} disimpan.`);
  }

  function editCity(c: CityRow) {
    setCityForm({
      isNew: false,
      id: c.id,
      region_id: c.region_id,
      name: c.name,
      kind: c.kind ?? "",
      latitude: c.latitude != null ? String(c.latitude) : "",
      longitude: c.longitude != null ? String(c.longitude) : "",
      description: c.description ?? "",
      sort_order: String(c.sort_order),
      is_published: c.is_published,
    });
  }

  function resetCityForm() {
    setCityForm({
      isNew: true,
      id: "",
      region_id: selectedRegion?.id ?? "jawa",
      name: "",
      kind: "kota",
      latitude: "",
      longitude: "",
      description: "",
      sort_order: String(cities.length + 1),
      is_published: true,
    });
  }

  async function saveCity(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const id = (cityForm.id || slugifyId(cityForm.name)).trim();
    const lat = cityForm.latitude.trim() ? Number(cityForm.latitude) : null;
    const lng = cityForm.longitude.trim() ? Number(cityForm.longitude) : null;
    const payload = {
      id,
      region_id: cityForm.region_id,
      name: cityForm.name.trim(),
      kind: cityForm.kind || null,
      latitude: lat,
      longitude: lng,
      description: cityForm.description.trim() || null,
      sort_order: Number(cityForm.sort_order) || 0,
      is_published: cityForm.is_published,
    };
    const { error: err } = cityForm.isNew
      ? await supabase.from("cities").insert(payload)
      : await supabase.from("cities").update(payload).eq("id", cityForm.id);
    setBusy(false);
    if (err) return setError(err.message);
    await load();
    // Stay on the saved city so it can be refined without searching again.
    setCityForm((f) => ({ ...f, isNew: false, id }));
    onSaved(`Kota/Kawasan ${payload.name} disimpan.`);
  }

  async function deleteCity(id: string) {
    if (!confirm(`Hapus kota ${id}?`)) return;
    const { error: err } = await supabase.from("cities").delete().eq("id", id);
    if (err) return setError(err.message);
    await load();
    resetCityForm();
    onSaved(`Kota ${id} dihapus.`);
  }

  return (
    <div className="cms-form" style={{ gap: 24 }}>
      {error && <div className="cms-alert error">{error}</div>}
      <div className="cms-layout">
        <div className="cms-card">
          <h3>Wilayah Indonesia ({regions.length})</h3>
          <div className="cms-list">
            {regions.map((r) => (
              <button
                key={r.id}
                type="button"
                className={`cms-list-item ${selectedRegion?.id === r.id ? "active" : ""}`}
                onClick={() => setSelectedRegion(r)}
              >
                <div>
                  <h4>{r.name}</h4>
                  <p>{r.tagline}</p>
                </div>
                <span className={`cms-badge ${r.is_published ? "" : "draft"}`}>
                  {r.is_published ? "Publish" : "Draft"}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="cms-card">
          <h3>Edit Wilayah</h3>
          {selectedRegion && (
            <form className="cms-form" onSubmit={saveRegion}>
              <label className="cms-field">
                Nama Wilayah (ID peta: {selectedRegion.id})
                <input
                  value={selectedRegion.name}
                  onChange={(e) =>
                    setSelectedRegion({
                      ...selectedRegion,
                      name: e.target.value,
                    })
                  }
                  required
                />
              </label>
              <label className="cms-field">
                Tagline
                <input
                  value={selectedRegion.tagline}
                  onChange={(e) =>
                    setSelectedRegion({
                      ...selectedRegion,
                      tagline: e.target.value,
                    })
                  }
                  required
                />
              </label>
              <label className="cms-field">
                Deskripsi
                <textarea
                  value={selectedRegion.description}
                  onChange={(e) =>
                    setSelectedRegion({
                      ...selectedRegion,
                      description: e.target.value,
                    })
                  }
                  required
                />
              </label>
              <label className="cms-checkbox">
                <input
                  type="checkbox"
                  checked={selectedRegion.is_published}
                  onChange={(e) =>
                    setSelectedRegion({
                      ...selectedRegion,
                      is_published: e.target.checked,
                    })
                  }
                />
                Tampilkan di web
              </label>
              <div className="cms-actions">
                <button className="cms-btn primary" disabled={busy}>
                  <Save size={15} /> Simpan Wilayah
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <div className="cms-layout">
        <div className="cms-card">
          <div className="cms-actions" style={{ marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Kota & Kawasan ({cities.length})</h3>
            <button
              type="button"
              className="cms-btn ghost"
              data-discards-form
              onClick={resetCityForm}
            >
              <Plus size={15} /> Kota Baru
            </button>
          </div>
          <div className="cms-list">
            {cities.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`cms-list-item ${!cityForm.isNew && cityForm.id === c.id ? "active" : ""}`}
                onClick={() => editCity(c)}
              >
                <div>
                  <h4>{c.name}</h4>
                  <p>
                    {c.region_id} · {c.kind || "-"} ({c.id})
                  </p>
                </div>
                <span className={`cms-badge ${c.is_published ? "" : "draft"}`}>
                  {c.is_published ? "Publish" : "Draft"}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="cms-card">
          <h3>
            {cityForm.isNew
              ? "Tambah Kota / Kawasan"
              : `Edit: ${cityForm.name}`}
          </h3>
          <form className="cms-form" onSubmit={saveCity}>
            <div className="cms-form-row">
              <label className="cms-field">
                Nama Kota / Kawasan
                <input
                  value={cityForm.name}
                  onChange={(e) =>
                    setCityForm({ ...cityForm, name: e.target.value })
                  }
                  required
                />
              </label>
              <label className="cms-field">
                ID Slug
                <input
                  value={cityForm.id}
                  disabled={!cityForm.isNew}
                  placeholder="otomatis dari nama"
                  onChange={(e) =>
                    setCityForm({ ...cityForm, id: e.target.value })
                  }
                />
              </label>
            </div>
            <div className="cms-form-row">
              <label className="cms-field">
                Wilayah
                <select
                  value={cityForm.region_id}
                  onChange={(e) =>
                    setCityForm({ ...cityForm, region_id: e.target.value })
                  }
                >
                  {regions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="cms-field">
                Jenis Lokasi
                <select
                  value={cityForm.kind}
                  onChange={(e) =>
                    setCityForm({
                      ...cityForm,
                      kind: e.target.value as typeof cityForm.kind,
                    })
                  }
                >
                  <option value="">(Kosong)</option>
                  <option value="kota">Kota</option>
                  <option value="kabupaten">Kabupaten</option>
                  <option value="kawasan">Kawasan</option>
                </select>
              </label>
            </div>
            <div className="cms-form-row">
              <label className="cms-field">
                Latitude
                <input
                  type="number"
                  step="any"
                  value={cityForm.latitude}
                  onChange={(e) =>
                    setCityForm({ ...cityForm, latitude: e.target.value })
                  }
                />
              </label>
              <label className="cms-field">
                Longitude
                <input
                  type="number"
                  step="any"
                  value={cityForm.longitude}
                  onChange={(e) =>
                    setCityForm({ ...cityForm, longitude: e.target.value })
                  }
                />
              </label>
            </div>
            <label className="cms-field">
              Deskripsi Kawasan
              <textarea
                value={cityForm.description}
                onChange={(e) =>
                  setCityForm({ ...cityForm, description: e.target.value })
                }
              />
            </label>
            <label className="cms-checkbox">
              <input
                type="checkbox"
                checked={cityForm.is_published}
                onChange={(e) =>
                  setCityForm({ ...cityForm, is_published: e.target.checked })
                }
              />
              Publish
            </label>
            <div className="cms-actions">
              <button className="cms-btn primary" disabled={busy}>
                <Save size={15} /> Simpan Kota
              </button>
              {!cityForm.isNew && (
                <button
                  type="button"
                  className="cms-btn danger"
                  onClick={() => deleteCity(cityForm.id)}
                >
                  <Trash2 size={15} /> Hapus
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export function DestinationsTab({
  onSaved,
}: {
  onSaved: (msg: string) => void;
}) {
  return <ResourceEditor config={destinationsResource} onSaved={onSaved} />;
}

interface PackageDbRow {
  id: string;
  region_id: string;
  city_id: string;
  name: string;
  type: "open" | "private";
  duration_label: string;
  duration_days: number | null;
  duration_nights: number | null;
  price_display: string;
  price_amount: number | null;
  departure_summary: string;
  availability_label: string;
  min_pax: number;
  max_pax: number | null;
  media_id: string | null;
  fallback_image_url: string;
  description: string;
  is_featured: boolean;
  is_published: boolean;
  sort_order: number;
  media?: MediaRow | MediaRow[] | null;
  itineraries?: Array<{
    id: string;
    day_number: number;
    title: string;
    activities: string;
    meals: string | null;
    accommodation: string | null;
  }>;
  inclusions?: Array<{
    id: string;
    kind: "included" | "excluded";
    item_text: string;
    sort_order: number;
  }>;
  departures?: Array<{
    id: string;
    departure_date: string;
    return_date: string | null;
    quota_total: number;
    quota_booked: number;
    status: "open" | "almost_full" | "full" | "cancelled";
    notes: string | null;
  }>;
}

export function PackagesTab({ onSaved }: { onSaved: (msg: string) => void }) {
  const supabase = getSupabaseClient();
  const [regions, setRegions] = useState<RegionRow[]>([]);
  const [cities, setCities] = useState<CityRow[]>([]);
  const [items, setItems] = useState<PackageDbRow[]>([]);
  const [selectedPkg, setSelectedPkg] = useState<PackageDbRow | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    isNew: true,
    id: "",
    region_id: "jawa",
    city_id: "bandung",
    name: "",
    type: "open" as "open" | "private",
    duration_label: "3 hari · 2 malam",
    duration_days: "3",
    duration_nights: "2",
    price_display: "",
    price_amount: "",
    departure_summary: "",
    availability_label: "Tersedia",
    min_pax: "2",
    max_pax: "",
    description: "",
    is_featured: true,
    is_published: true,
    sort_order: "0",
  });
  const [media, setMedia] = useState<MediaFormState>(emptyMediaState());

  // Sub-editors for active package
  const [itinDay, setItinDay] = useState("1");
  const [itinTitle, setItinTitle] = useState("");
  const [itinActivities, setItinActivities] = useState("");
  const [incKind, setIncKind] = useState<"included" | "excluded">("included");
  const [incText, setIncText] = useState("");
  const [depDate, setDepDate] = useState("");
  const [depQuota, setDepQuota] = useState("12");
  const [bulkItin, setBulkItin] = useState("");
  const [bulkInc, setBulkInc] = useState("");
  const [bulkIncKind, setBulkIncKind] = useState<"included" | "excluded">(
    "included",
  );
  const bulkDays = parseItinerary(bulkItin);
  const existingInc = new Set(
    (selectedPkg?.inclusions ?? [])
      .filter((inc) => inc.kind === bulkIncKind)
      .map((inc) => inc.item_text.toLowerCase()),
  );
  const bulkIncItems = parseLines(bulkInc);
  const bulkIncNew = bulkIncItems.filter(
    (item) => !existingInc.has(item.toLowerCase()),
  );

  async function load(selectId?: string) {
    const [rRes, cRes, pRes] = await Promise.all([
      supabase.from("regions").select("*").order("sort_order"),
      supabase.from("cities").select("*").order("sort_order"),
      supabase
        .from("packages")
        .select(
          "*, media:media_assets(*), itineraries:package_itineraries(*), inclusions:package_inclusions(*), departures:package_departures(*)",
        )
        .order("sort_order"),
    ]);
    if (rRes.error) return setError(rRes.error.message);
    if (cRes.error) return setError(cRes.error.message);
    if (pRes.error) return setError(pRes.error.message);
    setRegions(rRes.data ?? []);
    setCities(cRes.data ?? []);
    const list = (pRes.data as PackageDbRow[]) ?? [];
    setItems(list);
    const target = selectId ?? selectedPkg?.id;
    if (target) setSelectedPkg(list.find((p) => p.id === target) ?? null);
    return list;
  }

  useEffect(() => {
    void load();
  }, []);

  function startNew() {
    setSelectedPkg(null);
    setForm({
      isNew: true,
      id: "",
      region_id: "jawa",
      city_id: cities.find((c) => c.region_id === "jawa")?.id ?? "bandung",
      name: "",
      type: "open",
      duration_label: "3 hari · 2 malam",
      duration_days: "3",
      duration_nights: "2",
      price_display: "",
      price_amount: "",
      departure_summary: "",
      availability_label: "Tersedia",
      min_pax: "2",
      max_pax: "",
      description: "",
      is_featured: true,
      is_published: true,
      sort_order: String(items.length + 1),
    });
    setMedia({ ...emptyMediaState(), url: "/images/forest.jpg" });
  }

  function startEdit(p: PackageDbRow) {
    setSelectedPkg(p);
    setForm({
      isNew: false,
      id: p.id,
      region_id: p.region_id,
      city_id: p.city_id,
      name: p.name,
      type: p.type,
      duration_label: p.duration_label,
      duration_days: p.duration_days != null ? String(p.duration_days) : "",
      duration_nights:
        p.duration_nights != null ? String(p.duration_nights) : "",
      price_display: p.price_display,
      price_amount: p.price_amount != null ? String(p.price_amount) : "",
      departure_summary: p.departure_summary,
      availability_label: p.availability_label,
      min_pax: String(p.min_pax),
      max_pax: p.max_pax != null ? String(p.max_pax) : "",
      description: p.description,
      is_featured: p.is_featured,
      is_published: p.is_published,
      sort_order: String(p.sort_order),
    });
    const m = unwrapMediaRow(p.media);
    setMedia(
      m
        ? mediaRowToState(m)
        : { ...emptyMediaState(), url: p.fallback_image_url },
    );
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      let mediaId: string | null = null;
      let fallbackUrl = "/images/forest.jpg";
      if (media.url.trim()) {
        if (media.mediaId || media.storagePath || media.author) {
          mediaId = await upsertMediaAsset(
            {
              url: media.url,
              altText: media.altText || `Foto paket ${form.name}`,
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
        }
        fallbackUrl = media.url.trim();
      }

      const id = (form.id || slugifyId(`trip-${form.name}`)).trim();
      const payload = {
        id,
        region_id: form.region_id,
        city_id: form.city_id,
        name: form.name.trim(),
        type: form.type,
        duration_label: form.duration_label.trim(),
        duration_days: form.duration_days ? Number(form.duration_days) : null,
        duration_nights: form.duration_nights
          ? Number(form.duration_nights)
          : null,
        price_display: form.price_display.trim(),
        price_amount: form.price_amount ? Number(form.price_amount) : null,
        departure_summary: form.departure_summary.trim(),
        availability_label: form.availability_label.trim(),
        min_pax: Number(form.min_pax) || 1,
        max_pax: form.max_pax ? Number(form.max_pax) : null,
        media_id: mediaId,
        fallback_image_url: fallbackUrl,
        description: form.description.trim(),
        is_featured: form.is_featured,
        is_published: form.is_published,
        sort_order: Number(form.sort_order) || 0,
      };
      const { error: err } = form.isNew
        ? await supabase.from("packages").insert(payload)
        : await supabase.from("packages").update(payload).eq("id", form.id);
      if (err) throw Error(err.message);
      // Select the saved package: a new one becomes editable (no duplicate
      // insert on the next save) and its itinerary/fasilitas sections open.
      await load(id);
      setForm((f) => ({ ...f, isNew: false, id }));
      setMedia((m) => ({ ...m, mediaId }));
      onSaved(`Paket ${payload.name} disimpan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan paket.");
    } finally {
      setBusy(false);
    }
  }

  // Copies the package with its itinerary and fasilitas as an unpublished
  // draft. Departures are left out: their dates and quota are trip-specific.
  async function duplicatePackage() {
    if (!selectedPkg) return;
    const src = selectedPkg;
    const base = slugifyId(`${src.id}-salinan`);
    let id = base;
    for (let n = 2; items.some((p) => p.id === id); n++) id = `${base}-${n}`;
    setBusy(true);
    setError("");
    try {
      const { error: err } = await supabase.from("packages").insert({
        id,
        region_id: src.region_id,
        city_id: src.city_id,
        name: `${src.name} (salinan)`,
        type: src.type,
        duration_label: src.duration_label,
        duration_days: src.duration_days,
        duration_nights: src.duration_nights,
        price_display: src.price_display,
        price_amount: src.price_amount,
        departure_summary: src.departure_summary,
        availability_label: src.availability_label,
        min_pax: src.min_pax,
        max_pax: src.max_pax,
        media_id: src.media_id,
        fallback_image_url: src.fallback_image_url,
        description: src.description,
        is_featured: false,
        is_published: false,
        sort_order: items.length + 1,
      });
      if (err) throw Error(err.message);
      const itineraries = (src.itineraries ?? []).map((it) => ({
        package_id: id,
        day_number: it.day_number,
        title: it.title,
        activities: it.activities,
        meals: it.meals,
        accommodation: it.accommodation,
      }));
      const inclusions = (src.inclusions ?? []).map((inc) => ({
        package_id: id,
        kind: inc.kind,
        item_text: inc.item_text,
        sort_order: inc.sort_order,
      }));
      if (itineraries.length) {
        const { error: e2 } = await supabase
          .from("package_itineraries")
          .insert(itineraries);
        if (e2) throw Error(e2.message);
      }
      if (inclusions.length) {
        const { error: e3 } = await supabase
          .from("package_inclusions")
          .insert(inclusions);
        if (e3) throw Error(e3.message);
      }
      const list = await load(id);
      const copy = list?.find((p) => p.id === id);
      if (copy) startEdit(copy);
      onSaved(
        `Paket disalin sebagai draft "${src.name} (salinan)". Jadwal keberangkatan tidak ikut disalin.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menduplikat paket.");
    } finally {
      setBusy(false);
    }
  }

  // Saves every pasted day in one request; a day number that already exists
  // is overwritten (title/activities only) after confirmation.
  async function saveBulkItinerary() {
    if (!selectedPkg || bulkDays.length === 0) return;
    const replaced = bulkDays.filter((d) =>
      (selectedPkg.itineraries ?? []).some((i) => i.day_number === d.day_number),
    ).length;
    if (
      replaced &&
      !confirm(`${replaced} hari sudah ada dan akan ditimpa. Lanjutkan?`)
    )
      return;
    setBusy(true);
    setError("");
    const { error: err } = await supabase.from("package_itineraries").upsert(
      bulkDays.map((d) => ({ package_id: selectedPkg.id, ...d })),
      { onConflict: "package_id,day_number" },
    );
    setBusy(false);
    if (err) return setError(err.message);
    setBulkItin("");
    await load();
    onSaved(`${bulkDays.length} hari itinerary disimpan.`);
  }

  // Adds every pasted fasilitas line in one request, skipping ones the
  // package already has for the same kind.
  async function saveBulkInclusions() {
    if (!selectedPkg || bulkIncNew.length === 0) return;
    const start = selectedPkg.inclusions?.length ?? 0;
    setBusy(true);
    setError("");
    const { error: err } = await supabase.from("package_inclusions").insert(
      bulkIncNew.map((item_text, i) => ({
        package_id: selectedPkg.id,
        kind: bulkIncKind,
        item_text,
        sort_order: start + i + 1,
      })),
    );
    setBusy(false);
    if (err) return setError(err.message);
    setBulkInc("");
    await load();
    onSaved(`${bulkIncNew.length} fasilitas ditambahkan.`);
  }

  async function addItinerary() {
    if (!selectedPkg || !itinTitle.trim()) return;
    const { error: err } = await supabase.from("package_itineraries").upsert(
      {
        package_id: selectedPkg.id,
        day_number: Number(itinDay) || 1,
        title: itinTitle.trim(),
        activities: itinActivities.trim(),
      },
      { onConflict: "package_id,day_number" },
    );
    if (err) return setError(err.message);
    setItinTitle("");
    setItinActivities("");
    await load();
    onSaved("Itinerary ditambahkan.");
  }

  async function addInclusion() {
    if (!selectedPkg || !incText.trim()) return;
    const { error: err } = await supabase.from("package_inclusions").insert({
      package_id: selectedPkg.id,
      kind: incKind,
      item_text: incText.trim(),
      sort_order: (selectedPkg.inclusions?.length ?? 0) + 1,
    });
    if (err) return setError(err.message);
    setIncText("");
    await load();
    onSaved("Fasilitas ditambahkan.");
  }

  async function addDeparture() {
    if (!selectedPkg || !depDate) return;
    const { error: err } = await supabase.from("package_departures").insert({
      package_id: selectedPkg.id,
      departure_date: depDate,
      quota_total: Number(depQuota) || 12,
    });
    if (err) return setError(err.message);
    setDepDate("");
    await load();
    onSaved("Jadwal keberangkatan ditambahkan.");
  }

  async function deleteSubRow(table: string, id: string) {
    const { error: err } = await supabase.from(table).delete().eq("id", id);
    if (err) return setError(err.message);
    await load();
  }

  const regionCities = cities.filter((c) => c.region_id === form.region_id);

  return (
    <div className="cms-form">
      {error && <div className="cms-alert error">{error}</div>}
      <div className="cms-layout">
        <div className="cms-card">
          <div className="cms-actions" style={{ marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Paket Trip ({items.length})</h3>
            <button
              type="button"
              className="cms-btn ghost"
              data-discards-form
              onClick={startNew}
            >
              <Plus size={15} /> Paket Baru
            </button>
          </div>
          <div className="cms-list">
            {items.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`cms-list-item ${selectedPkg?.id === p.id ? "active" : ""}`}
                onClick={() => startEdit(p)}
              >
                <div>
                  <h4>{p.name}</h4>
                  <p>
                    {p.region_id} · {p.type} · {p.price_display}
                  </p>
                </div>
                <span className={`cms-badge ${p.is_published ? "" : "draft"}`}>
                  {p.is_published ? "Publish" : "Draft"}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="cms-card">
          <h3>{form.isNew ? "Tambah Paket Trip" : `Edit: ${form.name}`}</h3>
          <form className="cms-form" onSubmit={save}>
            <div className="cms-form-row">
              <label className="cms-field">
                Nama Paket
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </label>
              <label className="cms-field">
                Tipe
                <select
                  value={form.type}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      type: e.target.value as "open" | "private",
                    })
                  }
                >
                  <option value="open">Open Trip</option>
                  <option value="private">Private Trip</option>
                </select>
              </label>
            </div>
            <div className="cms-form-row">
              <label className="cms-field">
                Wilayah
                <select
                  value={form.region_id}
                  onChange={(e) => {
                    const nextRegion = e.target.value;
                    const firstCity =
                      cities.find((c) => c.region_id === nextRegion)?.id ?? "";
                    setForm({
                      ...form,
                      region_id: nextRegion,
                      city_id: firstCity,
                    });
                  }}
                >
                  {regions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="cms-field">
                Kota Titik Kumpul
                <select
                  value={form.city_id}
                  onChange={(e) =>
                    setForm({ ...form, city_id: e.target.value })
                  }
                  required
                >
                  {regionCities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="cms-form-row">
              <label className="cms-field">
                Label Durasi
                <input
                  value={form.duration_label}
                  onChange={(e) =>
                    setForm({ ...form, duration_label: e.target.value })
                  }
                  required
                />
              </label>
              <label className="cms-field">
                Label Harga (tampil ke user)
                <input
                  value={form.price_display}
                  onChange={(e) =>
                    setForm({ ...form, price_display: e.target.value })
                  }
                  placeholder="Rp 1.850.000 / pax"
                  required
                />
              </label>
            </div>
            <div className="cms-form-row">
              <label className="cms-field">
                Ringkasan Keberangkatan
                <input
                  value={form.departure_summary}
                  onChange={(e) =>
                    setForm({ ...form, departure_summary: e.target.value })
                  }
                  required
                />
              </label>
              <label className="cms-field">
                Ketersediaan
                <input
                  value={form.availability_label}
                  onChange={(e) =>
                    setForm({ ...form, availability_label: e.target.value })
                  }
                  required
                />
              </label>
            </div>
            <label className="cms-field">
              Deskripsi Paket
              <textarea
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                required
              />
            </label>
            <label className="cms-checkbox">
              <input
                type="checkbox"
                checked={form.is_published}
                onChange={(e) =>
                  setForm({ ...form, is_published: e.target.checked })
                }
              />
              Publish di web
            </label>
            <MediaField
              label="Foto Cover Paket"
              folder="packages"
              value={media}
              onChange={setMedia}
              showAttribution={false}
            />
            <div className="cms-actions">
              <button className="cms-btn primary" disabled={busy}>
                <Save size={15} /> Simpan Paket
              </button>
              {!form.isNew && (
                <button
                  type="button"
                  className="cms-btn ghost"
                  disabled={busy}
                  onClick={duplicatePackage}
                  title="Salin paket beserta itinerary dan fasilitas sebagai draft"
                >
                  <Copy size={15} /> Duplikat
                </button>
              )}
              {!form.isNew && (
                <button
                  type="button"
                  className="cms-btn danger"
                  onClick={async () => {
                    if (!confirm(`Hapus paket ${form.id}?`)) return;
                    const { error: err } = await supabase
                      .from("packages")
                      .delete()
                      .eq("id", form.id);
                    if (err) return setError(err.message);
                    await load();
                    startNew();
                    onSaved("Paket dihapus.");
                  }}
                >
                  <Trash2 size={15} /> Hapus
                </button>
              )}
            </div>
          </form>

          {selectedPkg && (
            <>
              <div className="cms-subbox">
                <strong>Itinerary Harian</strong>
                {(selectedPkg.itineraries ?? [])
                  .slice()
                  .sort((a, b) => a.day_number - b.day_number)
                  .map((it) => (
                    <div key={it.id} className="cms-list-item">
                      <div>
                        <h4>
                          Hari {it.day_number}: {it.title}
                        </h4>
                        <p>{it.activities}</p>
                      </div>
                      <button
                        type="button"
                        className="cms-btn danger"
                        onClick={() =>
                          deleteSubRow("package_itineraries", it.id)
                        }
                      >
                        <Trash2 size={14} />
                      </button>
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
                      {bulkDays
                        .map((d) => `H${d.day_number} ${d.title}`)
                        .join(" · ")}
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
                {(selectedPkg.inclusions ?? []).map((inc) => (
                  <div key={inc.id} className="cms-list-item">
                    <span>
                      [{inc.kind === "included" ? "Termasuk" : "Tidak"}]{" "}
                      {inc.item_text}
                    </span>
                    <button
                      type="button"
                      className="cms-btn danger"
                      onClick={() => deleteSubRow("package_inclusions", inc.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                <div className="cms-form-row">
                  <select
                    value={incKind}
                    onChange={(e) =>
                      setIncKind(e.target.value as "included" | "excluded")
                    }
                  >
                    <option value="included">Termasuk (Included)</option>
                    <option value="excluded">Tidak Termasuk (Excluded)</option>
                  </select>
                  <input
                    value={incText}
                    onChange={(e) => setIncText(e.target.value)}
                    placeholder="Misal: Transportasi AC & driver"
                  />
                </div>
                <button
                  type="button"
                  className="cms-btn olive"
                  onClick={addInclusion}
                >
                  <Plus size={14} /> Tambah Fasilitas
                </button>
                <details className="cms-bulk">
                  <summary>Tempel banyak fasilitas sekaligus</summary>
                  <select
                    value={bulkIncKind}
                    onChange={(e) =>
                      setBulkIncKind(e.target.value as "included" | "excluded")
                    }
                  >
                    <option value="included">Termasuk (Included)</option>
                    <option value="excluded">Tidak Termasuk (Excluded)</option>
                  </select>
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
                {(selectedPkg.departures ?? []).map((dep) => (
                  <div key={dep.id} className="cms-list-item">
                    <span>
                      {dep.departure_date} · Kuota {dep.quota_booked}/
                      {dep.quota_total} ({dep.status})
                    </span>
                    <button
                      type="button"
                      className="cms-btn danger"
                      onClick={() => deleteSubRow("package_departures", dep.id)}
                    >
                      <Trash2 size={14} />
                    </button>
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
                  onClick={addDeparture}
                >
                  <Plus size={14} /> Tambah Jadwal
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
