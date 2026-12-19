// Parsers for pasting many itinerary days / fasilitas at once.

export interface ParsedDay {
  day_number: number;
  title: string;
  activities: string;
}

// "Hari 1: Judul", "Hari ke-2 - Judul", "Day 3. Judul", "H4 – Judul"
const DAY_HEADER =
  /^(?:hari(?:\s+ke)?|day|h)\s*-?\s*(\d{1,2})\s*(?:[:.\-–—)]\s*)?(.*)$/i;
// "- item", "• item", "1. item", "2) item", "✓ item"
const BULLET = /^\s*(?:[-*•·✓✔✗✘]+|\d{1,3}[.)])\s*/;

function clean(line: string) {
  return line.replace(BULLET, "").trim();
}

/**
 * Turns pasted text into itinerary days.
 * - A line like "Hari 2: Bromo sunrise" starts day 2 with that title; the
 *   lines below it (bullets stripped) become its activities.
 * - Text without any "Hari N" header becomes one day per non-empty line,
 *   numbered from 1, with the line as the title.
 */
export function parseItinerary(text: string): ParsedDay[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const hasHeaders = lines.some((l) => DAY_HEADER.test(l));
  if (!hasHeaders) {
    return lines
      .map(clean)
      .filter(Boolean)
      .map((title, i) => ({ day_number: i + 1, title, activities: "" }));
  }

  const days: ParsedDay[] = [];
  let current: { day_number: number; title: string; body: string[] } | null =
    null;
  const flush = () => {
    if (!current) return;
    const body = current.body.filter(Boolean);
    // A header without its own title borrows the first activity line.
    const title = current.title || body.shift() || `Hari ${current.day_number}`;
    days.push({
      day_number: current.day_number,
      title,
      activities: body.join("\n"),
    });
  };
  for (const line of lines) {
    const match = DAY_HEADER.exec(line);
    if (match) {
      flush();
      current = {
        day_number: Number(match[1]),
        title: clean(match[2]),
        body: [],
      };
    } else if (current) {
      current.body.push(clean(line));
    }
  }
  flush();

  // Keep the last entry when a day number is pasted twice.
  const byDay = new Map(days.map((d) => [d.day_number, d]));
  return [...byDay.values()].sort((a, b) => a.day_number - b.day_number);
}

/** One fasilitas per line; bullets/numbering stripped, blanks and duplicates dropped. */
export function parseLines(text: string): string[] {
  const seen = new Set<string>();
  const items: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const item = clean(raw);
    const key = item.toLowerCase();
    if (!item || seen.has(key)) continue;
    seen.add(key);
    items.push(item);
  }
  return items;
}
