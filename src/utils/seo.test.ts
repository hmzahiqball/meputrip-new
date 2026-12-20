import { describe, expect, it } from "vitest";
import {
  buildRobotsTxt,
  buildSitemapXml,
  DEFAULT_SEO,
  resolveSeoMetadata,
} from "./seo";
import { mockData } from "../data/mock";

describe("Google SEO metadata & JSON-LD", () => {
  it("forces noindex, nofollow and removes JSON-LD on hidden CMS route", () => {
    const meta = resolveSeoMetadata({ page: "__cms__", anchor: "" }, mockData);
    expect(meta.robots).toBe("noindex, nofollow, noarchive");
    expect(meta.canonicalUrl).toBeNull();
    expect(meta.jsonLd).toBeNull();
  });

  it("generates TravelAgency and TouristTrip JSON-LD on public catalog pages", () => {
    const meta = resolveSeoMetadata(
      { page: "pesan-perjalanan", anchor: "" },
      mockData,
    );
    expect(meta.robots).toBe("index, follow");
    expect(meta.canonicalUrl).toBe(DEFAULT_SEO.siteUrl);

    const graph = (meta.jsonLd?.["@graph"] as Array<Record<string, unknown>>) ?? [];
    const agency = graph.find((n) => n["@type"] === "TravelAgency");
    const list = graph.find((n) => n["@type"] === "ItemList");
    expect(agency).toBeTruthy();
    expect(agency?.legalName).toBe("PT Mepu Trip Travel");
    expect(list).toBeTruthy();
    expect(list?.numberOfItems).toBe(mockData.packages.length);
  });

  it("builds targeted title and description for region and city catalog drilldowns", () => {
    const meta = resolveSeoMetadata(
      {
        page: "pesan-perjalanan",
        anchor: "destinasi",
        region: "jawa",
        city: "bandung",
      },
      mockData,
    );
    expect(meta.title).toContain("Bandung");
    expect(meta.title).toContain("Jawa");
    expect(meta.canonicalUrl).toContain("#/pesan-perjalanan/jawa/bandung");
  });

  it("applies custom SEO overrides configured from CMS", () => {
    const meta = resolveSeoMetadata(
      { page: "kunjungan-industri", anchor: "" },
      {
        ...mockData,
        seo: {
          ...DEFAULT_SEO,
          siteUrl: "https://meputrip.com/",
          googleSiteVerification: "abc123verify",
          pageOverrides: {
            "kunjungan-industri": {
              title: "Paket Kunjungan Industri Kampus Terbaik",
              description: "Deskripsi kustom dari CMS.",
            },
          },
        },
      },
    );
    expect(meta.title).toBe("Paket Kunjungan Industri Kampus Terbaik");
    expect(meta.description).toBe("Deskripsi kustom dari CMS.");
    expect(meta.canonicalUrl).toBe("https://meputrip.com/#/kunjungan-industri");
    expect(meta.googleSiteVerification).toBe("abc123verify");
  });

  it("generates robots.txt blocking CMS routes and valid sitemap.xml", () => {
    const robots = buildRobotsTxt("https://meputrip.com");
    expect(robots).toContain("Disallow: /studio-mepu-dev");
    expect(robots).toContain("Sitemap: https://meputrip.com/sitemap.xml");

    const sitemap = buildSitemapXml("https://meputrip.com");
    expect(sitemap).toContain("<loc>https://meputrip.com/</loc>");
    expect(sitemap).toContain("<loc>https://meputrip.com/#/kunjungan-industri</loc>");
  });
});
