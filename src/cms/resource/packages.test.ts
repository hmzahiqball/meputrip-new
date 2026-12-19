import { describe, expect, it } from "vitest";
import { parseDuration } from "./packages";

describe("parseDuration", () => {
  it("reads days and nights from the label", () => {
    expect(parseDuration("3 hari · 2 malam")).toEqual({ days: 3, nights: 2 });
    expect(parseDuration("4D3N · 4 Days 3 Nights")).toEqual({
      days: 4,
      nights: 3,
    });
  });

  it("leaves missing parts null", () => {
    expect(parseDuration("1 hari")).toEqual({ days: 1, nights: null });
    expect(parseDuration("Fleksibel")).toEqual({ days: null, nights: null });
  });
});
