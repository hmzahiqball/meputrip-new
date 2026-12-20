import { useState } from "react";
import { ArrowUpRight, Menu, Moon, Sun, X } from "lucide-react";
import { pages, type PageId } from "../utils/navigation";
import { assetUrl } from "../utils/assetUrl";

type Theme = "dark" | "light";
const THEME_KEY = "meputrip-theme";

function readInitialTheme(): Theme {
  if (typeof document !== "undefined") {
    return document.documentElement.dataset.theme === "light"
      ? "light"
      : "dark";
  }
  return "dark";
}

export default function Header({ page }: { page: PageId }) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>(readInitialTheme);

  function toggleTheme() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Ignore storage errors in private/restricted browsers.
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta)
      meta.setAttribute("content", next === "light" ? "#f2f4ec" : "#111411");
    setTheme(next);
  }

  return (
    <header className="site-header">
      <a
        href="#/pesan-perjalanan"
        className="brand"
        aria-label="Meputrip beranda"
      >
        <img src={assetUrl("/images/logo_mepu.png")} alt="" />
      </a>
      <nav
        id="primary-navigation"
        className={open ? "nav open" : "nav"}
        aria-label="Navigasi utama"
      >
        {pages.map((item) => (
          <a
            key={item.id}
            href={`#/${item.id}`}
            aria-current={page === item.id ? "page" : undefined}
            onClick={() => setOpen(false)}
          >
            {item.label}
          </a>
        ))}
      </nav>
      <div className="header-actions">
        <button
          type="button"
          className="theme-toggle"
          onClick={toggleTheme}
          aria-label={
            theme === "dark" ? "Aktifkan mode terang" : "Aktifkan mode gelap"
          }
          title={theme === "dark" ? "Mode terang" : "Mode gelap"}
        >
          {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        <a
          className="header-cta"
          href="#/pesan-perjalanan/custom-trip"
          onClick={() => setOpen(false)}
        >
          Rencanakan trip <ArrowUpRight size={15} />
        </a>
        <button
          className="menu-toggle"
          aria-label={open ? "Tutup menu" : "Buka menu"}
          aria-expanded={open}
          aria-controls="primary-navigation"
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}
