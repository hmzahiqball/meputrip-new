import { useState, type FormEvent } from "react";
import { ArrowUpRight, Copy, Check, Send } from "lucide-react";
import Modal from "./Modal";
import { config, isSupabaseConfigured } from "../config/site";

// "2026-03" → "Maret 2026"; type="month" gives YYYY-MM even where the
// browser falls back to a plain text input, so guard the format.
function formatMonth(value: string) {
  const [year, month] = value.split("-").map(Number);
  if (!year || !month) return value;
  return new Date(year, month - 1).toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
  });
}

export default function Inquiry({
  initial,
  number,
  onClose,
}: {
  initial: string;
  number: string;
  onClose: () => void;
}) {
  const [message, setMessage] = useState(""),
    [copied, setCopied] = useState(false),
    [saved, setSaved] = useState(false);
  const validNumber = /^[1-9]\d{7,14}$/.test(number);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const name = String(formData.get("name") || "").trim();
    const destination = String(formData.get("destination") || "").trim();
    const people = Number(formData.get("people") || 1);
    const date = String(formData.get("date") || "").trim();
    const notes = String(formData.get("notes") || "").trim();

    const text = [
      name ? `Halo Meputrip, saya ${name}.` : "Halo Meputrip.",
      `Saya ingin konsultasi ${destination} untuk ${people} orang${date ? `, rencana ${formatMonth(date)}` : ""}.`,
      notes ? `Catatan: ${notes}.` : "",
      "Mohon informasi itinerary, biaya, dan ketersediaan.",
    ]
      .filter(Boolean)
      .join(" ");
    setMessage(text);

    // Open WhatsApp synchronously inside the submit gesture so popup blockers
    // allow it; the preview below stays as a fallback link.
    if (validNumber) {
      window.open(
        `https://wa.me/${number}?text=${encodeURIComponent(text)}`,
        "_blank",
        "noopener",
      );
    }

    if (config.dataSource === "supabase" && isSupabaseConfigured()) {
      // Fire-and-forget: recording the lead must never delay or block WhatsApp.
      void import("../services/supabase")
        .then(({ getSupabaseClient }) =>
          getSupabaseClient()
            .from("inquiries")
            .insert({
              customer_name: name.slice(0, 80),
              destination_or_topic: destination.slice(0, 150),
              people_count: Math.min(500, Math.max(1, people || 1)),
              planned_month: date,
              notes: notes.slice(0, 1000),
              source_page: window.location.hash || "#/",
            }),
        )
        .then(({ error }) => {
          if (!error) setSaved(true);
        })
        .catch(() => {});
    }
  }

  return (
    <Modal title="Perjalananmu, caramu." onClose={onClose}>
      <p className="muted">
        Ceritakan rencanamu. Susun pesan konsultasi untuk tim Meputrip.
      </p>
      <form className="inquiry-form" onSubmit={submit}>
        <label>
          Nama (opsional)
          <input
            name="name"
            maxLength={80}
            placeholder="Nama Anda"
            autoComplete="name"
          />
        </label>
        <label>
          Tujuan perjalanan
          <input
            name="destination"
            required
            defaultValue={initial}
            placeholder="Misalnya: Ubud, Bali"
            maxLength={150}
          />
        </label>
        <div className="form-row">
          <label>
            Jumlah peserta
            <input
              name="people"
              type="number"
              min="1"
              max="100"
              defaultValue="2"
              required
            />
          </label>
          <label>
            Rencana keberangkatan (opsional)
            <input name="date" type="month" />
          </label>
        </div>
        <label>
          Catatan (opsional)
          <textarea
            name="notes"
            placeholder="Durasi, preferensi, atau kebutuhan khusus"
            maxLength={1000}
          />
        </label>
        <button className="btn red" type="submit">
          {validNumber ? "Kirim lewat WhatsApp" : "Susun pesan konsultasi"}{" "}
          <Send size={16} />
        </button>
      </form>
      {message && (
        <div className="message-preview" role="status">
          <strong>
            {validNumber
              ? "WhatsApp dibuka di tab baru. Belum terbuka? Klik tombol di bawah."
              : "Mode demo — kontak WhatsApp belum diatur"}
          </strong>
          <p>{message}</p>
          {validNumber ? (
            <a
              className="btn olive-btn"
              href={`https://wa.me/${number}?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noreferrer"
            >
              Buka WhatsApp <ArrowUpRight size={16} />
            </a>
          ) : (
            <button
              className="btn outline-dark"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(message);
                  setCopied(true);
                } catch {
                  setCopied(false);
                }
              }}
            >
              {copied ? "Pesan disalin" : "Salin pesan"}{" "}
              {copied ? <Check size={16} /> : <Copy size={16} />}
            </button>
          )}
          <small>
            {saved
              ? "Permintaan tercatat untuk tim Meputrip. "
              : "Formulir ini tidak menyimpan atau mengirim data secara otomatis. "}
            {validNumber
              ? "Pengiriman dilakukan sendiri melalui WhatsApp."
              : "Anda dapat menyalin pesan sebagai demo."}
          </small>
        </div>
      )}
    </Modal>
  );
}
