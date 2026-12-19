export type InquiryStatus =
  "new" | "contacted" | "quoted" | "booked" | "archived";

export interface InquiryRow {
  id: string;
  customer_name: string;
  destination_or_topic: string;
  people_count: number;
  planned_month: string;
  notes: string | null;
  source_page: string | null;
  status: InquiryStatus;
  admin_notes: string | null;
  created_at: string;
  updated_at?: string;
}

export const STATUSES: Array<{ id: InquiryStatus; label: string }> = [
  { id: "new", label: "Baru" },
  { id: "contacted", label: "Dihubungi" },
  { id: "quoted", label: "Penawaran" },
  { id: "booked", label: "Booking" },
  { id: "archived", label: "Arsip" },
];

export const statusLabel = (status: InquiryStatus) =>
  STATUSES.find((s) => s.id === status)?.label ?? status;

/** Still being worked on (shown by default). */
export const isActive = (status: InquiryStatus) =>
  status !== "booked" && status !== "archived";

/** A new inquiry nobody answered within a day. */
export function isOverdue(row: InquiryRow, now = Date.now()) {
  return (
    row.status === "new" &&
    now - new Date(row.created_at).getTime() > 24 * 60 * 60 * 1000
  );
}

export function timeAgo(iso: string, now = Date.now()) {
  const minutes = Math.max(
    0,
    Math.round((now - new Date(iso).getTime()) / 60000),
  );
  if (minutes < 1) return "baru saja";
  if (minutes < 60) return `${minutes} mnt lalu`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} hari lalu`;
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export type TemplateId = "greet" | "quote" | "booking" | "followup";

export const TEMPLATES: Array<{ id: TemplateId; label: string }> = [
  { id: "greet", label: "Sapaan & tanya detail" },
  { id: "quote", label: "Kirim penawaran" },
  { id: "booking", label: "Konfirmasi booking" },
  { id: "followup", label: "Follow-up" },
];

/** Template that fits the inquiry's current stage. */
export function suggestedTemplate(status: InquiryStatus): TemplateId {
  if (status === "new") return "greet";
  if (status === "contacted") return "quote";
  if (status === "booked") return "booking";
  return "followup";
}

function details(row: InquiryRow) {
  const parts = [row.destination_or_topic.trim() || "perjalanan"];
  if (row.people_count) parts.push(`${row.people_count} orang`);
  if (row.planned_month?.trim())
    parts.push(`rencana ${row.planned_month.trim()}`);
  return parts;
}

export function replyText(
  template: TemplateId,
  row: InquiryRow,
  brand = "Mepu Trip",
) {
  const name = row.customer_name.trim();
  const hi = name && name !== "-" ? `Halo Kak ${name}` : "Halo Kak";
  const [topic, ...rest] = details(row);
  const summary = rest.length ? `${topic} (${rest.join(", ")})` : topic;
  switch (template) {
    case "greet":
      return `${hi}, terima kasih sudah menghubungi ${brand} 🙏\n\nKami sudah menerima permintaan untuk ${summary}. Supaya penawarannya pas, boleh kami tahu titik keberangkatan dan kisaran budget per orang?`;
    case "quote":
      return `${hi}, berikut penawaran untuk ${summary}:\n\n• Harga: Rp … / orang\n• Termasuk: …\n• Itinerary: …\n\nPenawaran berlaku 7 hari. Kabari kami jika ada yang ingin disesuaikan ya.`;
    case "booking":
      return `${hi}, terima kasih sudah booking ${topic} bersama ${brand}! 🎉\n\nUntuk konfirmasi, mohon kirimkan data peserta dan bukti DP. Detail keberangkatan akan kami kirim paling lambat H-3.`;
    case "followup":
      return `${hi}, kami ingin menindaklanjuti rencana ${summary}. Apakah masih berminat? Kami bisa bantu sesuaikan jadwal atau budgetnya.`;
  }
}

/** wa.me without a number: WhatsApp asks which chat to send the text to. */
export const whatsappShareUrl = (text: string) =>
  `https://wa.me/?text=${encodeURIComponent(text)}`;
