import { describe, expect, it } from "vitest";
import { canonicalLabel, labelOptions } from "./labels";

describe("category labels", () => {
  const existing = ["Alam", "alam", "Alam", "Budaya", " Bahari ", "Budaya"];

  it("lists each label once in its most-used spelling, most-used first", () => {
    expect(labelOptions(existing)).toEqual(["Alam", "Budaya", "Bahari"]);
  });

  it("snaps case/spacing variants to the existing label", () => {
    const options = labelOptions(existing);
    expect(canonicalLabel("  alam ", options)).toBe("Alam");
    expect(canonicalLabel("BAHARI", options)).toBe("Bahari");
    expect(canonicalLabel("Wisata  Kuliner", options)).toBe("Wisata Kuliner");
  });
});
