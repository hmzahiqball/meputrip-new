import { useState } from "react";
import { assetUrl } from "../utils/assetUrl";
import Reveal from "../components/Reveal";
import Modal from "../components/Modal";
import {
  ArrowUpRight,
  Route,
  Leaf,
  Users,
  MessageCircle,
  ShieldCheck,
  FileText,
  Image as ImageIcon,
} from "lucide-react";
import type { LegalDocument, TravelData } from "../types/travel";
import { photos } from "../data/mock";
import PageIntro from "../components/PageIntro";

function isSafeLegalUrl(url: string): boolean {
  return (
    /^https:\/\//.test(url) ||
    /^\/legalitas\/[a-z0-9][a-z0-9._-]*\.(pdf|jpg|jpeg|png|webp)$/i.test(url)
  );
}

function isLegalImage(doc: LegalDocument): boolean {
  return (
    doc.fileType === "image" ||
    /\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(doc.url)
  );
}

export default function ProfilePage({ data }: { data: TravelData }) {
  const [previewDoc, setPreviewDoc] = useState<LegalDocument | null>(null);
  const advantages = [
    {
      icon: Route,
      title: "Rute mengikuti ritmemu",
      text: "Draft layanan: itinerary fleksibel sesuai waktu dan preferensi perjalanan.",
    },
    {
      icon: Users,
      title: "Teman di perjalanan",
      text: "Draft layanan: pendamping dan koordinasi perjalanan sesuai paket.",
    },
    {
      icon: MessageCircle,
      title: "Mulai dari percakapan",
      text: "Draft layanan: konsultasikan tujuan, kebutuhan, dan anggaran lebih awal.",
    },
    {
      icon: ShieldCheck,
      title: "Informasi yang terbuka",
      text: "Draft layanan: detail biaya dan fasilitas dikonfirmasi sebelum pemesanan.",
    },
  ];
  return (
    <>
      <PageIntro
        number="02"
        label="PROFIL MEPU"
        title="Kenali teman"
        accent="perjalananmu."
        description="Lebih dekat dengan Mepu, cerita di balik perjalanan, dan cara kami menjelajahi Indonesia."
      />
      <section className="section about" id="tentang">
        <Reveal className="about-image">
          <img
            src={assetUrl(photos.bali)}
            alt="Foto ilustrasi suasana alam Bali"
            loading="lazy"
          />
          <span className="photo-caption">A LITTLE CLOSER TO INDONESIA.</span>
        </Reveal>
        <Reveal className="about-copy">
          <p className="eyebrow olive">KENAL LEBIH DEKAT / DRAFT PROFIL</p>
          <h2>
            Perjalanan baik
            <br />
            dimulai dengan
            <br />
            <em>rasa ingin tahu.</em>
          </h2>
          <p>{data.company.story}</p>
          <div className="vision-mission">
            <div>
              <h3>Visi kami</h3>
              <p>{data.company.vision}</p>
            </div>
            <div>
              <h3>Misi kami</h3>
              <p>{data.company.mission}</p>
            </div>
          </div>
          <a className="text-link" href="#/profil-mepu/kontak">
            Mari berkenalan <ArrowUpRight size={15} />
          </a>
        </Reveal>
      </section>
      <section className="section values">
        <Reveal className="section-heading">
          <div>
            <p className="eyebrow olive">THE WAY WE TRAVEL / DRAFT LAYANAN</p>
            <h2>
              Detail kecil.
              <br />
              Pengalaman berarti.
            </h2>
          </div>
          <Leaf size={44} strokeWidth={1} />
        </Reveal>
        <div className="values-grid">
          {advantages.map((v) => (
            <Reveal as="article" key={v.title}>
              <v.icon size={26} strokeWidth={1.3} />
              <h3>{v.title}</h3>
              <p>{v.text}</p>
            </Reveal>
          ))}
        </div>
      </section>
      <Reveal as="section" className="section legal" id="legalitas">
        <div>
          <p className="eyebrow olive">COMPANY INFORMATION</p>
          <h2>Legalitas perusahaan</h2>
          <p>Identitas badan usaha dan dokumen perusahaan untuk publik.</p>
        </div>
        <div>
          {data.legal.map((doc) => {
            const hasFile = isSafeLegalUrl(doc.url);
            const isImg = hasFile && isLegalImage(doc);
            return (
              <Reveal as="article" key={doc.id}>
                <ShieldCheck size={22} />
                <div>
                  <h3>{doc.title}</h3>
                  {doc.documentNumber && (
                    <p className="legal-number">No. {doc.documentNumber}</p>
                  )}
                  <p>{doc.status}</p>
                  {isImg && (
                    <button
                      type="button"
                      className="legal-thumb-btn"
                      onClick={() => setPreviewDoc(doc)}
                      aria-label={`Lihat foto ${doc.title}`}
                    >
                      <img
                        src={assetUrl(doc.url)}
                        alt={doc.title}
                        loading="lazy"
                      />
                      <span>
                        <ImageIcon size={14} /> Lihat foto surat
                      </span>
                    </button>
                  )}
                  {hasFile && !isImg && (
                    <a
                      href={assetUrl(doc.url)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-link"
                    >
                      <FileText size={14} /> Lihat dokumen PDF{" "}
                      <ArrowUpRight size={14} />
                    </a>
                  )}
                </div>
              </Reveal>
            );
          })}
        </div>
      </Reveal>
      {previewDoc && (
        <Modal title={previewDoc.title} onClose={() => setPreviewDoc(null)}>
          <img
            className="modal-photo"
            src={assetUrl(previewDoc.url)}
            alt={previewDoc.title}
          />
          {previewDoc.documentNumber && (
            <p className="eyebrow olive">No. {previewDoc.documentNumber}</p>
          )}
          <p>{previewDoc.status}</p>
          <a
            href={assetUrl(previewDoc.url)}
            target="_blank"
            rel="noreferrer"
            className="text-link"
          >
            Buka ukuran penuh <ArrowUpRight size={14} />
          </a>
        </Modal>
      )}
    </>
  );
}
