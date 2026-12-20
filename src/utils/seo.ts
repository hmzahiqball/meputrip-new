import type { SeoSettings, TravelData, TripPackage } from "../types/travel";
import type { PageId, Route } from "./navigation";

export const DEFAULT_SEO: SeoSettings = {
  siteUrl: "https://hmzahiqball.github.io/meputrip-new/",
  siteName: "Mepu Trip Travel",
  defaultTitle:
    "Mepu Trip Travel — Wisata Edukatif, Kunjungan Industri & Open Trip Indonesia",
  defaultDescription:
    "Jelajahi 100+ destinasi wisata alam Pulau Jawa, paket open & private trip Indonesia, serta program kunjungan industri kampus & sekolah bersama PT Mepu Trip Travel.",
  keywords:
    "travel indonesia, kunjungan industri pulau jawa, wisata alam jawa, open trip indonesia, private trip kampus, agen perjalanan bandung, mepu trip travel",
  ogImageUrl: "/images/bromo.jpg",
  twitterHandle: "@meputrip.travel",
  googleSiteVerification: "",
  robotsDirective: "index, follow",
  agencyLegalName: "PT Mepu Trip Travel",
  priceRange: "Rp550.000 - Rp3.500.000",
  areaServed: "Indonesia",
  pageOverrides: {},
};

export interface ResolvedSeo {
  title: string;
  description: string;
  keywords: string;
  robots: string;
  canonicalUrl: string | null;
  ogType: "website" | "article";
  ogSiteName: string;
  ogImage: string;
  twitterHandle: string;
  googleSiteVerification: string;
  jsonLd: Record<string, unknown> | null;
}

export function normalizeBaseUrl(rawUrl: string): string {
  const trimmed = (rawUrl || DEFAULT_SEO.siteUrl).trim();
  const withProto = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  return withProto.endsWith("/") ? withProto : `${withProto}/`;
}

export function toAbsoluteAssetUrl(pathOrUrl: string, baseUrl: string): string {
  if (!pathOrUrl) return `${baseUrl}images/bromo.jpg`;
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${baseUrl}${pathOrUrl.replace(/^\/+/, "")}`;
}

function normalizeInstagramUrl(handleOrUrl: string): string | null {
  const val = handleOrUrl.trim();
  if (!val) return null;
  if (/^https?:\/\//i.test(val)) return val;
  const clean = val.replace(/^@/, "");
  return clean ? `https://www.instagram.com/${clean}/` : null;
}

