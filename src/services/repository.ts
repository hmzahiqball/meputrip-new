import type {
  City,
  Destination,
  IndustrySite,
  PhotoCredit,
  SeoPageOverride,
  SeoSettings,
  TravelData,
  TravelRepository,
  TripPackage,
} from "../types/travel";
import { mockData } from "../data/mock";
import { config } from "../config/site";
import { parseCsv } from "./csv";

type Row = Record<string, string>;

interface DbMediaAsset {
  id: string;
  url: string;
  alt_text: string;
  caption: string | null;
  title: string | null;
  author: string | null;
  source_url: string | null;
  license: string | null;
  license_url: string | null;
}

function toPhotoCredit(media?: DbMediaAsset | null): PhotoCredit | undefined {
  if (
    !media ||
    !media.title ||
    !media.author ||
    !media.source_url ||
    !media.license ||
    !media.license_url
  ) {
    return undefined;
  }
  return {
    caption: media.caption ?? undefined,
    title: media.title,
    author: media.author,
    source: media.source_url,
    license: media.license,
    licenseUrl: media.license_url,
  };
}

function unwrapMedia(
  media: DbMediaAsset | DbMediaAsset[] | null | undefined,
): DbMediaAsset | null {
  if (!media) return null;
  return Array.isArray(media) ? (media[0] ?? null) : media;
}

const fields: Record<string, string[]> = {
  regions: ["id", "name", "tagline", "description"],
  cities: ["id", "regionId", "name"],
  destinations: [
    "id",
    "cityId",
    "regionId",
    "name",
    "description",
    "category",
    "image",
    "imageAlt",
  ],
  packages: [
    "id",
    "regionId",
    "cityId",
    "name",
    "duration",
    "price",
    "type",
    "departure",
    "availability",
    "image",
    "description",
  ],
  testimonials: ["id", "name", "quote", "trip", "rating", "isDemo"],
  company: ["name", "story", "vision", "mission"],
  legal: ["id", "title", "status", "url"],
  contact: ["whatsapp", "email", "phone", "address", "instagram", "hours"],
};

export function validateData(data: TravelData): TravelData {
  for (const key of [
    "regions",
    "cities",
    "destinations",
    "packages",
    "testimonials",
    "legal",
  ] as const) {
    const ids = data[key].map((v) => v.id);
    if (new Set(ids).size !== ids.length)
      throw Error(`ID duplikat pada ${key}.`);
  }
  if (data.regions.some((r) => !mockData.regions.some((m) => m.id === r.id)))
    throw Error("ID wilayah tidak dikenali oleh peta.");
  const cityMap = new Map(data.cities.map((c) => [c.id, c]));
  if (data.cities.some((c) => !data.regions.some((r) => r.id === c.regionId)))
    throw Error("Relasi kota ke wilayah tidak valid.");
  for (const city of data.cities) {
    const hasLatitude = city.latitude !== undefined;
    const hasLongitude = city.longitude !== undefined;
    if (
      hasLatitude !== hasLongitude ||
      (hasLatitude &&
        (!Number.isFinite(city.latitude) ||
          !Number.isFinite(city.longitude) ||
          Math.abs(city.latitude!) > 90 ||
          Math.abs(city.longitude!) > 180))
    )
      throw Error(
        `Koordinat ${city.name} tidak valid. Isi latitude dan longitude berpasangan.`,
      );
    if (city.kind && !["kota", "kabupaten", "kawasan"].includes(city.kind))
      throw Error(`Jenis lokasi ${city.name} tidak valid.`);
  }
  for (const item of [...data.destinations, ...data.packages]) {
    if (cityMap.get(item.cityId)?.regionId !== item.regionId)
      throw Error("Relasi destinasi/paket ke kota dan wilayah tidak valid.");
    if (
      (item.image || "type" in item) &&
      !/^(https:\/\/|\/images\/)/.test(item.image ?? "")
    )
      throw Error("URL foto harus HTTPS atau /images/.");
  }
  return data;
}

