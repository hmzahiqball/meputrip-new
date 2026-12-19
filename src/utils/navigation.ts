import { config } from "../config/site";
import { mockData } from "../data/mock";

// The map only knows these island ids (validateData enforces the same list).
const regionIds = new Set(mockData.regions.map((region) => region.id));

export const pages = [
  { id: "pesan-perjalanan", label: "Pesan Perjalanan" },
  { id: "kunjungan-industri", label: "Kunjungan Industri" },
  { id: "profil-mepu", label: "Profil Mepu" },
  { id: "review-dokumentasi", label: "Review & Dokumentasi" },
] as const;

export type PageId = (typeof pages)[number]["id"];
export type RoutePageId = PageId | "__cms__";

// Hash routes keep direct links working on static hosts such as GitHub Pages.
export interface Route {
  page: RoutePageId;
  anchor: string;
  /** Selected island/city on the catalog map, e.g. #/pesan-perjalanan/jawa/bandung */
  region?: string;
  city?: string;
}

export function parseRoute(hash: string): Route {
  const [page, anchor = "", detail = ""] = hash.replace(/^#\/?/, "").split("/");
  if (
    config.cmsRoute &&
    config.cmsRoute !== "disabled" &&
    page === config.cmsRoute
  ) {
    return { page: "__cms__", anchor };
  }
  if (page === "pesan-perjalanan" && anchor === "katalog-jawa") {
    return { page, anchor: "peta-eksplorasi", region: "jawa" };
  }
  if (page === "pesan-perjalanan" && regionIds.has(anchor)) {
    const city = safeDecode(detail);
    return city
      ? { page, anchor: "destinasi", region: anchor, city }
      : { page, anchor: "peta-eksplorasi", region: anchor };
  }
  if (pages.some((item) => item.id === page)) {
    return { page: page as PageId, anchor };
  }
  // Retain links shared before the site was split into pages.
  if (["tentang", "legalitas", "kontak"].includes(page)) {
    return { page: "profil-mepu", anchor: page };
  }
  return { page: "pesan-perjalanan", anchor: page || "" };
}

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return "";
  }
}

/** Hash for a catalog map selection; mirrors parseRoute. */
export function catalogHash(region: string, city = "") {
  if (!region) return "#/pesan-perjalanan";
  return `#/pesan-perjalanan/${region}${city ? `/${encodeURIComponent(city)}` : ""}`;
}
