import { describe, expect, it } from "vitest";
import { buildLibrary, isUnused, type AssetRow } from "./library";

const now = Date.parse("2026-12-19T10:00:00Z");
const old = "2026-11-01T00:00:00Z";
const base = "https://abc.supabase.co/storage/v1/object/public/meputrip-assets";
const asset = (id: string, path: string | null): AssetRow => ({
  id,
  url: path ? `${base}/${path}` : "https://commons.wikimedia.org/x.jpg",
  alt_text: "",
  author: null,
  license: null,
  storage_bucket: path ? "meputrip-assets" : null,
  storage_path: path,
  created_at: old,
});

describe("media library", () => {
  const assets = [
    asset("a", "destinations/1-a.webp"),
    asset("b", "packages/2-b.webp"),
    asset("c", null),
  ];
  const refs = [
    { kind: "Destinasi", label: "Kawah Putih", mediaId: "a" },
    { kind: "Galeri", label: "Bromo", mediaId: "a" },
    { kind: "Testimoni", label: "Rina", url: `${base}/testimonials/3-c.jpg` },
    { kind: "Legal", label: "NIB", url: `${base}/legal/4-nib%20scan.pdf` },
  ];
  const files = [
    { path: "destinations/1-a.webp", size: 1, created_at: old },
    { path: "packages/2-b.webp", size: 1, created_at: old },
    { path: "testimonials/3-c.jpg", size: 1, created_at: old },
    { path: "legal/4-nib scan.pdf", size: 1, created_at: old },
    { path: "gallery/5-lost.webp", size: 9, created_at: old },
    {
      path: "gallery/6-fresh.webp",
      size: 9,
      created_at: "2026-12-19T09:00:00Z",
    },
  ];

  it("counts usage per asset", () => {
    const lib = buildLibrary(assets, refs, files, now);
    expect(lib.assets.map((a) => [a.id, a.usedBy.length])).toEqual([
      ["a", 2],
      ["b", 0],
      ["c", 0],
    ]);
    expect(lib.assets.filter(isUnused).map((a) => a.id)).toEqual(["b", "c"]);
  });

  it("finds stored files nothing points at, sparing fresh uploads", () => {
    const lib = buildLibrary(assets, refs, files, now);
    expect(lib.orphans.map((f) => f.path)).toEqual(["gallery/5-lost.webp"]);
    expect(lib.recentOrphans).toBe(1);
  });
});