function parseIdrPrice(priceText: string): number | null {
  const match = priceText.match(/Rp\s*([\d.]+)/i);
  if (!match) return null;
  const digits = match[1].replaceAll(".", "");
  const amount = Number(digits);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function buildTouristTripNode(
  pkg: TripPackage,
  baseUrl: string,
  orgId: string,
  regionName?: string,
): Record<string, unknown> {
  const amount = parseIdrPrice(pkg.price);
  const node: Record<string, unknown> = {
    "@type": "TouristTrip",
    name: pkg.name,
    description: pkg.description,
    touristType:
      pkg.type === "open"
        ? "Open Trip / Wisata Grup"
        : "Private Trip / Wisata Kampus & Komunitas",
    image: toAbsoluteAssetUrl(pkg.image, baseUrl),
    provider: { "@id": orgId },
    ...(regionName
      ? {
          itinerary: {
            "@type": "ItemList",
            name: `Rute ${pkg.name} (${regionName})`,
            ...(pkg.itineraries && pkg.itineraries.length > 0
              ? {
                  numberOfItems: pkg.itineraries.length,
                  itemListElement: pkg.itineraries.map((it) => ({
                    "@type": "ListItem",
                    position: it.dayNumber,
                    name: `Hari ${it.dayNumber}: ${it.title}`,
                    description: it.activities,
                  })),
                }
              : {}),
          },
        }
      : {}),
  };

  if (amount) {
    node.offers = {
      "@type": "Offer",
      price: String(amount),
      priceCurrency: "IDR",
      availability: "https://schema.org/InStock",
      url: `${baseUrl}#/pesan-perjalanan`,
    };
  }
  return node;
}

export function buildJsonLd(
  seo: SeoSettings,
  data: TravelData | null,
): Record<string, unknown> {
  const baseUrl = normalizeBaseUrl(seo.siteUrl);
  const orgId = `${baseUrl}#organization`;
  const websiteId = `${baseUrl}#website`;

  const igUrl =
    normalizeInstagramUrl(data?.contact.instagram || "") ||
    normalizeInstagramUrl(seo.twitterHandle) ||
    "https://www.instagram.com/meputrip.travel/";

  const realTestimonials = (data?.testimonials ?? []).filter((t) => !t.isDemo);
  const avgRating =
    realTestimonials.length > 0
      ? Number(
          (
            realTestimonials.reduce((sum, t) => sum + t.rating, 0) /
            realTestimonials.length
          ).toFixed(1),
        )
      : null;

  const agency: Record<string, unknown> = {
    "@type": "TravelAgency",
    "@id": orgId,
    name: seo.siteName || data?.company.name || DEFAULT_SEO.siteName,
    legalName: seo.agencyLegalName || DEFAULT_SEO.agencyLegalName,
    url: baseUrl,
    logo: toAbsoluteAssetUrl("/images/logo_mepu.png", baseUrl),
    image: toAbsoluteAssetUrl(seo.ogImageUrl, baseUrl),
    description: seo.defaultDescription,
    areaServed: seo.areaServed || "Indonesia",
    priceRange: seo.priceRange || DEFAULT_SEO.priceRange,
    sameAs: [igUrl],
  };

  if (data?.contact.phone || data?.contact.whatsapp) {
    agency.telephone = data.contact.phone || `+${data.contact.whatsapp}`;
  }
  if (data?.contact.email) {
    agency.email = data.contact.email;
  }
  if (
    data?.contact.address &&
    !/akan ditambahkan/i.test(data.contact.address)
  ) {
    agency.address = {
      "@type": "PostalAddress",
      streetAddress: data.contact.address,
      addressCountry: "ID",
    };
  }
  if (
    data?.contact.hours &&
    !/akan dikonfirmasi/i.test(data.contact.hours)
  ) {
    agency.openingHours = data.contact.hours;
  }
  if (avgRating && realTestimonials.length > 0) {
    agency.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: avgRating,
      reviewCount: realTestimonials.length,
      bestRating: 5,
      worstRating: 1,
    };
  }

  const graph: Record<string, unknown>[] = [
    agency,
    {
      "@type": "WebSite",
      "@id": websiteId,
      url: baseUrl,
      name: seo.siteName || DEFAULT_SEO.siteName,
      inLanguage: "id-ID",
      publisher: { "@id": orgId },
    },
  ];

  if (data?.packages && data.packages.length > 0) {
    const regionMap = new Map(data.regions.map((r) => [r.id, r.name]));
    graph.push({
      "@type": "ItemList",
      name: `Paket Perjalanan ${seo.siteName}`,
      numberOfItems: data.packages.length,
      itemListElement: data.packages.slice(0, 12).map((pkg, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        item: buildTouristTripNode(
          pkg,
          baseUrl,
          orgId,
          regionMap.get(pkg.regionId),
        ),
      })),
    });
  }

  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}

