import { useEffect, useState, type FormEvent } from "react";
import { Plus, Save, Trash2, Upload } from "lucide-react";
import { getSupabaseClient } from "../services/supabase";
import MediaField, { emptyMediaState, type MediaFormState } from "./MediaField";
import { slugifyId, uploadToStorage, upsertMediaAsset } from "./cmsApi";
import { assetUrl } from "../utils/assetUrl";

interface InquiryRow {
  id: string;
  customer_name: string;
  destination_or_topic: string;
  people_count: number;
  planned_month: string;
  notes: string | null;
  source_page: string | null;
  status: "new" | "contacted" | "quoted" | "booked" | "archived";
  admin_notes: string | null;
  created_at: string;
}

export function InquiriesTab({ onSaved }: { onSaved: (msg: string) => void }) {
  const supabase = getSupabaseClient();
  const [items, setItems] = useState<InquiryRow[]>([]);
  const [selected, setSelected] = useState<InquiryRow | null>(null);
  const [error, setError] = useState("");

  async function load() {
    const { data, error: err } = await supabase
      .from("inquiries")
      .select("*")
      .order("created_at", { ascending: false });
    if (err) return setError(err.message);
    setItems((data as InquiryRow[]) ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    const { error: err } = await supabase
      .from("inquiries")
      .update({
        status: selected.status,
        admin_notes: selected.admin_notes,
      })
      .eq("id", selected.id);
    if (err) return setError(err.message);
    await load();
    onSaved(`Inquiry dari ${selected.customer_name} diperbarui.`);
  }

  async function remove(id: string) {
    if (!confirm("Hapus inquiry ini?")) return;
    const { error: err } = await supabase.from("inquiries").delete().eq("id", id);
    if (err) return setError(err.message);
    setSelected(null);
    await load();
    onSaved("Inquiry dihapus.");
  }

  return (
    <div className="cms-form">
      {error && <div className="cms-alert error">{error}</div>}
      <div className="cms-layout">
        <div className="cms-card">
          <h3>Pesan Konsultasi Masuk ({items.length})</h3>
          {items.length === 0 && (
            <p className="muted">Belum ada inquiry dari form konsultasi.</p>
          )}
          <div className="cms-list">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`cms-list-item ${selected?.id === item.id ? "active" : ""}`}
                onClick={() => setSelected(item)}
              >
                <div>
                  <h4>{item.customer_name}</h4>
                  <p>
                    {item.destination_or_topic} · {item.people_count} org ·{" "}
                    {item.planned_month}
                  </p>
                </div>
                <span className="cms-badge">{item.status}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="cms-card">
          <h3>Detail Inquiry</h3>
          {selected ? (
            <form className="cms-form" onSubmit={save}>
              <div>
                <strong>{selected.customer_name}</strong>
                <p style={{ margin: "4px 0" }}>
                  Tujuan: {selected.destination_or_topic} ({selected.people_count}{" "}
                  peserta · {selected.planned_month})
                </p>
                <p style={{ margin: "4px 0", color: "#5f655c" }}>
                  Catatan: {selected.notes || "-"}
                </p>
                <small style={{ color: "#767b72" }}>
                  Sumber: {selected.source_page || "-"} ·{" "}
                  {new Date(selected.created_at).toLocaleString("id-ID")}
                </small>
              </div>
              <label className="cms-field">
                Status Follow-up
                <select
                  value={selected.status}
                  onChange={(e) =>
                    setSelected({
                      ...selected,
                      status: e.target.value as InquiryRow["status"],
                    })
                  }
                >
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="quoted">Quoted</option>
                  <option value="booked">Booked</option>
                  <option value="archived">Archived</option>
                </select>
              </label>
              <label className="cms-field">
                Catatan Internal Admin
                <textarea
                  value={selected.admin_notes ?? ""}
                  onChange={(e) =>
                    setSelected({ ...selected, admin_notes: e.target.value })
                  }
                />
              </label>
              <div className="cms-actions">
                <button className="cms-btn primary">
                  <Save size={15} /> Update Status
                </button>
                <button
                  type="button"
                  className="cms-btn danger"
                  onClick={() => remove(selected.id)}
                >
                  <Trash2 size={15} /> Hapus
                </button>
              </div>
            </form>
          ) : (
            <p>Pilih salah satu inquiry di sebelah kiri untuk melihat detail.</p>
          )}
        </div>
      </div>
    </div>
  );
}

interface ProgramRow {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
  is_published: boolean;
}

interface SiteRow {
  id: string;
  city_id: string | null;
  name: string;
  location_address: string;
  map_query: string | null;
  official_source_url: string | null;
  photo_reference_url: string | null;
  note: string | null;
  media_id: string | null;
  is_published: boolean;
  media?: {
    id: string;
    url: string;
    alt_text: string;
    caption: string | null;
    title: string | null;
    author: string | null;
    source_url: string | null;
    license: string | null;
    license_url: string | null;
    storage_bucket: string | null;
    storage_path: string | null;
  } | null;
}

