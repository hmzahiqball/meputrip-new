import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, LogOut, RefreshCw, ShieldAlert } from "lucide-react";
import type { Session } from "@supabase/supabase-js";
import { getSupabaseClient, isSupabaseConfigured } from "../services/supabase";
import { DestinationsTab, PackagesTab, RegionsCitiesTab } from "./CatalogTabs";
import {
  CompanySettingsTab,
  IndustryTab,
  ReviewsGalleryTab,
} from "./OperationsTabs";
import { useFormGuard } from "./useFormGuard";
import InquiriesTab from "./inquiries/InquiriesTab";
import MediaLibraryTab from "./media/MediaLibraryTab";
import HistoryTab from "./history/HistoryTab";
import SeoSettingsTab from "./SeoSettingsTab";
import "./cms.css";

type TabId =
  | "inquiries"
  | "regions"
  | "destinations"
  | "packages"
  | "industry"
  | "reviews"
  | "media"
  | "history"
  | "seo"
  | "company";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "inquiries", label: "Inquiries" },
  { id: "regions", label: "Wilayah & Kota" },
  { id: "destinations", label: "Destinasi" },
  { id: "packages", label: "Paket Trip" },
  { id: "industry", label: "Kunjungan Industri" },
  { id: "reviews", label: "Ulasan, Galeri & PDF" },
  { id: "media", label: "Media" },
  { id: "history", label: "Riwayat" },
  { id: "seo", label: "Google SEO" },
  { id: "company", label: "Profil, Legal & Kontak" },
];

// Company identity, legal documents, and global SEO are owner-only (007/008).
const OWNER_TABS = new Set<TabId>(["company", "seo"]);

