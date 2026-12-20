import { useEffect, useState, type FormEvent } from "react";
import { Check, Copy, Globe, Save, ShieldCheck, Upload } from "lucide-react";
import { getSupabaseClient } from "../services/supabase";
import { pages, type PageId } from "../utils/navigation";
import {
  buildRobotsTxt,
  buildSitemapXml,
  DEFAULT_SEO,
  normalizeBaseUrl,
} from "../utils/seo";
import { assetUrl } from "../utils/assetUrl";
import { uploadToStorage } from "./cmsApi";
import type { SeoPageOverride, SeoSettings } from "../types/travel";

export default function SeoSettingsTab({
  onSaved,
}: {
  onSaved: (msg: string) => void;
}) {
  const supabase = getSupabaseClient();
  const [form, setForm] = useState<SeoSettings>(DEFAULT_SEO);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [tableMissing, setTableMissing] = useState(false);
  const [copiedKey, setCopiedKey] = useState<"robots" | "sitemap" | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      const { data, error: err } = await supabase
        .from("seo_settings")
        .select("*")
        .maybeSingle();
      if (!active) return;
      if (err) {
        if (/seo_settings/i.test(err.message)) {
          setTableMissing(true);
        } else {
          setError(err.message);
        }
        setLoading(false);
        return;
      }
      if (data) {
        setForm({
          siteUrl: data.site_url || DEFAULT_SEO.siteUrl,
          siteName: data.site_name || DEFAULT_SEO.siteName,
          defaultTitle: data.default_title || DEFAULT_SEO.defaultTitle,
          defaultDescription:
            data.default_description || DEFAULT_SEO.defaultDescription,
          keywords: data.keywords ?? DEFAULT_SEO.keywords,
          ogImageUrl: data.og_image_url || DEFAULT_SEO.ogImageUrl,
          twitterHandle: data.twitter_handle ?? DEFAULT_SEO.twitterHandle,
          googleSiteVerification: data.google_site_verification ?? "",
          robotsDirective:
            data.robots_directive === "noindex, nofollow"
              ? "noindex, nofollow"
              : "index, follow",
          agencyLegalName:
            data.agency_legal_name || DEFAULT_SEO.agencyLegalName,
          priceRange: data.price_range || DEFAULT_SEO.priceRange,
          areaServed: data.area_served || DEFAULT_SEO.areaServed,
          pageOverrides:
            (data.page_overrides as Record<string, SeoPageOverride>) ?? {},
        });
      }
      setLoading(false);
    }
    void load();
    return () => {
      active = false;
    };
  }, [supabase]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const { error: err } = await supabase.from("seo_settings").upsert({
      id: true,
      site_url: normalizeBaseUrl(form.siteUrl),
      site_name: form.siteName.trim(),
      default_title: form.defaultTitle.trim(),
      default_description: form.defaultDescription.trim(),
      keywords: form.keywords.trim(),
      og_image_url: form.ogImageUrl.trim() || "/images/bromo.jpg",
      twitter_handle: form.twitterHandle.trim(),
      google_site_verification: form.googleSiteVerification.trim(),
      robots_directive: form.robotsDirective,
      agency_legal_name: form.agencyLegalName.trim(),
      price_range: form.priceRange.trim(),
      area_served: form.areaServed.trim(),
      page_overrides: form.pageOverrides,
    });
    setSaving(false);
    if (err) return setError(err.message);
    onSaved("Pengaturan Google SEO & Structured Data disimpan.");
  }

  async function handleOgUpload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const { publicUrl } = await uploadToStorage(file, "seo");
      setForm((prev) => ({ ...prev, ogImageUrl: publicUrl }));
      onSaved("Gambar OG berhasil diunggah. Klik Simpan Pengaturan SEO.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload gagal.");
    } finally {
      setUploading(false);
    }
  }

  function updateOverride(
    pageId: PageId,
    field: "title" | "description",
    value: string,
  ) {
    setForm((prev) => ({
      ...prev,
      pageOverrides: {
        ...prev.pageOverrides,
        [pageId]: {
          ...prev.pageOverrides[pageId],
          [field]: value,
        },
      },
    }));
  }

  async function copyText(kind: "robots" | "sitemap", text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(kind);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setError("Gagal menyalin ke clipboard.");
    }
  }

  if (loading) {
    return (
      <div className="cms-card">
        <p>Memuat pengaturan Google SEO…</p>
      </div>
    );
  }

  const titleLen = form.defaultTitle.trim().length;
  const descLen = form.defaultDescription.trim().length;
  const robotsPreview = buildRobotsTxt(form.siteUrl);
  const sitemapPreview = buildSitemapXml(form.siteUrl);

  return (
    <div className="cms-form" style={{ gap: 24 }}>
      {tableMissing && (
        <div className="cms-alert error">
          Tabel <code>public.seo_settings</code> belum ada di Supabase. Jalankan{" "}
          <code>supabase/008_seo_settings.sql</code> di Supabase SQL Editor
          terlebih dahulu agar konfigurasi SEO bisa disimpan.
        </div>
      )}
      {error && <div className="cms-alert error">{error}</div>}

      {/* Live Google SERP Preview */}
      <div className="cms-card">
        <div className="cms-actions" style={{ marginBottom: 12 }}>
          <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
            <Globe size={18} /> Preview Hasil Pencarian Google
          </h3>
          <span className="cms-badge">
            <ShieldCheck size={13} style={{ marginRight: 4 }} /> CMS Route:
            selalu noindex, nofollow
          </span>
        </div>
        <div
          style={{
            padding: "16px 18px",
            borderRadius: 12,
            border: "1px solid #e2dfd5",
            background: "#fafaf7",
            maxWidth: 660,
          }}
        >
          <div style={{ fontSize: "0.78rem", color: "#4d5446", marginBottom: 4 }}>
            {normalizeBaseUrl(form.siteUrl)}
          </div>
          <div
            style={{
              fontSize: "1.15rem",
              color: "#1a0dab",
              fontWeight: 500,
              lineHeight: 1.3,
              marginBottom: 4,
            }}
          >
            {form.defaultTitle || DEFAULT_SEO.defaultTitle}
          </div>
          <div style={{ fontSize: "0.86rem", color: "#4d5156", lineHeight: 1.5 }}>
            {form.defaultDescription || DEFAULT_SEO.defaultDescription}
          </div>
        </div>
      </div>

      <form className="cms-form" style={{ gap: 24 }} onSubmit={save}>
        <div className="cms-layout">
          <div className="cms-card">
            <h3>Meta Tags Global, Open Graph &amp; Twitter Card</h3>
            <div className="cms-form">
              <div className="cms-form-row">
                <label className="cms-field">
                  URL Utama Website (Canonical / Domain)
                  <input
                    value={form.siteUrl}
                    onChange={(e) =>
                      setForm({ ...form, siteUrl: e.target.value })
                    }
                    placeholder="https://hmzahiqball.github.io/meputrip-new/"
                    required
                  />
                </label>
                <label className="cms-field">
                  Nama Situs (og:site_name)
                  <input
                    value={form.siteName}
                    onChange={(e) =>
                      setForm({ ...form, siteName: e.target.value })
                    }
                    required
                  />
                </label>
              </div>

              <label className="cms-field">
                Judul Default Beranda ({titleLen} karakter — ideal 50–65)
                <input
                  value={form.defaultTitle}
                  onChange={(e) =>
                    setForm({ ...form, defaultTitle: e.target.value })
                  }
                  required
                />
              </label>

              <label className="cms-field">
                Meta Description ({descLen} karakter — ideal 135–160)
                <textarea
                  value={form.defaultDescription}
                  onChange={(e) =>
                    setForm({ ...form, defaultDescription: e.target.value })
                  }
                  required
                />
              </label>

              <label className="cms-field">
                Kata Kunci (Keywords, pisahkan koma)
                <input
                  value={form.keywords}
                  onChange={(e) =>
                    setForm({ ...form, keywords: e.target.value })
                  }
                />
              </label>

              <div className="cms-subbox">
                <div className="cms-actions">
                  <strong>Gambar Share Sosial Media (OG / Twitter Image)</strong>
                  <label className="cms-btn ghost" style={{ cursor: "pointer" }}>
                    <Upload size={14} />
                    {uploading ? "Mengunggah..." : "Upload (Rekomendasi 1200×630)"}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      disabled={uploading}
                      onChange={(e) => handleOgUpload(e.target.files?.[0])}
                    />
                  </label>
                </div>
                {form.ogImageUrl && (
                  <img
                    className="cms-preview-img"
                    src={assetUrl(form.ogImageUrl)}
                    alt="Preview Open Graph"
                  />
                )}
                <input
                  value={form.ogImageUrl}
                  onChange={(e) =>
                    setForm({ ...form, ogImageUrl: e.target.value })
                  }
                  placeholder="https://... atau /images/bromo.jpg"
                />
              </div>
            </div>
          </div>

          <div className="cms-card">
            <h3>Google Search Console &amp; JSON-LD TravelAgency</h3>
            <div className="cms-form">
              <label className="cms-field">
                Kode Verifikasi Google Search Console (meta content)
                <input
                  value={form.googleSiteVerification}
                  onChange={(e) =>
                    setForm({ ...form, googleSiteVerification: e.target.value })
                  }
                  placeholder="Tempel nilai content='...' dari Google Search Console"
                />
              </label>

              <div className="cms-form-row">
                <label className="cms-field">
                  Status Indexing Halaman Publik
                  <select
                    value={form.robotsDirective}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        robotsDirective: e.target.value as
                          | "index, follow"
                          | "noindex, nofollow",
                      })
                    }
                  >
                    <option value="index, follow">
                      index, follow (Izinkan Google mengindeks)
                    </option>
                    <option value="noindex, nofollow">
                      noindex, nofollow (Sembunyikan sementara)
                    </option>
                  </select>
                </label>
                <label className="cms-field">
                  Handle X / Instagram (twitter:site)
                  <input
                    value={form.twitterHandle}
                    onChange={(e) =>
                      setForm({ ...form, twitterHandle: e.target.value })
                    }
                    placeholder="@meputrip.travel"
                  />
                </label>
              </div>

              <label className="cms-field">
                Nama Badan Hukum (JSON-LD legalName)
                <input
                  value={form.agencyLegalName}
                  onChange={(e) =>
                    setForm({ ...form, agencyLegalName: e.target.value })
                  }
                />
              </label>

              <div className="cms-form-row">
                <label className="cms-field">
                  Kisaran Harga (JSON-LD priceRange)
                  <input
                    value={form.priceRange}
                    onChange={(e) =>
                      setForm({ ...form, priceRange: e.target.value })
                    }
                    placeholder="Rp550.000 - Rp3.500.000"
                  />
                </label>
                <label className="cms-field">
                  Wilayah Layanan (JSON-LD areaServed)
                  <input
                    value={form.areaServed}
                    onChange={(e) =>
                      setForm({ ...form, areaServed: e.target.value })
                    }
                    placeholder="Indonesia"
                  />
                </label>
              </div>

              <p style={{ margin: 0, fontSize: "0.82rem", color: "#5f655c" }}>
                Schema <code>TravelAgency</code>, <code>WebSite</code>, rating
                ulasan asli, dan daftar <code>TouristTrip</code> dari paket trip
                yang aktif akan dibuat otomatis dan diperbarui setiap kali data
                katalog berubah.
              </p>
            </div>
          </div>
        </div>

        <div className="cms-card">
          <h3>Override Meta Title &amp; Description per Halaman (Opsional)</h3>
          <p style={{ marginTop: 4, fontSize: "0.84rem", color: "#5f655c" }}>
            Kosongkan jika ingin memakai judul &amp; deskripsi dinamis otomatis.
          </p>
          <div className="cms-form">
            {pages.map((p) => (
              <div key={p.id} className="cms-subbox">
                <strong>
                  {p.label} <small>(#/{p.id})</small>
                </strong>
                <div className="cms-form-row">
                  <label className="cms-field">
                    Title Kustom
                    <input
                      value={form.pageOverrides[p.id]?.title ?? ""}
                      onChange={(e) =>
                        updateOverride(p.id, "title", e.target.value)
                      }
                      placeholder="Kosong = otomatis"
                    />
                  </label>
                  <label className="cms-field">
                    Description Kustom
                    <input
                      value={form.pageOverrides[p.id]?.description ?? ""}
                      onChange={(e) =>
                        updateOverride(p.id, "description", e.target.value)
                      }
                      placeholder="Kosong = otomatis"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>

          <div className="cms-actions" style={{ marginTop: 18 }}>
            <button
              className="cms-btn primary"
              disabled={saving || tableMissing}
            >
              <Save size={15} />{" "}
              {saving ? "Menyimpan..." : "Simpan Pengaturan SEO"}
            </button>
          </div>
        </div>
      </form>

      {/* Live robots.txt & sitemap.xml Generator */}
      <div className="cms-layout">
        <div className="cms-card">
          <div className="cms-actions" style={{ marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>Template robots.txt</h3>
            <button
              type="button"
              className="cms-btn ghost"
              onClick={() => copyText("robots", robotsPreview)}
            >
              {copiedKey === "robots" ? <Check size={14} /> : <Copy size={14} />}
              {copiedKey === "robots" ? "Disalin" : "Salin"}
            </button>
          </div>
          <pre
            style={{
              margin: 0,
              padding: 12,
              borderRadius: 10,
              background: "#fafaf7",
              border: "1px solid #e2dfd5",
              fontSize: "0.8rem",
              overflowX: "auto",
            }}
          >
            {robotsPreview}
          </pre>
        </div>

        <div className="cms-card">
          <div className="cms-actions" style={{ marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>Template sitemap.xml</h3>
            <button
              type="button"
              className="cms-btn ghost"
              onClick={() => copyText("sitemap", sitemapPreview)}
            >
              {copiedKey === "sitemap" ? (
                <Check size={14} />
              ) : (
                <Copy size={14} />
              )}
              {copiedKey === "sitemap" ? "Disalin" : "Salin"}
            </button>
          </div>
          <pre
            style={{
              margin: 0,
              padding: 12,
              borderRadius: 10,
              background: "#fafaf7",
              border: "1px solid #e2dfd5",
              fontSize: "0.78rem",
              overflowX: "auto",
              maxHeight: 240,
            }}
          >
            {sitemapPreview}
          </pre>
        </div>
      </div>
    </div>
  );
}