export function cityFromRow(row: Row): City {
  const city: City = { id: row.id, name: row.name, regionId: row.regionId };
  if (row.latitude?.trim()) city.latitude = Number(row.latitude);
  if (row.longitude?.trim()) city.longitude = Number(row.longitude);
  if (row.kind?.trim()) {
    if (!["kota", "kabupaten", "kawasan"].includes(row.kind))
      throw Error(`Jenis lokasi ${row.name} tidak valid.`);
    city.kind = row.kind as City["kind"];
  }
  return city;
}

async function getRows(key: string, signal?: AbortSignal): Promise<Row[]> {
  const gid = config.gids[key];
  if (!config.publishedId || !gid || !/^\d+$/.test(gid))
    throw Error(`Konfigurasi Sheets untuk ${key} belum lengkap.`);
  const url = `https://docs.google.com/spreadsheets/d/e/${encodeURIComponent(config.publishedId)}/pub?gid=${gid}&single=true&output=csv`;
  const response = await fetch(url, {
    signal: AbortSignal.any([
      ...(signal ? [signal] : []),
      AbortSignal.timeout(15000),
    ]),
  });
  if (!response.ok)
    throw Error(
      `Gagal mengambil ${key} (HTTP ${response.status}). Periksa izin publikasi.`,
    );
  const text = await response.text();
  if (/^\s*</.test(text))
    throw Error(
      `${key} mengembalikan HTML, bukan CSV. Periksa publikasi spreadsheet.`,
    );
  const rows = parseCsv(text, fields[key]);
  for (const row of rows) {
    if ("id" in row && !row.id) throw Error(`ID kosong pada ${key}.`);
  }
  return rows;
}

// Explicit row mapping keeps the UI contract independent of the source format.
export const sheetsRepository: TravelRepository = {
  async load(signal) {
    const keys = Object.keys(fields);
    const tables: Record<string, Row[]> = Object.fromEntries(
      await Promise.all(
        keys.map(async (key) => [key, await getRows(key, signal)]),
      ),
    );
    if (tables.company.length !== 1 || tables.contact.length !== 1)
      throw Error("Tab company dan contact harus memiliki tepat satu baris.");
    const data: TravelData = {
      regions: tables.regions.map((r) => ({
        id: r.id,
        name: r.name,
        tagline: r.tagline,
        description: r.description,
      })),
      cities: tables.cities.map(cityFromRow),
      destinations: tables.destinations.map((r) => ({
        id: r.id,
        cityId: r.cityId,
        regionId: r.regionId,
        name: r.name,
        description: r.description,
        category: r.category,
        image: r.image,
        imageAlt: r.imageAlt,
      })),
      packages: tables.packages.map((r) => {
        if (r.type !== "open" && r.type !== "private")
          throw Error("Tipe paket harus open atau private.");
        return {
          id: r.id,
          regionId: r.regionId,
          cityId: r.cityId,
          name: r.name,
          duration: r.duration,
          price: r.price,
          type: r.type,
          departure: r.departure,
          availability: r.availability,
          image: r.image,
          description: r.description,
        };
      }),
      testimonials: tables.testimonials.map((r) => {
        const rating = Number(r.rating);
        if (
          !Number.isInteger(rating) ||
          rating < 1 ||
          rating > 5 ||
          !["true", "false"].includes(r.isDemo)
        )
          throw Error("Rating atau isDemo tidak valid.");
        return {
          id: r.id,
          name: r.name,
          quote: r.quote,
          trip: r.trip,
          rating,
          isDemo: r.isDemo === "true",
        };
      }),
      company: {
        name: tables.company[0].name,
        story: tables.company[0].story,
        vision: tables.company[0].vision,
        mission: tables.company[0].mission,
      },
      legal: tables.legal.map((r) => ({
        id: r.id,
        title: r.title,
        status: r.status,
        url: r.url,
      })),
      contact: {
        whatsapp: tables.contact[0].whatsapp,
        email: tables.contact[0].email,
        phone: tables.contact[0].phone,
        address: tables.contact[0].address,
        instagram: tables.contact[0].instagram,
        hours: tables.contact[0].hours,
      },
    };
    return validateData(data);
  },
};