export default function CmsPage({
  onDataChanged,
}: {
  onDataChanged: () => void;
}) {
  const configured = isSupabaseConfigured();
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(configured);
  const [isAdmin, setIsAdmin] = useState(false);
  // 'editor' can add/edit content but not delete (enforced by 007 RLS)
  const [role, setRole] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("destinations");
  const [newInquiries, setNewInquiries] = useState(0);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const shellRef = useRef<HTMLDivElement>(null);
  const { dirty, markSaved } = useFormGuard(
    shellRef,
    Boolean(session && isAdmin),
  );

  useEffect(() => {
    if (!configured) return;
    const supabase = getSupabaseClient();
    let mounted = true;

    async function verifySession(nextSession: Session | null) {
      if (!mounted) return;
      setSession(nextSession);
      if (!nextSession) {
        setIsAdmin(false);
        setChecking(false);
        return;
      }
      const { data } = await supabase
        .from("admin_users")
        .select("role")
        .eq("user_id", nextSession.user.id)
        .maybeSingle();
      if (mounted) {
        setIsAdmin(Boolean(data));
        setRole(data?.role ?? null);
        setChecking(false);
      }
      if (data) {
        // Badge on the Inquiries tab, so new leads are seen from any tab.
        const { count } = await supabase
          .from("inquiries")
          .select("id", { count: "exact", head: true })
          .eq("status", "new");
        if (mounted) setNewInquiries(count ?? 0);
      }
    }

    supabase.auth.getSession().then(({ data }) => {
      void verifySession(data.session);
    });
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        void verifySession(nextSession);
      },
    );
    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [configured]);

  async function login(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setAuthError("");
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setSubmitting(false);
    if (error) setAuthError(error.message);
  }

  async function logout() {
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
    setPassword("");
  }

  function handleSaved(msg: string) {
    markSaved();
    setNotice(msg);
    onDataChanged();
  }

  if (!configured) {
    return (
      <div className="cms-login-wrap">
        <div className="cms-card cms-login-card">
          <h2>Supabase belum dikonfigurasi</h2>
          <p>
            Isi <code>VITE_SUPABASE_URL</code> dan{" "}
            <code>VITE_SUPABASE_ANON_KEY</code> di file <code>.env</code> untuk
            mengaktifkan studio CMS.
          </p>
          <a className="cms-btn ghost" href="#/pesan-perjalanan">
            <ArrowLeft size={15} /> Kembali ke web
          </a>
        </div>
      </div>
    );
  }

  if (checking) {
    return (
      <div className="cms-login-wrap">
        <div className="cms-card cms-login-card">
          <p>Memeriksa sesi admin…</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="cms-login-wrap">
        <div className="cms-card cms-login-card">
          <p className="eyebrow olive" style={{ marginTop: 0 }}>
            MEPUTRIP STUDIO
          </p>
          <h2 style={{ marginTop: 4 }}>Developer CMS</h2>
          {authError && <div className="cms-alert error">{authError}</div>}
          <form className="cms-form" onSubmit={login}>
            <label className="cms-field">
              Email Admin
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </label>
            <label className="cms-field">
              Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </label>
            <div className="cms-actions">
              <button className="cms-btn primary" disabled={submitting}>
                {submitting ? "Masuk..." : "Masuk"}
              </button>
              <a className="cms-btn ghost" href="#/pesan-perjalanan">
                <ArrowLeft size={15} /> Beranda
              </a>
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="cms-login-wrap">
        <div className="cms-card cms-login-card">
          <ShieldAlert size={28} color="#b42318" />
          <h2>Akses ditolak</h2>
          <p>
            Akun <strong>{session.user.email}</strong> tidak terdaftar di tabel{" "}
            <code>admin_users</code>.
          </p>
          <div className="cms-actions">
            <button className="cms-btn danger" onClick={logout}>
              <LogOut size={15} /> Keluar
            </button>
            <a className="cms-btn ghost" href="#/pesan-perjalanan">
              <ArrowLeft size={15} /> Beranda
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`cms-shell ${role === "editor" ? "cms-role-editor" : ""}`}
      ref={shellRef}
    >
      <header className="cms-topbar">
        <div>
          <p className="eyebrow olive" style={{ margin: 0 }}>
            MEPUTRIP DEVELOPER STUDIO
          </p>
          <h1>Content Management</h1>
        </div>
        <span
          className={`cms-save-state ${dirty ? "dirty" : ""}`}
          role="status"
          title="Ctrl+S untuk menyimpan form yang sedang diisi"
        >
          {dirty ? "● Belum disimpan · Ctrl+S" : "Tersimpan"}
        </span>
        {role === "editor" && (
          <span
            className="cms-badge draft"
            title="Editor bisa menambah dan mengubah konten, tapi tidak menghapus"
          >
            Editor
          </span>
        )}
        <div className="cms-topbar-actions">
          <button
            type="button"
            className="cms-btn ghost"
            onClick={() => {
              onDataChanged();
              setNotice("Data katalog web disegarkan dari Supabase.");
            }}
          >
            <RefreshCw size={15} /> Segarkan Web
          </button>
          <a
            className="cms-btn ghost"
            href="#/pesan-perjalanan"
            data-discards-form
          >
            <ArrowLeft size={15} /> Lihat Web
          </a>
          <button
            type="button"
            className="cms-btn danger"
            onClick={logout}
            data-discards-form
          >
            <LogOut size={15} /> Keluar
          </button>
        </div>
      </header>

      {notice && (
        <div className="cms-alert ok" role="status">
          {notice}
        </div>
      )}

      <nav className="cms-tabs" aria-label="Menu CMS">
        {TABS.filter((t) => role !== "editor" || !OWNER_TABS.has(t.id)).map(
          (t) => (
            <button
              key={t.id}
              type="button"
              className={`cms-tab ${tab === t.id ? "active" : ""}`}
              onClick={() => {
                setTab(t.id);
                setNotice("");
              }}
            >
              {t.label}
              {t.id === "inquiries" && newInquiries > 0 && (
                <span
                  className="cms-tab-count"
                  aria-label={`${newInquiries} baru`}
                >
                  {newInquiries}
                </span>
              )}
            </button>
          ),
        )}
      </nav>

      {tab === "inquiries" && (
        <InquiriesTab onSaved={handleSaved} onNewCount={setNewInquiries} />
      )}
      {tab === "regions" && <RegionsCitiesTab onSaved={handleSaved} />}
      {tab === "destinations" && <DestinationsTab onSaved={handleSaved} />}
      {tab === "packages" && <PackagesTab onSaved={handleSaved} />}
      {tab === "industry" && <IndustryTab onSaved={handleSaved} />}
      {tab === "reviews" && <ReviewsGalleryTab onSaved={handleSaved} />}
      {tab === "media" && <MediaLibraryTab onSaved={handleSaved} />}
      {tab === "history" && <HistoryTab onSaved={handleSaved} />}
      {tab === "seo" && role !== "editor" && (
        <SeoSettingsTab onSaved={handleSaved} />
      )}
      {tab === "company" && role !== "editor" && (
        <CompanySettingsTab onSaved={handleSaved} />
      )}
    </div>
  );
}
