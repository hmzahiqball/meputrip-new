import crypto from "node:crypto";
import fs from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

async function loadTsWithJsonDeps(relativePath, localBindings) {
  const source = await fs.readFile(path.join(rootDir, relativePath), "utf8");
  let js = stripTypeScriptTypes(source, { mode: "strip" });
  // Remove local relative imports and inject resolved JSON/data bindings at top.
  js = js.replace(/^import\s+[^;]+from\s+["']\.\/[^"']+["'];?\s*$/gm, "");
  const preamble = Object.entries(localBindings)
    .map(([name, val]) => `const ${name} = ${JSON.stringify(val)};`)
    .join("\n");
  const code = `${preamble}\n${js}`;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, "utf8").toString("base64")}`;
  return import(dataUrl);
}

async function readJson(relativePath) {
  const raw = await fs.readFile(path.join(rootDir, relativePath), "utf8");
  return JSON.parse(raw);
}

function deterministicUuid(seedKey) {
  const hash = crypto.createHash("sha256").update(seedKey).digest();
  hash[6] = (hash[6] & 0x0f) | 0x40; // UUID v4 bits
  hash[8] = (hash[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = hash.toString("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join("-");
}

function sqlVal(value) {
  if (value === null || value === undefined) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "null";
  }
  return `'${String(value).replaceAll("'", "''")}'`;
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseDuration(label) {
  const daysMatch = label.match(/(\d+)\s*hari/i);
  const nightsMatch = label.match(/(\d+)\s*malam/i);
  return {
    days: daysMatch ? Number(daysMatch[1]) : null,
    nights: nightsMatch ? Number(nightsMatch[1]) : null,
  };
}

function inferCityId(locationAddress) {
  if (!locationAddress) return null;
  if (/\bKota Bandung\b/i.test(locationAddress)) return "bandung";
  if (/\bJakarta\b/i.test(locationAddress)) return "jakarta";
  if (/\bSemarang\b/i.test(locationAddress)) return "semarang";
  if (/\bSurabaya\b/i.test(locationAddress)) return "surabaya";
  if (/\bBanyuwangi\b/i.test(locationAddress)) return "banyuwangi";
  if (/\bYogyakarta\b/i.test(locationAddress)) return "yogyakarta";
  return null;
}

function formatInsert(table, columns, rows, conflictTarget, updateColumns) {
  if (rows.length === 0) return "";
  const valuesSql = rows
    .map(
      (row) =>
        `  (${columns.map((col) => sqlVal(row[col])).join(", ")})`,
    )
    .join(",\n");

  const updateClause =
    updateColumns === null
      ? "do nothing"
      : `do update set\n  ${updateColumns
          .map((col) => `${col} = excluded.${col}`)
          .join(",\n  ")}`;

  return [
    `insert into public.${table} (${columns.join(", ")})`,
    `values`,
    `${valuesSql}`,
    `on conflict (${conflictTarget}) ${updateClause};`,
  ].join("\n");
}