export const supabaseRepository: TravelRepository = {
  async load(signal) {
    const { getSupabaseClient } = await import("./supabase");
    const supabase = getSupabaseClient();
    const withSignal = <T extends { abortSignal: (s: AbortSignal) => T }>(
      query: T,
    ): T => (signal ? query.abortSignal(signal) : query);

    const [
      regionsRes,
      citiesRes,
      destinationsRes,
      packagesRes,
      testimonialsRes,
      companyRes,
      legalRes,
      contactRes,
      indProgramsRes,
      indSitesRes,
      indProgSitesRes,
      galleryRes,
      pdfsRes,
      seoRes,
    ] = await Promise.all([
      withSignal(
        supabase
          .from("regions")
          .select("id, name, tagline, description")
          .eq("is_published", true)
          .order("sort_order", { ascending: true }),
      ),
      withSignal(
        supabase
          .from("cities")
          .select("id, region_id, name, kind, latitude, longitude, description")
          .eq("is_published", true)
          .order("sort_order", { ascending: true }),
      ),
      withSignal(
        supabase
          .from("destinations")
          .select(
            "id, city_id, region_id, name, description, category, fallback_image_url, fallback_image_alt, map_query, media:media_assets(*)",
          )
          .eq("is_published", true)
          .order("sort_order", { ascending: true }),
      ),
      withSignal(
        supabase
          .from("packages")
          .select(
            "id, region_id, city_id, name, duration_label, price_display, type, departure_summary, availability_label, fallback_image_url, description, media:media_assets(*), itineraries:package_itineraries(*), inclusions:package_inclusions(*), departures:package_departures(*)",
          )
          .eq("is_published", true)
          .order("sort_order", { ascending: true }),
      ),
      withSignal(
        supabase
          .from("testimonials")
          .select(
            "id, name, quote, trip_label, source_label, source_url, rating, is_demo, media:testimonial_media(id, media_type, url, caption, sort_order)",
          )
          .eq("is_published", true)
          .order("sort_order", { ascending: true }),
      ),
      withSignal(
        supabase.from("company_profile").select("name, story, vision, mission"),
      ).maybeSingle(),
      withSignal(
        supabase
          .from("legal_documents")
          .select("id, title, document_number, status, url, file_type")
          .eq("is_published", true)
          .order("sort_order", { ascending: true }),
      ),
      withSignal(
        supabase
          .from("contact_settings")
          .select("whatsapp, email, phone, address, instagram, hours"),
      ).maybeSingle(),
      withSignal(
        supabase
          .from("industry_programs")
          .select("id, name, description")
          .eq("is_published", true)
          .order("sort_order", { ascending: true }),
      ),
      withSignal(
        supabase
          .from("industry_sites")
          .select(
            "id, city_id, name, location_address, map_query, official_source_url, photo_reference_url, note, media:media_assets(*)",
          )
          .eq("is_published", true),
      ),
      withSignal(
        supabase
          .from("industry_program_sites")
          .select("program_id, site_id, sort_order")
          .order("sort_order", { ascending: true }),
      ),
      withSignal(
        supabase
          .from("documentation_gallery")
          .select(
            "id, region_id, destination_id, title, caption, media:media_assets(*)",
          )
          .eq("is_published", true)
          .order("sort_order", { ascending: true }),
      ),
      withSignal(
        supabase
          .from("catalog_pdfs")
          .select("id, category, title, file_url, version")
          .eq("is_published", true),
      ),
      withSignal(
        supabase
          .from("seo_settings")
          .select(
            "site_url, site_name, default_title, default_description, keywords, og_image_url, twitter_handle, google_site_verification, robots_directive, agency_legal_name, price_range, area_served, page_overrides",
          ),
      ).maybeSingle(),
    ]);

    for (const res of [
      regionsRes,
      citiesRes,
      destinationsRes,
      packagesRes,
      testimonialsRes,
      companyRes,
      legalRes,
      contactRes,
      indProgramsRes,
      indSitesRes,
      indProgSitesRes,
      galleryRes,
      pdfsRes,
    ]) {
      if (res.error) throw Error(`Gagal memuat Supabase: ${res.error.message}`);
    }

    const regions = (regionsRes.data ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      tagline: r.tagline,
      description: r.description,
    }));

    const cities: City[] = (citiesRes.data ?? []).map((c) => ({
      id: c.id,
      regionId: c.region_id,
      name: c.name,
      ...(c.kind ? { kind: c.kind as City["kind"] } : {}),
      ...(c.latitude != null ? { latitude: Number(c.latitude) } : {}),
      ...(c.longitude != null ? { longitude: Number(c.longitude) } : {}),
      ...(c.description ? { description: c.description } : {}),
    }));

    const destinations: Destination[] = (destinationsRes.data ?? []).map(
      (d) => {
        const media = unwrapMedia(
          d.media as DbMediaAsset | DbMediaAsset[] | null,
        );
        const credit = toPhotoCredit(media);
        return {
          id: d.id,
          cityId: d.city_id,
          regionId: d.region_id,
          name: d.name,
          description: d.description ?? "",
          category: d.category,
          image: media?.url ?? d.fallback_image_url ?? undefined,
          imageAlt: media?.alt_text || d.fallback_image_alt || "",
          ...(credit ? { photoCredit: credit } : {}),
          ...(d.map_query ? { mapQuery: d.map_query } : {}),
        };
      },
    );

    const packages: TripPackage[] = (packagesRes.data ?? []).map((p) => {
      const media = unwrapMedia(
        p.media as DbMediaAsset | DbMediaAsset[] | null,
      );
      const itineraries = (
        (p.itineraries as Array<{
          id: string;
          day_number: number;
          title: string;
          activities: string;
          meals: string | null;
          accommodation: string | null;
        }>) ?? []
      )
        .slice()
        .sort((a, b) => a.day_number - b.day_number)
        .map((it) => ({
          id: it.id,
          dayNumber: it.day_number,
          title: it.title,
          activities: it.activities,
          meals: it.meals ?? undefined,
          accommodation: it.accommodation ?? undefined,
        }));

      const inclusions = (
        (p.inclusions as Array<{
          id: string;
          kind: "included" | "excluded";
          item_text: string;
          sort_order: number;
        }>) ?? []
      )
        .slice()
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((inc) => ({
          id: inc.id,
          kind: inc.kind,
          itemText: inc.item_text,
        }));

      const departures = (
        (p.departures as Array<{
          id: string;
          departure_date: string;
          return_date: string | null;
          quota_total: number;
          quota_booked: number;
          price_override: number | null;
          status: "open" | "almost_full" | "full" | "cancelled";
          notes: string | null;
        }>) ?? []
      )
        .slice()
        .sort((a, b) => a.departure_date.localeCompare(b.departure_date))
        .map((dep) => ({
          id: dep.id,
          departureDate: dep.departure_date,
          returnDate: dep.return_date ?? undefined,
          quotaTotal: dep.quota_total,
          quotaBooked: dep.quota_booked,
          priceOverride: dep.price_override ?? undefined,
          status: dep.status,
          notes: dep.notes ?? undefined,
        }));

      return {
        id: p.id,
        regionId: p.region_id,
        cityId: p.city_id,
        name: p.name,
        duration: p.duration_label,
        price: p.price_display,
        type: p.type,
        departure: p.departure_summary,
        availability: p.availability_label,
        image: media?.url ?? p.fallback_image_url,
        description: p.description,
        ...(itineraries.length ? { itineraries } : {}),
        ...(inclusions.length ? { inclusions } : {}),
        ...(departures.length ? { departures } : {}),
      };
    });

    const testimonials = (testimonialsRes.data ?? []).map((t) => {
      const mediaItems = (
        (t.media as Array<{
          id: string;
          media_type: "image" | "video";
          url: string;
          caption: string | null;
          sort_order: number;
        }>) ?? []
      )
        .slice()
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((m) => ({
          id: m.id,
          mediaType: m.media_type,
          url: m.url,
          ...(m.caption ? { caption: m.caption } : {}),
        }));
      return {
        id: t.id,
        name: t.name,
        quote: t.quote,
        trip: t.trip_label,
        ...(t.source_label ? { sourceLabel: t.source_label } : {}),
        ...(t.source_url ? { sourceUrl: t.source_url } : {}),
        rating: t.rating,
        isDemo: t.is_demo,
        ...(mediaItems.length ? { media: mediaItems } : {}),
      };
    });

    const company = companyRes.data ?? mockData.company;
    const contact = contactRes.data ?? mockData.contact;
    const legal = (legalRes.data ?? []).map((l) => ({
      id: l.id,
      title: l.title,
      ...(l.document_number ? { documentNumber: l.document_number } : {}),
      status: l.status,
      url: l.url,
      ...(l.file_type
        ? { fileType: l.file_type as "pdf" | "image" | "link" }
        : {}),
    }));

    const siteMap: Record<string, IndustrySite> = {};
    for (const s of indSitesRes.data ?? []) {
      const media = unwrapMedia(
        s.media as DbMediaAsset | DbMediaAsset[] | null,
      );
      const credit = toPhotoCredit(media);
      siteMap[s.id] = {
        id: s.id,
        cityId: s.city_id ?? undefined,
        name: s.name,
        location: s.location_address,
        source: s.official_source_url ?? undefined,
        mapQuery: s.map_query ?? undefined,
        note: s.note ?? undefined,
        photoReference: s.photo_reference_url ?? undefined,
        image: media?.url ?? undefined,
        imageAlt: media?.alt_text || undefined,
        photoCredit: credit,
      };
    }

    const progSitesByProgram = new Map<string, string[]>();
    for (const rel of indProgSitesRes.data ?? []) {
      if (!siteMap[rel.site_id]) continue;
      const list = progSitesByProgram.get(rel.program_id) ?? [];
      list.push(rel.site_id);
      progSitesByProgram.set(rel.program_id, list);
    }

    const programs = (indProgramsRes.data ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description ?? "",
      siteIds: progSitesByProgram.get(p.id) ?? [],
    }));

    const documentation = (galleryRes.data ?? [])
      .map((g) => {
        const media = unwrapMedia(
          g.media as DbMediaAsset | DbMediaAsset[] | null,
        );
        if (!media) return null;
        return {
          id: g.id,
          regionId: g.region_id ?? undefined,
          destinationId: g.destination_id ?? undefined,
          title: g.title,
          caption: g.caption ?? undefined,
          image: media.url,
          imageAlt: media.alt_text || g.title,
          photoCredit: toPhotoCredit(media),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const catalogPdfs = (pdfsRes.data ?? []).map((p) => ({
      id: p.id,
      category: p.category as "nature" | "industry",
      title: p.title,
      fileUrl: p.file_url,
      version: p.version,
    }));

    // Optional until migration 008_seo_settings.sql is executed.
    const seo: SeoSettings | undefined =
      !seoRes.error && seoRes.data
        ? {
            siteUrl: seoRes.data.site_url,
            siteName: seoRes.data.site_name,
            defaultTitle: seoRes.data.default_title,
            defaultDescription: seoRes.data.default_description,
            keywords: seoRes.data.keywords,
            ogImageUrl: seoRes.data.og_image_url,
            twitterHandle: seoRes.data.twitter_handle,
            googleSiteVerification: seoRes.data.google_site_verification,
            robotsDirective:
              seoRes.data.robots_directive === "noindex, nofollow"
                ? "noindex, nofollow"
                : "index, follow",
            agencyLegalName: seoRes.data.agency_legal_name,
            priceRange: seoRes.data.price_range,
            areaServed: seoRes.data.area_served,
            pageOverrides:
              (seoRes.data.page_overrides as Record<string, SeoPageOverride>) ??
              {},
          }
        : undefined;

    return validateData({
      regions,
      cities,
      destinations,
      packages,
      testimonials,
      company,
      legal,
      contact,
      industry: { programs, sites: siteMap },
      documentation,
      catalogPdfs,
      ...(seo ? { seo } : {}),
    });
  },
};

export const mockRepository: TravelRepository = {
  async load() {
    const { tourismCities, tourismDestinations } =
      await import("../data/tourismCatalog");
    return validateData({
      ...mockData,
      cities: [...mockData.cities, ...tourismCities],
      destinations: tourismDestinations,
    });
  },
};

export const repository: TravelRepository =
  config.dataSource === "supabase"
    ? supabaseRepository
    : config.dataSource === "sheets"
      ? sheetsRepository
      : config.dataSource === "mock"
        ? mockRepository
        : {
            async load() {
              throw Error(
                "VITE_DATA_SOURCE harus mock, sheets, atau supabase.",
              );
            },
          };