function getPageDefaults(
  page: PageId,
  seo: SeoSettings,
  data: TravelData | null,
): { title: string; description: string } {
  const brand = seo.siteName || DEFAULT_SEO.siteName;
  const override = seo.pageOverrides?.[page];

  if (page === "kunjungan-industri") {
    const progCount = data?.industry?.programs.length || 12;
    const siteCount = data?.industry
      ? Object.keys(data.industry.sites).length
      : 52;
    return {
      title:
        override?.title?.trim() ||
        `Kunjungan Industri Pulau Jawa (${progCount} Jurusan & ${siteCount}+ Instansi) | ${brand}`,
      description:
        override?.description?.trim() ||
        `Katalog lengkap kunjungan industri kampus & sekolah di Pulau Jawa mencakup ${progCount} program studi dan ${siteCount}+ perusahaan serta BUMN terverifikasi bersama ${seo.agencyLegalName}.`,
    };
  }

  if (page === "profil-mepu") {
    return {
      title:
        override?.title?.trim() ||
        `Profil & Legalitas Resmi ${seo.agencyLegalName} | ${brand}`,
      description:
        override?.description?.trim() ||
        `Kenali visi, misi, legalitas badan usaha (NIB & SK Perseroan), dan kontak resmi ${seo.agencyLegalName} — teman perjalanan edukatif & wisata Nusantara.`,
    };
  }

  if (page === "review-dokumentasi") {
    const reviewCount = (data?.testimonials ?? []).filter((t) => !t.isDemo).length;
    return {
      title:
        override?.title?.trim() ||
        `Review Pelanggan & Galeri Dokumentasi Perjalanan | ${brand}`,
      description:
        override?.description?.trim() ||
        `${reviewCount > 0 ? `Baca ${reviewCount} ulasan pelanggan asli` : "Baca cerita pelanggan"} dan lihat galeri dokumentasi destinasi wisata Nusantara bersama ${brand}.`,
    };
  }

  return {
    title: override?.title?.trim() || seo.defaultTitle,
    description: override?.description?.trim() || seo.defaultDescription,
  };
}

export function resolveSeoMetadata(
  route: Route,
  data: TravelData | null,
): ResolvedSeo {
  const seo: SeoSettings = {
    ...DEFAULT_SEO,
    ...(data?.seo ?? {}),
    pageOverrides: {
      ...DEFAULT_SEO.pageOverrides,
      ...(data?.seo?.pageOverrides ?? {}),
    },
  };
  const baseUrl = normalizeBaseUrl(seo.siteUrl);

  // CMS route is ALWAYS blocked from search engine indexing.
  if (route.page === "__cms__") {
    return {
      title: `Studio CMS | ${seo.siteName}`,
      description: "Panel manajemen konten internal.",
      keywords: "",
      robots: "noindex, nofollow, noarchive",
      canonicalUrl: null,
      ogType: "website",
      ogSiteName: seo.siteName,
      ogImage: toAbsoluteAssetUrl(seo.ogImageUrl, baseUrl),
      twitterHandle: seo.twitterHandle,
      googleSiteVerification: "",
      jsonLd: null,
    };
  }

  let { title, description } = getPageDefaults(route.page, seo, data);
  let ogImage = toAbsoluteAssetUrl(seo.ogImageUrl, baseUrl);
  let canonicalUrl =
    route.page === "pesan-perjalanan" && !route.region
      ? baseUrl
      : `${baseUrl}#/${route.page}`;

  // Enrich catalog drilldowns (region / city) with targeted titles & descriptions
  if (route.page === "pesan-perjalanan" && route.region && data) {
    const regionObj = data.regions.find((r) => r.id === route.region);
    const cityObj = route.city
      ? data.cities.find((c) => c.id === route.city)
      : undefined;

    if (cityObj && regionObj) {
      const cityDests = data.destinations.filter(
        (d) => d.cityId === cityObj.id,
      );
      const firstPhoto = cityDests.find((d) => d.image)?.image;
      if (firstPhoto) ogImage = toAbsoluteAssetUrl(firstPhoto, baseUrl);
      title = `Wisata ${cityObj.name}, ${regionObj.name} (${cityDests.length} Destinasi) | ${seo.siteName}`;
      description =
        cityObj.description ||
        `Jelajahi ${cityDests.length} rekomendasi destinasi wisata di ${cityObj.name}, ${regionObj.name} dan konsultasikan paket open atau private trip bersama ${seo.siteName}.`;
      canonicalUrl = `${baseUrl}#/pesan-perjalanan/${regionObj.id}/${encodeURIComponent(cityObj.id)}`;
    } else if (regionObj) {
      const regionDests = data.destinations.filter(
        (d) => d.regionId === regionObj.id,
      );
      title = `Wisata ${regionObj.name} — Destinasi & Paket Trip | ${seo.siteName}`;
      description = `${regionObj.tagline} ${regionObj.description} (${regionDests.length} destinasi terdaftar di katalog ${seo.siteName}).`;
      canonicalUrl = `${baseUrl}#/pesan-perjalanan/${regionObj.id}`;
    }
  }

  return {
    title,
    description,
    keywords: seo.keywords,
    robots: seo.robotsDirective || "index, follow",
    canonicalUrl,
    ogType: "website",
    ogSiteName: seo.siteName,
    ogImage,
    twitterHandle: seo.twitterHandle,
    googleSiteVerification: seo.googleSiteVerification,
    jsonLd: buildJsonLd(seo, data),
  };
}

