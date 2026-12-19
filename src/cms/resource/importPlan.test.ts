import { describe, expect, it } from "vitest";
import { parseCsv } from "../csv";
import { planImport, templateHeaders } from "./importPlan";
import { destinationsResource, type DestinationRow } from "./destinations";

const ctx = {
  regions: [
    { id: "jawa", name: "Jawa" },
    { id: "bali", name: "Bali" },
  ],
  cities: [
    { id: "bandung", region_id: "jawa", name: "Bandung" },
    { id: "ubud", region_id: "bali", name: "Ubud" },
  ],
};
const existing = [
  { id: "bandung-kawah-putih", category: "Alam" },
] as unknown as DestinationRow[];

describe("CSV import plan", () => {
  it("maps headers by label prefix and select cells by label", () => {
    const plan = planImport(
      destinationsResource,
      ctx,
      existing,
      parseCsv(
        "Nama;Kategori;Wilayah;Kota;Publish di web;Foto;Catatan\n" +
          "Monkey Forest;Budaya;Bali;Ubud;tidak;https://x.test/a.jpg;abc\n",
      ),
    );
    expect(plan.columns.map((c) => c.target)).toEqual([
      "Nama Destinasi",
      "Kategori",
      "Wilayah",
      "Kota / Kawasan",
      "Publish di web",
      "Foto",
      null,
    ]);
    const [row] = plan.rows;
    expect(row.status).toBe("new");
    expect(row.id).toBe("ubud-monkey-forest");
    expect(row.form).toMatchObject({
      region_id: "bali",
      city_id: "ubud",
      category: "Budaya",
      is_published: false,
    });
    expect(row.photo).toBe("https://x.test/a.jpg");
  });

  it("reports existing ids, duplicates and invalid cells per line", () => {
    const plan = planImport(
      destinationsResource,
      ctx,
      existing,
      parseCsv(
        "Nama Destinasi,Kategori,Wilayah,Kota / Kawasan,Foto\n" +
          "Kawah Putih,Alam,Jawa,Bandung,\n" +
          "Tebing,Alam,Jawa,Bandung,\n" +
          "Tebing,Alam,Jawa,Bandung,\n" +
          "Pantai,Bahari,Sumatra,Medan,foto.jpg\n" +
          ",Alam,Jawa,Bandung,\n",
      ),
    );
    expect(plan.rows.map((r) => [r.line, r.status])).toEqual([
      [2, "exists"],
      [3, "new"],
      [4, "error"],
      [5, "error"],
      [6, "error"],
    ]);
    expect(plan.rows[3].message).toContain('Wilayah "Sumatra" tidak dikenal');
    expect(plan.rows[3].message).toContain("Foto harus URL");
    expect(plan.rows[4].message).toContain("Nama Destinasi kosong");
  });

  it("offers the field labels as a template", () => {
    expect(templateHeaders(destinationsResource)).toContain("Foto (URL)");
  });
});