async function main() {
  const cityLocations = await readJson("src/data/cityLocations.json");
  const catalogPhotos = await readJson("src/data/catalogPhotos.json");
  const javaCatalogs = await readJson("src/data/javaCatalogs.json");
  const tourismAreas = await readJson("src/data/tourismAreas.json");
  const industryLocations = await readJson("src/data/industryLocations.json");
  const industryPhotos = await readJson("src/data/industryPhotos.json");

  const { mockData } = await loadTsWithJsonDeps("src/data/mock.ts", {
    cityLocations,
  });
  const { tourismCities, tourismDestinations } = await loadTsWithJsonDeps(
    "src/data/tourismCatalog.ts",
    {
      catalogPhotos,
      catalogs: javaCatalogs,
      areas: tourismAreas,
    },
  );

  // -------------------------------------------------------------------------
  // 1. Collect Media Assets (deduplicated deterministically)
  // -------------------------------------------------------------------------
  const mediaMap = new Map();
  function registerMedia({
    url,
    altText = "",
    caption = null,
    title = null,
    author = null,
    sourceUrl = null,
    license = null,
    licenseUrl = null,
  }) {
    if (!url) return null;
    const key = [url, caption ?? "", title ?? "", author ?? ""].join("|");
    if (mediaMap.has(key)) return mediaMap.get(key).id;
    const id = deterministicUuid(`media:${key}`);
    mediaMap.set(key, {
      id,
      storage_bucket: null,
      storage_path: null,
      url,
      alt_text: altText,
      caption,
      title,
      author,
      source_url: sourceUrl,
      license,
      license_url: licenseUrl,
    });
    return id;
  }

  // -------------------------------------------------------------------------
  // 2. Regions & Cities
  // -------------------------------------------------------------------------
  const regionRows = mockData.regions.map((r, index) => ({
    id: r.id,
    name: r.name,
    tagline: r.tagline,
    description: r.description,
    sort_order: index + 1,
    is_published: true,
  }));

  const cityMap = new Map();
  [...mockData.cities, ...tourismCities].forEach((c, index) => {
    if (cityMap.has(c.id)) return;
    cityMap.set(c.id, {
      id: c.id,
      region_id: c.regionId,
      name: c.name,
      kind: c.kind ?? null,
      latitude: c.latitude ?? null,
      longitude: c.longitude ?? null,
      description: c.description ?? null,
      is_published: true,
      sort_order: index + 1,
    });
  });
  const cityRows = Array.from(cityMap.values());

  // -------------------------------------------------------------------------
  // 3. Destinations (tourismDestinations + mockData.destinations)
  // -------------------------------------------------------------------------
  // These 4 mockData destinations overlap with richer entries in tourismDestinations:
  const duplicateJawaIds = new Set(["dest-6", "dest-7", "dest-10", "dest-12"]);

  const destinationRows = [];
  const featuredDestinationIdsForGallery = [];

  tourismDestinations.forEach((d, index) => {
    const mediaId = d.photoCredit
      ? registerMedia({
          url: d.image,
          altText: d.imageAlt,
          caption: d.photoCredit.caption ?? null,
          title: d.photoCredit.title,
          author: d.photoCredit.author,
          sourceUrl: d.photoCredit.source,
          license: d.photoCredit.license,
          licenseUrl: d.photoCredit.licenseUrl,
        })
      : null;

    if (mediaId && featuredDestinationIdsForGallery.length < 6) {
      featuredDestinationIdsForGallery.push({
        destinationId: d.id,
        regionId: d.regionId,
        mediaId,
        title: d.name,
        caption: d.photoCredit?.caption ?? `Potret destinasi ${d.name}`,
      });
    }

    destinationRows.push({
      id: d.id,
      region_id: d.regionId,
      city_id: d.cityId,
      name: d.name,
      category: d.category,
      description: d.description ?? "",
      media_id: mediaId,
      fallback_image_url: mediaId ? null : (d.image ?? null),
      fallback_image_alt: d.imageAlt ?? "",
      map_query: d.mapQuery ?? null,
      is_featured: Boolean(mediaId),
      is_published: true,
      sort_order: index + 1,
    });
  });

  mockData.destinations.forEach((d, index) => {
    destinationRows.push({
      id: d.id,
      region_id: d.regionId,
      city_id: d.cityId,
      name: d.name,
      category: d.category,
      description: d.description ?? "",
      media_id: null,
      fallback_image_url: d.image ?? null,
      fallback_image_alt: d.imageAlt ?? "",
      map_query: d.mapQuery ?? `${d.name} Indonesia`,
      is_featured: !duplicateJawaIds.has(d.id),
      is_published: !duplicateJawaIds.has(d.id),
      sort_order: 1000 + index + 1,
    });
  });

  // -------------------------------------------------------------------------
  // 4. Packages & Package-Destination Links
  // -------------------------------------------------------------------------
  const packageRows = mockData.packages.map((p, index) => {
    const { days, nights } = parseDuration(p.duration);
    return {
      id: p.id,
      region_id: p.regionId,
      city_id: p.cityId,
      name: p.name,
      type: p.type,
      duration_label: p.duration,
      duration_days: days,
      duration_nights: nights,
      price_display: p.price,
      price_amount: null,
      departure_summary: p.departure,
      availability_label: p.availability,
      min_pax: p.type === "private" ? 2 : 1,
      max_pax: null,
      media_id: null,
      fallback_image_url: p.image,
      description: p.description,
      is_featured: true,
      is_published: true,
      sort_order: index + 1,
    };
  });

  const packageDestinationRows = [];
  for (const pkg of packageRows) {
    const matchingDests = destinationRows
      .filter((d) => d.region_id === pkg.region_id && d.is_published)
      .slice(0, 3);
    matchingDests.forEach((d, idx) => {
      packageDestinationRows.push({
        package_id: pkg.id,
        destination_id: d.id,
        day_number: idx + 1,
        sort_order: idx + 1,
      });
    });
  }

  // -------------------------------------------------------------------------
  // 5. Industry Programs, Sites & Mapping
  // -------------------------------------------------------------------------
  const programDescMap = new Map(
    (javaCatalogs.industry ?? []).map((item) => [item.name, item.description]),
  );

  const programEntries = Object.entries(industryLocations.programs);
  const industryProgramRows = programEntries.map(([name], index) => ({
    id: slugify(name),
    name,
    description: programDescMap.get(name) ?? null,
    sort_order: index + 1,
    is_published: true,
  }));

  const industrySiteRows = Object.entries(industryLocations.sites).map(
    ([id, site]) => {
      const photo = industryPhotos[id];
      const mediaId = photo
        ? registerMedia({
            url: photo.image,
            altText: `Foto ${site.name}`,
            caption: photo.caption ?? null,
            title: photo.title ?? null,
            author: photo.author ?? null,
            sourceUrl: photo.source ?? null,
            license: photo.license ?? null,
            licenseUrl: photo.licenseUrl ?? null,
          })
        : null;

      return {
        id,
        city_id: inferCityId(site.location),
        name: site.name,
        location_address: site.location,
        map_query: site.mapQuery ?? null,
        official_source_url: site.source ?? null,
        photo_reference_url: site.photoReference ?? null,
        note: site.note ?? null,
        media_id: mediaId,
        is_published: true,
      };
    },
  );

  const industryProgramSiteRows = [];
  for (const [programName, siteIds] of programEntries) {
    const programId = slugify(programName);
    siteIds.forEach((siteId, idx) => {
      industryProgramSiteRows.push({
        program_id: programId,
        site_id: siteId,
        sort_order: idx + 1,
      });
    });
  }

  // -------------------------------------------------------------------------
  // 6. Testimonials, Gallery, Catalog PDFs, Company, Contact, Legal
  // -------------------------------------------------------------------------
  const testimonialRows = mockData.testimonials.map((t, index) => ({
    id: t.id,
    package_id: null,
    name: t.name,
    quote: t.quote,
    trip_label: t.trip,
    rating: t.rating,
    is_demo: t.isDemo,
    is_published: true,
    visited_at: null,
    sort_order: index + 1,
  }));

  const galleryRows = featuredDestinationIdsForGallery.map((item, index) => ({
    id: deterministicUuid(`gallery:${item.destinationId}`),
    region_id: item.regionId,
    destination_id: item.destinationId,
    package_id: null,
    media_id: item.mediaId,
    title: item.title,
    caption: item.caption,
    taken_at: null,
    is_published: true,
    sort_order: index + 1,
  }));

  const catalogPdfRows = [
    {
      id: "kunjungan-industri-pulau-jawa",
      category: "industry",
      title: "Katalog Kunjungan Industri Pulau Jawa",
      file_url: "/katalog/kunjungan-industri-pulau-jawa.pdf",
      version: "1.0",
      is_published: true,
    },
    {
      id: "wisata-alam-pulau-jawa",
      category: "nature",
      title: "Katalog Wisata Alam Pulau Jawa",
      file_url: "/katalog/wisata-alam-pulau-jawa.pdf",
      version: "1.0",
      is_published: true,
    },
  ];

  const companyRows = [
    {
      id: true,
      name: mockData.company.name,
      story: mockData.company.story,
      vision: mockData.company.vision,
      mission: mockData.company.mission,
    },
  ];

  const contactRows = [
    {
      id: true,
      whatsapp: mockData.contact.whatsapp,
      email: mockData.contact.email,
      phone: mockData.contact.phone,
      address: mockData.contact.address,
      instagram: mockData.contact.instagram,
      hours: mockData.contact.hours,
    },
  ];

  const legalRows = mockData.legal.map((l, index) => ({
    id: l.id,
    title: l.title,
    document_number: null,
    status: l.status,
    url: l.url,
    is_published: true,
    sort_order: index + 1,
  }));

  const mediaRows = Array.from(mediaMap.values());

  // -------------------------------------------------------------------------
  // 7. Assemble Idempotent SQL File
  // -------------------------------------------------------------------------
  const sections = [
    `-- ============================================================================
-- MEPUTRIP SEED DATA (Generated by scripts/generate-seed.mjs)
-- Idempotent: aman dijalankan berulang kali (ON CONFLICT DO UPDATE).
-- ============================================================================

begin;
`,
    formatInsert(
      "media_assets",
      [
        "id",
        "storage_bucket",
        "storage_path",
        "url",
        "alt_text",
        "caption",
        "title",
        "author",
        "source_url",
        "license",
        "license_url",
      ],
      mediaRows,
      "id",
      [
        "url",
        "alt_text",
        "caption",
        "title",
        "author",
        "source_url",
        "license",
        "license_url",
      ],
    ),
    formatInsert(
      "regions",
      ["id", "name", "tagline", "description", "sort_order", "is_published"],
      regionRows,
      "id",
      ["name", "tagline", "description", "sort_order", "is_published"],
    ),
    formatInsert(
      "cities",
      [
        "id",
        "region_id",
        "name",
        "kind",
        "latitude",
        "longitude",
        "description",
        "is_published",
        "sort_order",
      ],
      cityRows,
      "id",
      [
        "region_id",
        "name",
        "kind",
        "latitude",
        "longitude",
        "description",
        "is_published",
        "sort_order",
      ],
    ),
    formatInsert(
      "destinations",
      [
        "id",
        "region_id",
        "city_id",
        "name",
        "category",
        "description",
        "media_id",
        "fallback_image_url",
        "fallback_image_alt",
        "map_query",
        "is_featured",
        "is_published",
        "sort_order",
      ],
      destinationRows,
      "id",
      [
        "region_id",
        "city_id",
        "name",
        "category",
        "description",
        "media_id",
        "fallback_image_url",
        "fallback_image_alt",
        "map_query",
        "is_featured",
        "is_published",
        "sort_order",
      ],
    ),
    formatInsert(
      "packages",
      [
        "id",
        "region_id",
        "city_id",
        "name",
        "type",
        "duration_label",
        "duration_days",
        "duration_nights",
        "price_display",
        "price_amount",
        "departure_summary",
        "availability_label",
        "min_pax",
        "max_pax",
        "media_id",
        "fallback_image_url",
        "description",
        "is_featured",
        "is_published",
        "sort_order",
      ],
      packageRows,
      "id",
      [
        "region_id",
        "city_id",
        "name",
        "type",
        "duration_label",
        "duration_days",
        "duration_nights",
        "price_display",
        "departure_summary",
        "availability_label",
        "min_pax",
        "fallback_image_url",
        "description",
        "is_featured",
        "is_published",
        "sort_order",
      ],
    ),
    formatInsert(
      "package_destinations",
      ["package_id", "destination_id", "day_number", "sort_order"],
      packageDestinationRows,
      "package_id, destination_id",
      ["day_number", "sort_order"],
    ),
    formatInsert(
      "industry_programs",
      ["id", "name", "description", "sort_order", "is_published"],
      industryProgramRows,
      "id",
      ["name", "description", "sort_order", "is_published"],
    ),
    formatInsert(
      "industry_sites",
      [
        "id",
        "city_id",
        "name",
        "location_address",
        "map_query",
        "official_source_url",
        "photo_reference_url",
        "note",
        "media_id",
        "is_published",
      ],
      industrySiteRows,
      "id",
      [
        "city_id",
        "name",
        "location_address",
        "map_query",
        "official_source_url",
        "photo_reference_url",
        "note",
        "media_id",
        "is_published",
      ],
    ),
    formatInsert(
      "industry_program_sites",
      ["program_id", "site_id", "sort_order"],
      industryProgramSiteRows,
      "program_id, site_id",
      ["sort_order"],
    ),
    formatInsert(
      "testimonials",
      [
        "id",
        "package_id",
        "name",
        "quote",
        "trip_label",
        "rating",
        "is_demo",
        "is_published",
        "visited_at",
        "sort_order",
      ],
      testimonialRows,
      "id",
      [
        "name",
        "quote",
        "trip_label",
        "rating",
        "is_demo",
        "is_published",
        "sort_order",
      ],
    ),
    formatInsert(
      "documentation_gallery",
      [
        "id",
        "region_id",
        "destination_id",
        "package_id",
        "media_id",
        "title",
        "caption",
        "taken_at",
        "is_published",
        "sort_order",
      ],
      galleryRows,
      "id",
      [
        "region_id",
        "destination_id",
        "media_id",
        "title",
        "caption",
        "is_published",
        "sort_order",
      ],
    ),
    formatInsert(
      "catalog_pdfs",
      ["id", "category", "title", "file_url", "version", "is_published"],
      catalogPdfRows,
      "id",
      ["category", "title", "file_url", "version", "is_published"],
    ),
    formatInsert(
      "company_profile",
      ["id", "name", "story", "vision", "mission"],
      companyRows,
      "id",
      ["name", "story", "vision", "mission"],
    ),
    formatInsert(
      "contact_settings",
      ["id", "whatsapp", "email", "phone", "address", "instagram", "hours"],
      contactRows,
      "id",
      ["whatsapp", "email", "phone", "address", "instagram", "hours"],
    ),
    formatInsert(
      "legal_documents",
      [
        "id",
        "title",
        "document_number",
        "status",
        "url",
        "is_published",
        "sort_order",
      ],
      legalRows,
      "id",
      ["title", "status", "url", "is_published", "sort_order"],
    ),
    `commit;\n`,
  ];

  const outPath = path.join(rootDir, "supabase", "002_seed_data.sql");
  await fs.writeFile(outPath, sections.filter(Boolean).join("\n\n"), "utf8");

  console.log("Seed SQL generated:", outPath);
  console.log({
    media_assets: mediaRows.length,
    regions: regionRows.length,
    cities: cityRows.length,
    destinations: destinationRows.length,
    packages: packageRows.length,
    package_destinations: packageDestinationRows.length,
    industry_programs: industryProgramRows.length,
    industry_sites: industrySiteRows.length,
    industry_program_sites: industryProgramSiteRows.length,
    testimonials: testimonialRows.length,
    documentation_gallery: galleryRows.length,
    catalog_pdfs: catalogPdfRows.length,
    legal_documents: legalRows.length,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