function upsertMeta(
  attr: "name" | "property",
  key: string,
  content: string,
): void {
  let el = document.head.querySelector<HTMLMetaElement>(
    `meta[${attr}="${key}"]`,
  );
  if (!content) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertLink(rel: string, href: string | null): void {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!href) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

export function applySeoToDocument(meta: ResolvedSeo): void {
  document.title = meta.title;

  upsertMeta("name", "description", meta.description);
  upsertMeta("name", "keywords", meta.keywords);
  upsertMeta("name", "robots", meta.robots);
  upsertMeta("name", "googlebot", meta.robots);
  upsertMeta("name", "google-site-verification", meta.googleSiteVerification);

  upsertLink("canonical", meta.canonicalUrl);

  upsertMeta("property", "og:type", meta.ogType);
  upsertMeta("property", "og:site_name", meta.ogSiteName);
  upsertMeta("property", "og:title", meta.title);
  upsertMeta("property", "og:description", meta.description);
  upsertMeta("property", "og:url", meta.canonicalUrl || "");
  upsertMeta("property", "og:image", meta.ogImage);

  upsertMeta("name", "twitter:card", "summary_large_image");
  upsertMeta("name", "twitter:site", meta.twitterHandle);
  upsertMeta("name", "twitter:title", meta.title);
  upsertMeta("name", "twitter:description", meta.description);
  upsertMeta("name", "twitter:image", meta.ogImage);

  const scriptId = "meputrip-jsonld";
  let script = document.getElementById(scriptId) as HTMLScriptElement | null;
  if (!meta.jsonLd) {
    script?.remove();
    return;
  }
  if (!script) {
    script = document.createElement("script");
    script.id = scriptId;
    script.type = "application/ld+json";
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(meta.jsonLd);
}

export function buildRobotsTxt(siteUrl: string, cmsRoute?: string): string {
  const baseUrl = normalizeBaseUrl(siteUrl);
  const lines = [
    "User-agent: *",
    "Allow: /",
    "",
    "# Blokir rute CMS / admin agar tidak terindeks mesin pencari",
    "Disallow: /studio-mepu-dev",
    "Disallow: /admin",
    "Disallow: /cms",
    "Disallow: /studio",
  ];
  if (
    cmsRoute &&
    cmsRoute !== "disabled" &&
    cmsRoute !== "studio-mepu-dev"
  ) {
    lines.push(`Disallow: /${cmsRoute.replace(/^\/+/, "")}`);
  }
  lines.push("", `Sitemap: ${baseUrl}sitemap.xml`);
  return lines.join("\n");
}

export function buildSitemapXml(siteUrl: string): string {
  const baseUrl = normalizeBaseUrl(siteUrl);
  const today = new Date().toISOString().slice(0, 10);
  const entries = [
    { loc: baseUrl, freq: "weekly", priority: "1.0" },
    { loc: `${baseUrl}#/pesan-perjalanan`, freq: "weekly", priority: "0.9" },
    { loc: `${baseUrl}#/kunjungan-industri`, freq: "weekly", priority: "0.9" },
    { loc: `${baseUrl}#/profil-mepu`, freq: "monthly", priority: "0.7" },
    { loc: `${baseUrl}#/review-dokumentasi`, freq: "weekly", priority: "0.8" },
  ];

  const urls = entries
    .map(
      (e) => `  <url>
    <loc>${e.loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${e.freq}</changefreq>
    <priority>${e.priority}</priority>
  </url>`,
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;
}
