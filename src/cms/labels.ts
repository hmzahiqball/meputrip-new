const key = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

/** Distinct labels, each in its most-used spelling, most-used first. */
export function labelOptions(values: string[]): string[] {
  const counts = new Map<string, Map<string, number>>();
  for (const raw of values) {
    const label = raw.trim().replace(/\s+/g, " ");
    if (!label) continue;
    const spellings = counts.get(key(label)) ?? new Map<string, number>();
    spellings.set(label, (spellings.get(label) ?? 0) + 1);
    counts.set(key(label), spellings);
  }
  return [...counts.values()]
    .map((spellings) => {
      const [best] = [...spellings].sort((a, b) => b[1] - a[1]);
      const total = [...spellings.values()].reduce((sum, n) => sum + n, 0);
      return { label: best[0], total };
    })
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, "id"))
    .map((entry) => entry.label);
}

/**
 * Snaps typed input to an existing label that differs only in case or
 * spacing ("alam " → "Alam"), so the public category filter does not split.
 * New labels are kept as typed (trimmed).
 */
export function canonicalLabel(input: string, options: string[]): string {
  const typed = input.trim().replace(/\s+/g, " ");
  return options.find((option) => key(option) === key(typed)) ?? typed;
}
