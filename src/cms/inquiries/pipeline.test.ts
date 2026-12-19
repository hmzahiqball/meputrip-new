import { describe, expect, it } from "vitest";
import { parseCsv, toCsv } from "../csv";
import { isOverdue, replyText, timeAgo, type InquiryRow } from "./pipeline";

const now = Date.parse("2026-12-19T10:00:00Z");
const row: InquiryRow = {
  id: "1",
  customer_name: "Rina",
  destination_or_topic: "Bromo",
  people_count: 4,
  planned_month: "Maret 2027",
  notes: null,
  source_page: null,
  status: "new",
  admin_notes: null,
  created_at: "2026-12-18T08:00:00Z",
};

describe("inquiry pipeline", () => {
  it("flags new inquiries older than a day", () => {
    expect(isOverdue(row, now)).toBe(true);
    expect(isOverdue({ ...row, status: "contacted" }, now)).toBe(false);
    expect(isOverdue({ ...row, created_at: "2026-12-19T09:00:00Z" }, now)).toBe(
      false,
    );
  });

  it("formats age", () => {
    expect(timeAgo("2026-12-19T09:55:00Z", now)).toBe("5 mnt lalu");
    expect(timeAgo("2026-12-18T08:00:00Z", now)).toBe("1 hari lalu");
  });

  it("fills reply templates from the inquiry", () => {
    const text = replyText("greet", row);
    expect(text).toContain("Halo Kak Rina");
    expect(text).toContain("Bromo (4 orang, rencana Maret 2027)");
    expect(replyText("followup", { ...row, customer_name: " " })).toMatch(
      /^Halo Kak, /,
    );
  });
});

describe("csv", () => {
  it("round-trips quotes, separators and newlines", () => {
    const csv = toCsv(
      [{ a: 'Kata "kutip"', b: "x,y\nz" }],
      [
        { header: "A", value: (r) => r.a },
        { header: "B", value: (r) => r.b },
      ],
    );
    expect(parseCsv(csv)).toEqual([
      ["A", "B"],
      ['Kata "kutip"', "x,y\nz"],
    ]);
  });

  it("reads a tab-separated paste from a spreadsheet", () => {
    expect(parseCsv("Nama\tKota\nCurug, Cimahi\tBandung\n")).toEqual([
      ["Nama", "Kota"],
      ["Curug, Cimahi", "Bandung"],
    ]);
  });

  it("detects semicolon files and skips blank lines", () => {
    expect(parseCsv("nama;kota\r\nKawah Putih;bandung\r\n\r\n")).toEqual([
      ["nama", "kota"],
      ["Kawah Putih", "bandung"],
    ]);
  });
});