export function IndustryTab({ onSaved }: { onSaved: (msg: string) => void }) {
  const supabase = getSupabaseClient();
  const [programs, setPrograms] = useState<ProgramRow[]>([]);
  const [sites, setSites] = useState<SiteRow[]>([]);
  const [links, setLinks] = useState<Array<{ program_id: string; site_id: string }>>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [progForm, setProgForm] = useState({
    isNew: true,
    id: "",
    name: "",
    description: "",
    sort_order: "0",
    is_published: true,
  });

  const [siteForm, setSiteForm] = useState({
    isNew: true,
    id: "",
    name: "",
    location_address: "",
    map_query: "",
    official_source_url: "",
    photo_reference_url: "",
    note: "",
    is_published: true,
    programIds: [] as string[],
  });
  const [media, setMedia] = useState<MediaFormState>(emptyMediaState());

  async function load() {
    const [pRes, sRes, lRes] = await Promise.all([
      supabase.from("industry_programs").select("*").order("sort_order"),
      supabase.from("industry_sites").select("*, media:media_assets(*)").order("name"),
      supabase.from("industry_program_sites").select("program_id, site_id"),
    ]);
    if (pRes.error) return setError(pRes.error.message);
    if (sRes.error) return setError(sRes.error.message);
    if (lRes.error) return setError(lRes.error.message);
    setPrograms(pRes.data ?? []);
    setSites((sRes.data as SiteRow[]) ?? []);
    setLinks(lRes.data ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  function resetProgram() {
    setProgForm({
      isNew: true,
      id: "",
      name: "",
      description: "",
      sort_order: String(programs.length + 1),
      is_published: true,
    });
  }

  async function saveProgram(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const id = (progForm.id || slugifyId(progForm.name)).trim();
    const payload = {
      id,
      name: progForm.name.trim(),
      description: progForm.description.trim() || null,
      sort_order: Number(progForm.sort_order) || 0,
      is_published: progForm.is_published,
    };
    const { error: err } = progForm.isNew
      ? await supabase.from("industry_programs").insert(payload)
      : await supabase.from("industry_programs").update(payload).eq("id", progForm.id);
    setBusy(false);
    if (err) return setError(err.message);
    await load();
    setProgForm((f) => ({ ...f, isNew: false, id }));
    onSaved(`Jurusan ${payload.name} disimpan.`);
  }

  function editSite(s: SiteRow) {
    const m = Array.isArray(s.media) ? s.media[0] : s.media;
    setSiteForm({
      isNew: false,
      id: s.id,
      name: s.name,
      location_address: s.location_address,
      map_query: s.map_query ?? "",
      official_source_url: s.official_source_url ?? "",
      photo_reference_url: s.photo_reference_url ?? "",
      note: s.note ?? "",
      is_published: s.is_published,
      programIds: links
        .filter((l) => l.site_id === s.id)
        .map((l) => l.program_id),
    });
    if (m) {
      setMedia({
        mediaId: m.id,
        url: m.url,
        altText: m.alt_text ?? "",
        caption: m.caption ?? "",
        title: m.title ?? "",
        author: m.author ?? "",
        sourceUrl: m.source_url ?? "",
        license: m.license ?? "",
        licenseUrl: m.license_url ?? "",
        storageBucket: m.storage_bucket ?? null,
        storagePath: m.storage_path ?? null,
      });
    } else {
      setMedia(emptyMediaState());
    }
  }

  function resetSite() {
    setSiteForm({
      isNew: true,
      id: "",
      name: "",
      location_address: "",
      map_query: "",
      official_source_url: "",
      photo_reference_url: "",
      note: "",
      is_published: true,
      programIds: [],
    });
    setMedia(emptyMediaState());
  }

  async function saveSite(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      let mediaId: string | null = siteForm.isNew ? null : media.mediaId;
      if (media.url.trim()) {
        mediaId = await upsertMediaAsset(
          {
            url: media.url,
            altText: media.altText || `Foto ${siteForm.name}`,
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

      const id = (siteForm.id || slugifyId(siteForm.name)).trim();
      const payload = {
        id,
        name: siteForm.name.trim(),
        location_address: siteForm.location_address.trim(),
        map_query: siteForm.map_query.trim() || null,
        official_source_url: siteForm.official_source_url.trim() || null,
        photo_reference_url: siteForm.photo_reference_url.trim() || null,
        note: siteForm.note.trim() || null,
        media_id: mediaId,
        is_published: siteForm.is_published,
      };
      const { error: err } = siteForm.isNew
        ? await supabase.from("industry_sites").insert(payload)
        : await supabase.from("industry_sites").update(payload).eq("id", siteForm.id);
      if (err) throw Error(err.message);

      await supabase.from("industry_program_sites").delete().eq("site_id", id);
      if (siteForm.programIds.length > 0) {
        const { error: linkErr } = await supabase
          .from("industry_program_sites")
          .insert(
            siteForm.programIds.map((pid, idx) => ({
              program_id: pid,
              site_id: id,
              sort_order: idx + 1,
            })),
          );
        if (linkErr) throw Error(linkErr.message);
      }
      await load();
      setSiteForm((f) => ({ ...f, isNew: false, id }));
      setMedia((m) => ({ ...m, mediaId }));
      onSaved(`Instansi ${payload.name} disimpan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan instansi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cms-form" style={{ gap: 24 }}>
      {error && <div className="cms-alert error">{error}</div>}
      <div className="cms-layout">
        <div className="cms-card">
          <div className="cms-actions" style={{ marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Jurusan ({programs.length})</h3>
            <button type="button" className="cms-btn ghost" data-discards-form onClick={resetProgram}>
              <Plus size={15} /> Baru
            </button>
          </div>
          <div className="cms-list">
            {programs.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`cms-list-item ${!progForm.isNew && progForm.id === p.id ? "active" : ""}`}
                onClick={() =>
                  setProgForm({
                    isNew: false,
                    id: p.id,
                    name: p.name,
                    description: p.description ?? "",
                    sort_order: String(p.sort_order),
                    is_published: p.is_published,
                  })
                }
              >
                <div>
                  <h4>{p.name}</h4>
                  <p>{p.id}</p>
                </div>
                <span className={`cms-badge ${p.is_published ? "" : "draft"}`}>
                  {p.is_published ? "Publish" : "Draft"}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="cms-card">
          <h3>{progForm.isNew ? "Tambah Jurusan" : `Edit: ${progForm.name}`}</h3>
          <form className="cms-form" onSubmit={saveProgram}>
            <label className="cms-field">
              Nama Jurusan
              <input
                value={progForm.name}
                onChange={(e) =>
                  setProgForm({ ...progForm, name: e.target.value })
                }
                required
              />
            </label>
            <label className="cms-field">
              Fokus Studi
              <textarea
                value={progForm.description}
                onChange={(e) =>
                  setProgForm({ ...progForm, description: e.target.value })
                }
              />
            </label>
            <label className="cms-checkbox">
              <input
                type="checkbox"
                checked={progForm.is_published}
                onChange={(e) =>
                  setProgForm({ ...progForm, is_published: e.target.checked })
                }
              />
              Publish
            </label>
            <div className="cms-actions">
              <button className="cms-btn primary" disabled={busy}>
                <Save size={15} /> Simpan Jurusan
              </button>
              {!progForm.isNew && (
                <button
                  type="button"
                  className="cms-btn danger"
                  onClick={async () => {
                    if (!confirm(`Hapus jurusan ${progForm.name}?`)) return;
                    const { error: err } = await supabase
                      .from("industry_programs")
                      .delete()
                      .eq("id", progForm.id);
                    if (err) return setError(err.message);
                    await load();
                    resetProgram();
                    onSaved("Jurusan dihapus.");
                  }}
                >
                  <Trash2 size={15} /> Hapus
                </button>
              )}
            </div>
          </form>
        </div>
      </div>

      <div className="cms-layout">
        <div className="cms-card">
          <div className="cms-actions" style={{ marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Perusahaan & Instansi ({sites.length})</h3>
            <button type="button" className="cms-btn ghost" data-discards-form onClick={resetSite}>
              <Plus size={15} /> Instansi Baru
            </button>
          </div>
          <div className="cms-list">
            {sites.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`cms-list-item ${!siteForm.isNew && siteForm.id === s.id ? "active" : ""}`}
                onClick={() => editSite(s)}
              >
                <div>
                  <h4>{s.name}</h4>
                  <p>{s.location_address}</p>
                </div>
                <span className={`cms-badge ${s.is_published ? "" : "draft"}`}>
                  {s.is_published ? "Publish" : "Draft"}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="cms-card">
          <h3>
            {siteForm.isNew ? "Tambah Instansi" : `Edit Instansi: ${siteForm.name}`}
          </h3>
          <form className="cms-form" onSubmit={saveSite}>
            <label className="cms-field">
              Nama Perusahaan / Instansi
              <input
                value={siteForm.name}
                onChange={(e) =>
                  setSiteForm({ ...siteForm, name: e.target.value })
                }
                required
              />
            </label>
            <label className="cms-field">
              Alamat Lokasi
              <input
                value={siteForm.location_address}
                onChange={(e) =>
                  setSiteForm({ ...siteForm, location_address: e.target.value })
                }
                required
              />
            </label>
            <div className="cms-form-row">
              <label className="cms-field">
                Sumber Resmi (URL)
                <input
                  value={siteForm.official_source_url}
                  onChange={(e) =>
                    setSiteForm({
                      ...siteForm,
                      official_source_url: e.target.value,
                    })
                  }
                />
              </label>
              <label className="cms-field">
                Query Google Maps
                <input
                  value={siteForm.map_query}
                  onChange={(e) =>
                    setSiteForm({ ...siteForm, map_query: e.target.value })
                  }
                />
              </label>
            </div>
            <label className="cms-field">
              Catatan Tambahan
              <textarea
                value={siteForm.note}
                onChange={(e) =>
                  setSiteForm({ ...siteForm, note: e.target.value })
                }
              />
            </label>
            <div className="cms-subbox">
              <strong>Relevan untuk Jurusan:</strong>
              <div className="cms-chip-grid">
                {programs.map((p) => (
                  <label key={p.id} className="cms-checkbox">
                    <input
                      type="checkbox"
                      checked={siteForm.programIds.includes(p.id)}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...siteForm.programIds, p.id]
                          : siteForm.programIds.filter((x) => x !== p.id);
                        setSiteForm({ ...siteForm, programIds: next });
                      }}
                    />
                    {p.name}
                  </label>
                ))}
              </div>
            </div>
            <MediaField
              label="Foto Instansi"
              folder="industry"
              value={media}
              onChange={setMedia}
            />
            <label className="cms-checkbox">
              <input
                type="checkbox"
                checked={siteForm.is_published}
                onChange={(e) =>
                  setSiteForm({ ...siteForm, is_published: e.target.checked })
                }
              />
              Publish
            </label>
            <div className="cms-actions">
              <button className="cms-btn primary" disabled={busy}>
                <Save size={15} /> Simpan Instansi
              </button>
              {!siteForm.isNew && (
                <button
                  type="button"
                  className="cms-btn danger"
                  onClick={async () => {
                    if (!confirm(`Hapus instansi ${siteForm.name}?`)) return;
                    const { error: err } = await supabase
                      .from("industry_sites")
                      .delete()
                      .eq("id", siteForm.id);
                    if (err) return setError(err.message);
                    await load();
                    resetSite();
                    onSaved("Instansi dihapus.");
                  }}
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

interface TestimonialMediaRow {
  id: string;
  testimonial_id: string;
  media_type: "image" | "video";
  url: string;
  caption: string | null;
  sort_order: number;
}

interface TestimonialRow {
  id: string;
  name: string;
  quote: string;
  trip_label: string;
  source_label: string | null;
  source_url: string | null;
  rating: number;
  is_demo: boolean;
  is_published: boolean;
  sort_order: number;
  media?: TestimonialMediaRow[];
}

export function ReviewsGalleryTab({
  onSaved,
}: {
  onSaved: (msg: string) => void;
}) {
  const supabase = getSupabaseClient();
  const [testimonials, setTestimonials] = useState<TestimonialRow[]>([]);
  const [gallery, setGallery] = useState<
    Array<{
      id: string;
      region_id: string | null;
      title: string;
      caption: string | null;
      is_published: boolean;
      sort_order: number;
      media_id: string;
      media?: { id: string; url: string; alt_text: string } | null;
    }>
  >([]);
  const [pdfs, setPdfs] = useState<
    Array<{
      id: string;
      category: "nature" | "industry";
      title: string;
      file_url: string;
      version: string;
      is_published: boolean;
    }>
  >([]);
  const [error, setError] = useState("");
  const [uploadingTm, setUploadingTm] = useState(false);

  const [tForm, setTForm] = useState({
    isNew: true,
    id: "",
    name: "",
    quote: "",
    trip_label: "",
    source_label: "",
    source_url: "",
    rating: "5",
    is_demo: false,
    is_published: true,
  });
  const [tmType, setTmType] = useState<"image" | "video">("image");
  const [tmUrl, setTmUrl] = useState("");
  const [tmCaption, setTmCaption] = useState("");
  const [gTitle, setGTitle] = useState("");
  const [gRegion, setGRegion] = useState("jawa");
  const [gMedia, setGMedia] = useState<MediaFormState>(emptyMediaState());

  async function load() {
    const [tRes, gRes, pRes] = await Promise.all([
      supabase
        .from("testimonials")
        .select("*, media:testimonial_media(*)")
        .order("sort_order"),
      supabase
        .from("documentation_gallery")
        .select("*, media:media_assets(id, url, alt_text)")
        .order("sort_order"),
      supabase.from("catalog_pdfs").select("*"),
    ]);
    if (tRes.error) return setError(tRes.error.message);
    if (gRes.error) return setError(gRes.error.message);
    if (pRes.error) return setError(pRes.error.message);
    setTestimonials((tRes.data as TestimonialRow[]) ?? []);
    setGallery((gRes.data as typeof gallery) ?? []);
    setPdfs(pRes.data ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  function resetTestimonial() {
    setTForm({
      isNew: true,
      id: "",
      name: "",
      quote: "",
      trip_label: "",
      source_label: "",
      source_url: "",
      rating: "5",
      is_demo: false,
      is_published: true,
    });
    setTmUrl("");
    setTmCaption("");
  }

  async function saveTestimonial(e: FormEvent) {
    e.preventDefault();
    setError("");
    const id = (tForm.id || slugifyId(`${tForm.name}-${Date.now()}`)).trim();
    const payload = {
      id,
      name: tForm.name.trim(),
      quote: tForm.quote.trim(),
      trip_label: tForm.trip_label.trim(),
      source_label: tForm.source_label.trim() || null,
      source_url: tForm.source_url.trim() || null,
      rating: Number(tForm.rating) || 5,
      is_demo: tForm.is_demo,
      is_published: tForm.is_published,
      sort_order: tForm.isNew
        ? testimonials.length + 1
        : (testimonials.find((t) => t.id === id)?.sort_order ??
          testimonials.length + 1),
    };
    const { error: err } = tForm.isNew
      ? await supabase.from("testimonials").insert(payload)
      : await supabase.from("testimonials").update(payload).eq("id", tForm.id);
    if (err) return setError(err.message);
    setTForm({ ...tForm, isNew: false, id });
    await load();
    onSaved("Testimoni disimpan. Kamu bisa langsung tambah foto/video di bawah.");
  }

  async function handleTestimonialMediaUpload(file: File | undefined) {
    if (!file || tForm.isNew) return;
    setUploadingTm(true);
    setError("");
    try {
      const detectedType: "image" | "video" = file.type.startsWith("video/")
        ? "video"
        : "image";
      const { publicUrl } = await uploadToStorage(file, "testimonials");
      const current = testimonials.find((t) => t.id === tForm.id);
      const { error: err } = await supabase.from("testimonial_media").insert({
        testimonial_id: tForm.id,
        media_type: detectedType,
        url: publicUrl,
        caption: tmCaption.trim() || null,
        sort_order: (current?.media?.length ?? 0) + 1,
      });
      if (err) throw Error(err.message);
      setTmCaption("");
      await load();
      onSaved(
        `${detectedType === "video" ? "Video" : "Foto"} testimoni diunggah.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload gagal.");
    } finally {
      setUploadingTm(false);
    }
  }

  async function addTestimonialMediaUrl() {
    if (tForm.isNew || !tmUrl.trim()) return;
    setError("");
    const current = testimonials.find((t) => t.id === tForm.id);
    const { error: err } = await supabase.from("testimonial_media").insert({
      testimonial_id: tForm.id,
      media_type: tmType,
      url: tmUrl.trim(),
      caption: tmCaption.trim() || null,
      sort_order: (current?.media?.length ?? 0) + 1,
    });
    if (err) return setError(err.message);
    setTmUrl("");
    setTmCaption("");
    await load();
    onSaved("Media testimoni ditambahkan.");
  }

  async function addGalleryItem(e: FormEvent) {
    e.preventDefault();
    if (!gMedia.url.trim()) return setError("Isi URL atau upload foto dulu.");
    try {
      const mediaId = await upsertMediaAsset({
        url: gMedia.url,
        altText: gMedia.altText || gTitle,
        caption: gMedia.caption,
        title: gMedia.title,
        author: gMedia.author,
        sourceUrl: gMedia.sourceUrl,
        license: gMedia.license,
        licenseUrl: gMedia.licenseUrl,
        storageBucket: gMedia.storageBucket,
        storagePath: gMedia.storagePath,
      });
      const { error: err } = await supabase
        .from("documentation_gallery")
        .insert({
          region_id: gRegion || null,
          media_id: mediaId,
          title: gTitle.trim(),
          caption: gMedia.caption.trim() || null,
          is_published: true,
          sort_order: gallery.length + 1,
        });
      if (err) throw Error(err.message);
      setGTitle("");
      setGMedia(emptyMediaState());
      await load();
      onSaved("Foto dokumentasi ditambahkan.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menambah galeri.");
    }
  }

  async function savePdf(pdf: (typeof pdfs)[number]) {
    const { error: err } = await supabase
      .from("catalog_pdfs")
      .update({
        title: pdf.title,
        file_url: pdf.file_url,
        version: pdf.version,
        is_published: pdf.is_published,
      })
      .eq("id", pdf.id);
    if (err) return setError(err.message);
    onSaved(`Katalog PDF ${pdf.title} diperbarui.`);
  }

  return (
    <div className="cms-form" style={{ gap: 24 }}>
      {error && <div className="cms-alert error">{error}</div>}
      <div className="cms-layout">
        <div className="cms-card">
          <div className="cms-actions" style={{ marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Testimoni ({testimonials.length})</h3>
            <button
              type="button"
              className="cms-btn ghost"
              data-discards-form
              onClick={resetTestimonial}
            >
              <Plus size={15} /> Baru
            </button>
          </div>
          <div className="cms-list">
            {testimonials.map((t) => (
              <div
                key={t.id}
                className={`cms-list-item ${!tForm.isNew && tForm.id === t.id ? "active" : ""}`}
              >
                <button
                  type="button"
                  style={{ textAlign: "left", flex: 1 }}
                  onClick={() =>
                    setTForm({
                      isNew: false,
                      id: t.id,
                      name: t.name,
                      quote: t.quote,
                      trip_label: t.trip_label,
                      source_label: t.source_label ?? "",
                      source_url: t.source_url ?? "",
                      rating: String(t.rating),
                      is_demo: t.is_demo,
                      is_published: t.is_published,
                    })
                  }
                >
                  <h4>
                    {t.name} ({t.rating}★) · {t.media?.length ?? 0} media
                  </h4>
                  <p>{t.quote}</p>
                </button>
                <button
                  type="button"
                  className="cms-btn danger"
                  onClick={async () => {
                    await supabase.from("testimonials").delete().eq("id", t.id);
                    if (tForm.id === t.id) resetTestimonial();
                    await load();
                    onSaved("Testimoni dihapus.");
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
        <div className="cms-card">
          <h3>{tForm.isNew ? "Tambah Testimoni" : `Edit: ${tForm.name}`}</h3>
          <form className="cms-form" onSubmit={saveTestimonial}>
            <div className="cms-form-row">
              <label className="cms-field">
                Nama Pelanggan
                <input
                  value={tForm.name}
                  onChange={(e) => setTForm({ ...tForm, name: e.target.value })}
                  required
                />
              </label>
              <label className="cms-field">
                Rating (1–5)
                <input
                  type="number"
                  min="1"
                  max="5"
                  value={tForm.rating}
                  onChange={(e) =>
                    setTForm({ ...tForm, rating: e.target.value })
                  }
                  required
                />
              </label>
            </div>
            <label className="cms-field">
              Perjalanan / Paket
              <input
                value={tForm.trip_label}
                onChange={(e) =>
                  setTForm({ ...tForm, trip_label: e.target.value })
                }
                required
              />
            </label>
            <div className="cms-form-row">
              <label className="cms-field">
                Sumber Testimoni (opsional)
                <input
                  value={tForm.source_label}
                  onChange={(e) =>
                    setTForm({ ...tForm, source_label: e.target.value })
                  }
                  placeholder="Misal: Komentar Instagram @meputrip.travel"
                />
              </label>
              <label className="cms-field">
                Link Sumber (opsional)
                <input
                  value={tForm.source_url}
                  onChange={(e) =>
                    setTForm({ ...tForm, source_url: e.target.value })
                  }
                  placeholder="https://www.instagram.com/..."
                />
              </label>
            </div>
            <label className="cms-field">
              Ulasan
              <textarea
                value={tForm.quote}
                onChange={(e) => setTForm({ ...tForm, quote: e.target.value })}
                required
              />
            </label>
            <div className="cms-form-row">
              <label className="cms-checkbox">
                <input
                  type="checkbox"
                  checked={tForm.is_published}
                  onChange={(e) =>
                    setTForm({ ...tForm, is_published: e.target.checked })
                  }
                />
                Publish
              </label>
              <label className="cms-checkbox">
                <input
                  type="checkbox"
                  checked={tForm.is_demo}
                  onChange={(e) =>
                    setTForm({ ...tForm, is_demo: e.target.checked })
                  }
                />
                Tandai sebagai Demo
              </label>
            </div>
            <button className="cms-btn primary">
              <Save size={15} /> Simpan Testimoni
            </button>
          </form>

          {!tForm.isNew && (
            <div className="cms-subbox" style={{ marginTop: 18 }}>
              <div className="cms-actions">
                <strong>Foto &amp; Video Testimoni</strong>
                <label className="cms-btn ghost" style={{ cursor: "pointer" }}>
                  <Upload size={15} />
                  {uploadingTm
                    ? "Mengunggah..."
                    : "Upload Foto / Video (Storage)"}
                  <input
                    type="file"
                    accept="image/*,video/*"
                    hidden
                    disabled={uploadingTm}
                    onChange={(e) =>
                      handleTestimonialMediaUpload(e.target.files?.[0])
                    }
                  />
                </label>
              </div>
              {(
                testimonials.find((t) => t.id === tForm.id)?.media ?? []
              )
                .slice()
                .sort((a, b) => a.sort_order - b.sort_order)
                .map((m) => (
                  <div key={m.id} className="cms-list-item">
                    <div style={{ flex: 1 }}>
                      {m.media_type === "video" ? (
                        <video
                          src={assetUrl(m.url)}
                          controls
                          style={{
                            width: "100%",
                            maxHeight: 150,
                            borderRadius: 8,
                            background: "#111511",
                          }}
                        />
                      ) : (
                        <img
                          className="cms-preview-img"
                          src={assetUrl(m.url)}
                          alt={m.caption || "Foto testimoni"}
                        />
                      )}
                      <p style={{ marginTop: 6 }}>
                        [{m.media_type.toUpperCase()}] {m.caption || m.url}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="cms-btn danger"
                      onClick={async () => {
                        const { error: err } = await supabase
                          .from("testimonial_media")
                          .delete()
                          .eq("id", m.id);
                        if (err) return setError(err.message);
                        await load();
                        onSaved("Media testimoni dihapus.");
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              <div className="cms-form-row">
                <select
                  value={tmType}
                  onChange={(e) =>
                    setTmType(e.target.value as "image" | "video")
                  }
                >
                  <option value="image">Foto (URL)</option>
                  <option value="video">Video (MP4 / YouTube URL)</option>
                </select>
                <input
                  value={tmCaption}
                  onChange={(e) => setTmCaption(e.target.value)}
                  placeholder="Caption opsional"
                />
              </div>
              <div className="cms-form-row">
                <input
                  value={tmUrl}
                  onChange={(e) => setTmUrl(e.target.value)}
                  placeholder="https://... (foto, mp4, atau link YouTube)"
                />
                <button
                  type="button"
                  className="cms-btn olive"
                  onClick={addTestimonialMediaUrl}
                >
                  <Plus size={14} /> Tambah URL Media
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="cms-layout">
        <div className="cms-card">
          <h3>Galeri Dokumentasi ({gallery.length})</h3>
          <div className="cms-list">
            {gallery.map((g) => (
              <div key={g.id} className="cms-list-item">
                <div>
                  <h4>{g.title}</h4>
                  <p>
                    {g.region_id || "-"} ·{" "}
                    {g.is_published ? "Publish" : "Draft"}
                  </p>
                </div>
                <div className="cms-topbar-actions">
                  <button
                    type="button"
                    className="cms-btn ghost"
                    onClick={async () => {
                      const { error: err } = await supabase
                        .from("documentation_gallery")
                        .update({ is_published: !g.is_published })
                        .eq("id", g.id);
                      if (err) return setError(err.message);
                      await load();
                      onSaved(
                        `${g.title} ${!g.is_published ? "dipublish" : "disembunyikan"}.`,
                      );
                    }}
                  >
                    {g.is_published ? "Sembunyikan" : "Publish"}
                  </button>
                  <button
                    type="button"
                    className="cms-btn danger"
                    onClick={async () => {
                      await supabase
                        .from("documentation_gallery")
                        .delete()
                        .eq("id", g.id);
                      await load();
                      onSaved("Foto galeri dihapus.");
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="cms-card">
          <h3>Tambah Foto Dokumentasi</h3>
          <form className="cms-form" onSubmit={addGalleryItem}>
            <div className="cms-form-row">
              <label className="cms-field">
                Judul Foto
                <input
                  value={gTitle}
                  onChange={(e) => setGTitle(e.target.value)}
                  required
                />
              </label>
              <label className="cms-field">
                Wilayah
                <select
                  value={gRegion}
                  onChange={(e) => setGRegion(e.target.value)}
                >
                  <option value="sumatra">Sumatra</option>
                  <option value="jawa">Jawa</option>
                  <option value="kalimantan">Kalimantan</option>
                  <option value="sulawesi">Sulawesi</option>
                  <option value="bali">Bali</option>
                  <option value="nusa-tenggara">Nusa Tenggara</option>
                  <option value="maluku">Maluku</option>
                  <option value="papua">Papua</option>
                </select>
              </label>
            </div>
            <MediaField
              label="Upload / URL Foto"
              folder="gallery"
              value={gMedia}
              onChange={setGMedia}
            />
            <button className="cms-btn primary">
              <Plus size={15} /> Tambah ke Galeri
            </button>
          </form>
        </div>
      </div>

      <div className="cms-card">
        <h3>Katalog PDF</h3>
        <div className="cms-form">
          {pdfs.map((pdf) => (
            <div key={pdf.id} className="cms-subbox">
              <div className="cms-form-row">
                <label className="cms-field">
                  Judul ({pdf.id})
                  <input
                    value={pdf.title}
                    onChange={(e) =>
                      setPdfs(
                        pdfs.map((x) =>
                          x.id === pdf.id ? { ...x, title: e.target.value } : x,
                        ),
                      )
                    }
                  />
                </label>
                <label className="cms-field">
                  URL File PDF
                  <input
                    value={pdf.file_url}
                    onChange={(e) =>
                      setPdfs(
                        pdfs.map((x) =>
                          x.id === pdf.id
                            ? { ...x, file_url: e.target.value }
                            : x,
                        ),
                      )
                    }
                  />
                </label>
                <label className="cms-field">
                  Versi
                  <input
                    value={pdf.version}
                    onChange={(e) =>
                      setPdfs(
                        pdfs.map((x) =>
                          x.id === pdf.id
                            ? { ...x, version: e.target.value }
                            : x,
                        ),
                      )
                    }
                  />
                </label>
              </div>
              <div>
                <button
                  type="button"
                  className="cms-btn primary"
                  onClick={() => savePdf(pdf)}
                >
                  <Save size={14} /> Simpan PDF
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface LegalDocRow {
  id: string;
  title: string;
  document_number: string | null;
  status: string;
  url: string;
  file_type: "pdf" | "image" | "link";
  is_published: boolean;
  sort_order: number;
}

export function CompanySettingsTab({
  onSaved,
}: {
  onSaved: (msg: string) => void;
}) {
  const supabase = getSupabaseClient();
  const [company, setCompany] = useState({
    name: "",
    story: "",
    vision: "",
    mission: "",
  });
  const [contact, setContact] = useState({
    whatsapp: "",
    email: "",
    phone: "",
    address: "",
    instagram: "",
    hours: "",
  });
  const [legals, setLegals] = useState<LegalDocRow[]>([]);
  const [newLegal, setNewLegal] = useState({
    title: "",
    document_number: "",
    status: "Dokumen terverifikasi",
    url: "",
    file_type: "pdf" as "pdf" | "image" | "link",
  });
  const [uploadingLegalId, setUploadingLegalId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function load() {
    const [coRes, ctRes, lgRes] = await Promise.all([
      supabase.from("company_profile").select("*").maybeSingle(),
      supabase.from("contact_settings").select("*").maybeSingle(),
      supabase.from("legal_documents").select("*").order("sort_order"),
    ]);
    if (coRes.error) return setError(coRes.error.message);
    if (ctRes.error) return setError(ctRes.error.message);
    if (lgRes.error) return setError(lgRes.error.message);
    if (coRes.data) setCompany(coRes.data);
    if (ctRes.data) setContact(ctRes.data);
    setLegals((lgRes.data as LegalDocRow[]) ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleLegalUpload(
    targetId: string | "new",
    file: File | undefined,
  ) {
    if (!file) return;
    setUploadingLegalId(targetId);
    setError("");
    try {
      const { publicUrl } = await uploadToStorage(file, "legal");
      const isPdf =
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf");
      const fileType: "pdf" | "image" = isPdf ? "pdf" : "image";
      if (targetId === "new") {
        setNewLegal((prev) => ({ ...prev, url: publicUrl, file_type: fileType }));
      } else {
        setLegals((prev) =>
          prev.map((doc) =>
            doc.id === targetId
              ? { ...doc, url: publicUrl, file_type: fileType }
              : doc,
          ),
        );
      }
      onSaved("File legalitas berhasil diunggah. Klik Simpan Dokumen untuk menerapkan.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload legalitas gagal.");
    } finally {
      setUploadingLegalId(null);
    }
  }

  async function addLegalDocument(e: FormEvent) {
    e.preventDefault();
    setError("");
    const id = slugifyId(`${newLegal.title}-${Date.now()}`);
    const { error: err } = await supabase.from("legal_documents").insert({
      id,
      title: newLegal.title.trim(),
      document_number: newLegal.document_number.trim() || null,
      status: newLegal.status.trim(),
      url: newLegal.url.trim(),
      file_type: newLegal.file_type,
      is_published: true,
      sort_order: legals.length + 1,
    });
    if (err) return setError(err.message);
    setNewLegal({
      title: "",
      document_number: "",
      status: "Dokumen terverifikasi",
      url: "",
      file_type: "pdf",
    });
    await load();
    onSaved("Dokumen legalitas baru ditambahkan.");
  }

  async function saveCompany(e: FormEvent) {
    e.preventDefault();
    const { error: err } = await supabase
      .from("company_profile")
      .upsert({ id: true, ...company });
    if (err) return setError(err.message);
    onSaved("Profil perusahaan disimpan.");
  }

  async function saveContact(e: FormEvent) {
    e.preventDefault();
    const { error: err } = await supabase
      .from("contact_settings")
      .upsert({ id: true, ...contact });
    if (err) return setError(err.message);
    onSaved("Pengaturan kontak disimpan.");
  }

  return (
    <div className="cms-form" style={{ gap: 24 }}>
      {error && <div className="cms-alert error">{error}</div>}
      <div className="cms-layout">
        <div className="cms-card">
          <h3>Profil Perusahaan</h3>
          <form className="cms-form" onSubmit={saveCompany}>
            <label className="cms-field">
              Nama Brand
              <input
                value={company.name}
                onChange={(e) =>
                  setCompany({ ...company, name: e.target.value })
                }
                required
              />
            </label>
            <label className="cms-field">
              Cerita / Tentang Kami
              <textarea
                value={company.story}
                onChange={(e) =>
                  setCompany({ ...company, story: e.target.value })
                }
                required
              />
            </label>
            <label className="cms-field">
              Visi
              <textarea
                value={company.vision}
                onChange={(e) =>
                  setCompany({ ...company, vision: e.target.value })
                }
                required
              />
            </label>
            <label className="cms-field">
              Misi
              <textarea
                value={company.mission}
                onChange={(e) =>
                  setCompany({ ...company, mission: e.target.value })
                }
                required
              />
            </label>
            <button className="cms-btn primary">
              <Save size={15} /> Simpan Profil
            </button>
          </form>
        </div>

        <div className="cms-card">
          <h3>Kontak Resmi</h3>
          <form className="cms-form" onSubmit={saveContact}>
            <div className="cms-form-row">
              <label className="cms-field">
                WhatsApp (format 628xxx tanpa +)
                <input
                  value={contact.whatsapp}
                  onChange={(e) =>
                    setContact({ ...contact, whatsapp: e.target.value })
                  }
                  placeholder="6281234567890"
                />
              </label>
              <label className="cms-field">
                Telepon
                <input
                  value={contact.phone}
                  onChange={(e) =>
                    setContact({ ...contact, phone: e.target.value })
                  }
                />
              </label>
            </div>
            <div className="cms-form-row">
              <label className="cms-field">
                Email
                <input
                  type="email"
                  value={contact.email}
                  onChange={(e) =>
                    setContact({ ...contact, email: e.target.value })
                  }
                />
              </label>
              <label className="cms-field">
                Instagram (username atau URL)
                <input
                  value={contact.instagram}
                  onChange={(e) =>
                    setContact({ ...contact, instagram: e.target.value })
                  }
                />
              </label>
            </div>
            <label className="cms-field">
              Alamat Kantor
              <textarea
                value={contact.address}
                onChange={(e) =>
                  setContact({ ...contact, address: e.target.value })
                }
              />
            </label>
            <label className="cms-field">
              Jam Operasional
              <input
                value={contact.hours}
                onChange={(e) =>
                  setContact({ ...contact, hours: e.target.value })
                }
              />
            </label>
            <button className="cms-btn primary">
              <Save size={15} /> Simpan Kontak
            </button>
          </form>
        </div>
      </div>

      <div className="cms-card">
        <h3>Dokumen Legalitas (Upload PDF / Foto Surat)</h3>
        <div className="cms-form">
          {legals.map((doc) => (
            <div key={doc.id} className="cms-subbox">
              <div className="cms-actions">
                <strong>
                  {doc.title} <small>({doc.id})</small>
                </strong>
                <div className="cms-topbar-actions">
                  <label className="cms-btn ghost" style={{ cursor: "pointer" }}>
                    <Upload size={14} />
                    {uploadingLegalId === doc.id
                      ? "Mengunggah..."
                      : "Upload PDF / Foto"}
                    <input
                      type="file"
                      accept="application/pdf,image/*"
                      hidden
                      disabled={uploadingLegalId === doc.id}
                      onChange={(e) =>
                        handleLegalUpload(doc.id, e.target.files?.[0])
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="cms-btn danger"
                    onClick={async () => {
                      if (!confirm(`Hapus dokumen ${doc.title}?`)) return;
                      const { error: err } = await supabase
                        .from("legal_documents")
                        .delete()
                        .eq("id", doc.id);
                      if (err) return setError(err.message);
                      await load();
                      onSaved(`Dokumen ${doc.title} dihapus.`);
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              {doc.url && doc.file_type === "image" && (
                <img
                  className="cms-preview-img"
                  src={assetUrl(doc.url)}
                  alt={doc.title}
                />
              )}
              <div className="cms-form-row">
                <label className="cms-field">
                  Judul Dokumen
                  <input
                    value={doc.title}
                    onChange={(e) =>
                      setLegals(
                        legals.map((x) =>
                          x.id === doc.id ? { ...x, title: e.target.value } : x,
                        ),
                      )
                    }
                  />
                </label>
                <label className="cms-field">
                  Nomor Dokumen (opsional)
                  <input
                    value={doc.document_number ?? ""}
                    onChange={(e) =>
                      setLegals(
                        legals.map((x) =>
                          x.id === doc.id
                            ? { ...x, document_number: e.target.value }
                            : x,
                        ),
                      )
                    }
                    placeholder="No. AHU / NIB / SIUP"
                  />
                </label>
                <label className="cms-field">
                  Jenis File
                  <select
                    value={doc.file_type || "pdf"}
                    onChange={(e) =>
                      setLegals(
                        legals.map((x) =>
                          x.id === doc.id
                            ? {
                                ...x,
                                file_type: e.target.value as
                                  | "pdf"
                                  | "image"
                                  | "link",
                              }
                            : x,
                        ),
                      )
                    }
                  >
                    <option value="pdf">File PDF</option>
                    <option value="image">Foto Surat</option>
                    <option value="link">Link Eksternal</option>
                  </select>
                </label>
              </div>
              <div className="cms-form-row">
                <label className="cms-field">
                  Status / Keterangan
                  <input
                    value={doc.status}
                    onChange={(e) =>
                      setLegals(
                        legals.map((x) =>
                          x.id === doc.id
                            ? { ...x, status: e.target.value }
                            : x,
                        ),
                      )
                    }
                  />
                </label>
                <label className="cms-field">
                  URL Dokumen / Hasil Upload
                  <input
                    value={doc.url}
                    onChange={(e) =>
                      setLegals(
                        legals.map((x) =>
                          x.id === doc.id ? { ...x, url: e.target.value } : x,
                        ),
                      )
                    }
                  />
                </label>
              </div>
              <div className="cms-actions">
                <label className="cms-checkbox">
                  <input
                    type="checkbox"
                    checked={doc.is_published}
                    onChange={(e) =>
                      setLegals(
                        legals.map((x) =>
                          x.id === doc.id
                            ? { ...x, is_published: e.target.checked }
                            : x,
                        ),
                      )
                    }
                  />
                  Tampilkan di web
                </label>
                <button
                  type="button"
                  className="cms-btn primary"
                  onClick={async () => {
                    const { error: err } = await supabase
                      .from("legal_documents")
                      .update({
                        title: doc.title,
                        document_number: doc.document_number?.trim() || null,
                        status: doc.status,
                        url: doc.url,
                        file_type: doc.file_type || "pdf",
                        is_published: doc.is_published,
                      })
                      .eq("id", doc.id);
                    if (err) return setError(err.message);
                    onSaved(`Legalitas ${doc.title} disimpan.`);
                  }}
                >
                  <Save size={14} /> Simpan Dokumen
                </button>
              </div>
            </div>
          ))}

          <form className="cms-subbox" onSubmit={addLegalDocument}>
            <div className="cms-actions">
              <strong>Tambah Dokumen Legalitas Baru</strong>
              <label className="cms-btn ghost" style={{ cursor: "pointer" }}>
                <Upload size={14} />
                {uploadingLegalId === "new"
                  ? "Mengunggah..."
                  : "Upload PDF / Foto"}
                <input
                  type="file"
                  accept="application/pdf,image/*"
                  hidden
                  disabled={uploadingLegalId === "new"}
                  onChange={(e) =>
                    handleLegalUpload("new", e.target.files?.[0])
                  }
                />
              </label>
            </div>
            <div className="cms-form-row">
              <label className="cms-field">
                Judul Dokumen Baru
                <input
                  value={newLegal.title}
                  onChange={(e) =>
                    setNewLegal({ ...newLegal, title: e.target.value })
                  }
                  placeholder="Misal: NIB / Akta Pendirian / TDUP"
                  required
                />
              </label>
              <label className="cms-field">
                Nomor Dokumen
                <input
                  value={newLegal.document_number}
                  onChange={(e) =>
                    setNewLegal({
                      ...newLegal,
                      document_number: e.target.value,
                    })
                  }
                />
              </label>
              <label className="cms-field">
                Jenis File
                <select
                  value={newLegal.file_type}
                  onChange={(e) =>
                    setNewLegal({
                      ...newLegal,
                      file_type: e.target.value as "pdf" | "image" | "link",
                    })
                  }
                >
                  <option value="pdf">File PDF</option>
                  <option value="image">Foto Surat</option>
                  <option value="link">Link Eksternal</option>
                </select>
              </label>
            </div>
            <div className="cms-form-row">
              <label className="cms-field">
                Status / Keterangan
                <input
                  value={newLegal.status}
                  onChange={(e) =>
                    setNewLegal({ ...newLegal, status: e.target.value })
                  }
                  required
                />
              </label>
              <label className="cms-field">
                URL File (otomatis terisi setelah upload)
                <input
                  value={newLegal.url}
                  onChange={(e) =>
                    setNewLegal({ ...newLegal, url: e.target.value })
                  }
                />
              </label>
            </div>
            <div>
              <button className="cms-btn olive">
                <Plus size={14} /> Tambah Dokumen Legalitas
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
