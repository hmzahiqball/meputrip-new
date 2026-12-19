import { useState, type FormEvent } from "react";
import { ArrowUpRight, Copy, Check, Send } from "lucide-react";
import Modal from "./Modal";
import { config, isSupabaseConfigured } from "../config/site";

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

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const name = String(formData.get("name") || "").trim();
    const destination = String(formData.get("destination") || "").trim();
    const people = Number(formData.get("people") || 1);
    const date = String(formData.get("date") || "").trim();
    const notes = String(formData.get("notes") || "").trim();

    setMessage(
      `Halo Meputrip, saya ${name}. Saya ingin konsultasi ${destination} untuk ${people} orang, rencana ${date}. Catatan: ${notes || "-"}. Mohon informasi itinerary, biaya, dan ketersediaan.`,
    );

    if (config.dataSource === "supabase" && isSupabaseConfigured()) {
      try {
        const { getSupabaseClient } = await import("../services/supabase");
        const supabase = getSupabaseClient();
        const { error } = await supabase.from("inquiries").insert({
          customer_name: name.slice(0, 80),
          destination_or_topic: destination.slice(0, 150),
          people_count: Math.min(500, Math.max(1, people || 1)),
          planned_month: date,
          notes: notes.slice(0, 1000),
          source_page: window.location.hash || "#/",
        });
        if (!error) setSaved(true);
      } catch {
        // Non-blocking: WhatsApp / copy message flow remains usable even if insert fails.
      }
    }
  }

  return (
    <Modal title="Perjalananmu, caramu." onClose={onClose}>
      <p className="muted">
        Ceritakan rencanamu. Susun pesan konsultasi untuk tim Meputrip.
      </p>
      <form className="inquiry-form" onSubmit={submit}>
        <label>
          Nama
          <input
            name="name"
            required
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
            Rencana keberangkatan
            <input name="date" type="month" required />
          </label>
        </div>
        <label>
          Catatan
          <textarea
            name="notes"
            placeholder="Durasi, preferensi, atau kebutuhan khusus"
            maxLength={1000}
          />
        </label>
        <button className="btn red" type="submit">
          Susun pesan konsultasi <Send size={16} />
        </button>
      </form>
      {message && (
        <div className="message-preview" role="status">
          <strong>
            {validNumber
              ? "Pesan siap dikirim"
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
