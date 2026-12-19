import { describe, expect, it } from "vitest";
import { parseItinerary, parseLines } from "./bulkText";

describe("parseItinerary", () => {
  it("splits pasted days with titles and bullet activities", () => {
    const text = `Hari 1: Kedatangan & City Tour
- Jemput di bandara
- Check-in hotel

Hari ke-2 - Bromo Sunrise
• Berangkat 02.00
• Penanjakan

Day 3. Pulang`;
    expect(parseItinerary(text)).toEqual([
      {
        day_number: 1,
        title: "Kedatangan & City Tour",
        activities: "Jemput di bandara\nCheck-in hotel",
      },
      {
        day_number: 2,
        title: "Bromo Sunrise",
        activities: "Berangkat 02.00\nPenanjakan",
      },
      { day_number: 3, title: "Pulang", activities: "" },
    ]);
  });

  it("uses the first activity as title when a header has none", () => {
    expect(parseItinerary("Hari 1\nSnorkeling di Gili\nMakan siang")).toEqual([
      { day_number: 1, title: "Snorkeling di Gili", activities: "Makan siang" },
    ]);
    expect(parseItinerary("Hari 4:")).toEqual([
      { day_number: 4, title: "Hari 4", activities: "" },
    ]);
  });

  it("treats header-less text as one day per line", () => {
    expect(parseItinerary("1. Tiba di Labuan Bajo\n\n2. Pulau Padar")).toEqual([
      { day_number: 1, title: "Tiba di Labuan Bajo", activities: "" },
      { day_number: 2, title: "Pulau Padar", activities: "" },
    ]);
  });

  it("does not mistake words starting with h for day headers", () => {
    const days = parseItinerary("Hari 1: Hiking\nHotel check-in");
    expect(days).toEqual([
      { day_number: 1, title: "Hiking", activities: "Hotel check-in" },
    ]);
  });

  it("keeps the last copy of a repeated day and sorts by day", () => {
    expect(
      parseItinerary("Hari 2: B\nHari 1: A\nHari 2: B revisi").map((d) => [
        d.day_number,
        d.title,
      ]),
    ).toEqual([
      [1, "A"],
      [2, "B revisi"],
    ]);
  });
});

describe("parseLines", () => {
  it("strips bullets and numbering, drops blanks and duplicates", () => {
    expect(
      parseLines(
        "- Transportasi AC\n• Tiket masuk\n\n3) Makan 3x\n✓ tiket masuk",
      ),
    ).toEqual(["Transportasi AC", "Tiket masuk", "Makan 3x"]);
  });
});
