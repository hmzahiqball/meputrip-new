import { useState } from "react";
import Reveal from "../components/Reveal";
import PageIntro from "../components/PageIntro";
import Modal from "../components/Modal";
import { ArrowUpRight, Instagram, Star } from "lucide-react";
import { assetUrl } from "../utils/assetUrl";
import type {
  Destination,
  TestimonialMedia,
  TravelData,
} from "../types/travel";
import { PhotoAttribution } from "../components/CatalogPhoto";

function getYouTubeEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (
      parsed.hostname === "youtu.be" &&
      parsed.pathname.length > 1
    ) {
      return `https://www.youtube-nocookie.com/embed/${parsed.pathname.slice(1)}`;
    }
    if (parsed.hostname.includes("youtube.com")) {
      const v = parsed.searchParams.get("v");
      if (v) return `https://www.youtube-nocookie.com/embed/${v}`;
      const parts = parsed.pathname.split("/").filter(Boolean);
      if ((parts[0] === "shorts" || parts[0] === "embed") && parts[1]) {
        return `https://www.youtube-nocookie.com/embed/${parts[1]}`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export default function ReviewsPage({ data }: { data: TravelData }) {
  const [previewMedia, setPreviewMedia] = useState<{
    media: TestimonialMedia;
    author: string;
  } | null>(null);

  const galleryItems =
    data.documentation && data.documentation.length > 0
      ? data.documentation
      : data.destinations
          .filter(
            (destination): destination is Destination & { image: string } =>
              Boolean(destination.image),
          )
          .slice(0, 6)
          .map((d) => ({
            id: d.id,
            regionId: d.regionId,
            title: d.name,
            image: d.image,
            imageAlt: d.imageAlt,
            photoCredit: d.photoCredit,
          }));

  const hasRealReviews = data.testimonials.some((t) => !t.isDemo);

  return (
    <>
      <PageIntro
        number="03"
        label="REVIEW & DOKUMENTASI"
        title="Perjalanan berlalu."
        accent="Cerita tinggal."
        description="Ruang untuk cerita, kesan, dan potret perjalanan menjelajahi Indonesia bersama Mepu."
      />
      <section className="section testimonials">
        <p className="eyebrow olive">
          {hasRealReviews
            ? "CERITA PERJALANAN"
            : "CERITA PERJALANAN / CONTOH PROTOTYPE"}
        </p>
        {data.testimonials.map((t) => (
          <Reveal as="figure" key={t.id}>
            <div className="stars" aria-label={`${t.rating} dari 5 bintang`}>
              {Array.from({ length: t.rating }, (_, i) => (
                <Star key={i} size={15} fill="currentColor" />
              ))}
            </div>
            <blockquote>“{t.quote}”</blockquote>
            <figcaption>
              <strong>{t.name}</strong>
              <span>{t.trip}</span>
              <small>
                {t.isDemo ? (
                  "Ulasan dummy untuk demonstrasi tampilan, bukan ulasan pelanggan sungguhan."
                ) : t.sourceUrl && /^https:\/\//.test(t.sourceUrl) ? (
                  <a
                    href={t.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="testimonial-source-link"
                  >
                    <Instagram size={12} />{" "}
                    {t.sourceLabel || "Testimoni dari Instagram @meputrip.travel"}{" "}
                    <ArrowUpRight size={12} />
                  </a>
                ) : (
                  t.sourceLabel || "Ulasan dari pelanggan Meputrip."
                )}
              </small>
            </figcaption>
            {t.media && t.media.length > 0 && (
              <div className="testimonial-media">
                {t.media.map((m) => {
                  const ytEmbed =
                    m.mediaType === "video" ? getYouTubeEmbedUrl(m.url) : null;
                  return (
                    <div className="testimonial-media-item" key={m.id}>
                      {m.mediaType === "video" ? (
                        ytEmbed ? (
                          <iframe
                            src={ytEmbed}
                            title={m.caption || `Video testimoni ${t.name}`}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            loading="lazy"
                          />
                        ) : (
                          <video
                            src={assetUrl(m.url)}
                            controls
                            playsInline
                            preload="metadata"
                          />
                        )
                      ) : (
                        <button
                          type="button"
                          className="testimonial-media-btn"
                          onClick={() =>
                            setPreviewMedia({ media: m, author: t.name })
                          }
                          aria-label={`Perbesar foto testimoni ${t.name}`}
                        >
                          <img
                            src={assetUrl(m.url)}
                            alt={m.caption || `Foto testimoni ${t.name}`}
                            loading="lazy"
                          />
                        </button>
                      )}
                      {m.caption && <small>{m.caption}</small>}
                    </div>
                  );
                })}
              </div>
            )}
          </Reveal>
        ))}
      </section>

      <section className="section documentation" id="dokumentasi">
        <Reveal className="section-heading">
          <div>
            <p className="eyebrow olive">POTRET NUSANTARA</p>
            <h2>
              Tempat indah.
              <br />
              <em>Kenangan yang dekat.</em>
            </h2>
          </div>
          <p className="heading-note">
            Galeri inspirasi destinasi.
            <br />
            Foto bersumber dari katalog &amp; dokumentasi perjalanan.
          </p>
        </Reveal>
        <div className="documentation-grid">
          {galleryItems.map((item) => (
            <Reveal as="figure" key={item.id}>
              <img
                src={assetUrl(item.image)}
                alt={item.imageAlt}
                loading="lazy"
              />
              <figcaption>
                {item.regionId && (
                  <span className="eyebrow olive">
                    {
                      data.regions.find((region) => region.id === item.regionId)
                        ?.name
                    }
                  </span>
                )}
                <h3>{item.title}</h3>
                {item.photoCredit && (
                  <small>
                    <PhotoAttribution credit={item.photoCredit} />
                  </small>
                )}
              </figcaption>
            </Reveal>
          ))}
        </div>
        {galleryItems.length === 0 && (
          <p className="empty-state">Galeri perjalanan belum tersedia.</p>
        )}
      </section>

      {previewMedia && (
        <Modal
          title={`Dokumentasi ${previewMedia.author}`}
          onClose={() => setPreviewMedia(null)}
        >
          <img
            className="modal-photo"
            src={assetUrl(previewMedia.media.url)}
            alt={
              previewMedia.media.caption ||
              `Foto testimoni ${previewMedia.author}`
            }
          />
          {previewMedia.media.caption && <p>{previewMedia.media.caption}</p>}
        </Modal>
      )}
    </>
  );
}
