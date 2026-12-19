import { useMemo, useState } from "react";
import Reveal from "../components/Reveal";
import PageIntro from "../components/PageIntro";
import Modal from "../components/Modal";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Film,
  Image as ImageIcon,
  Instagram,
  SlidersHorizontal,
  Star,
} from "lucide-react";
import { assetUrl } from "../utils/assetUrl";
import type {
  Destination,
  PhotoCredit,
  Testimonial,
  TravelData,
} from "../types/travel";
import { PhotoAttribution } from "../components/CatalogPhoto";

const REVIEWS_BATCH = 6;
const GALLERY_BATCH = 12;

function getYouTubeEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === "youtu.be" && parsed.pathname.length > 1) {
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

interface NormalizedGalleryItem {
  id: string;
  regionId?: string;
  title: string;
  caption?: string;
  image: string;
  imageAlt: string;
  photoCredit?: PhotoCredit;
}

export default function ReviewsPage({ data }: { data: TravelData }) {
  const [reviewFilter, setReviewFilter] = useState<string>("all");
  const [reviewLimit, setReviewLimit] = useState(REVIEWS_BATCH);
  const [activeReview, setActiveReview] = useState<Testimonial | null>(null);

  const [galleryRegion, setGalleryRegion] = useState<string>("all");
  const [galleryLimit, setGalleryLimit] = useState(GALLERY_BATCH);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const hasRealReviews = data.testimonials.some((t) => !t.isDemo);
  const avgRating = useMemo(() => {
    if (data.testimonials.length === 0) return "5.0";
    const total = data.testimonials.reduce((acc, t) => acc + t.rating, 0);
    return (total / data.testimonials.length).toFixed(1);
  }, [data.testimonials]);

  const hasMediaReviews = useMemo(
    () => data.testimonials.some((t) => (t.media?.length ?? 0) > 0),
    [data.testimonials],
  );

  const filteredReviews = useMemo(() => {
    if (reviewFilter === "media") {
      return data.testimonials.filter((t) => (t.media?.length ?? 0) > 0);
    }
    return data.testimonials;
  }, [data.testimonials, reviewFilter]);

  const visibleReviews = filteredReviews.slice(0, reviewLimit);

  const galleryItems: NormalizedGalleryItem[] = useMemo(() => {
    if (data.documentation && data.documentation.length > 0) {
      return data.documentation;
    }
    return data.destinations
      .filter(
        (destination): destination is Destination & { image: string } =>
          Boolean(destination.image),
      )
      .slice(0, 6)
      .map((d) => ({
        id: d.id,
        regionId: d.regionId,
        title: d.name,
        caption: d.description || undefined,
        image: d.image,
        imageAlt: d.imageAlt,
        photoCredit: d.photoCredit,
      }));
  }, [data.documentation, data.destinations]);

  const galleryRegions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of galleryItems) {
      if (!item.regionId) continue;
      counts.set(item.regionId, (counts.get(item.regionId) ?? 0) + 1);
    }
    return data.regions
      .filter((r) => counts.has(r.id))
      .map((r) => ({ id: r.id, name: r.name, count: counts.get(r.id)! }));
  }, [galleryItems, data.regions]);

  const filteredGallery = useMemo(() => {
    if (galleryRegion === "all") return galleryItems;
    return galleryItems.filter((item) => item.regionId === galleryRegion);
  }, [galleryItems, galleryRegion]);

  const visibleGallery = filteredGallery.slice(0, galleryLimit);
  const lightboxItem =
    lightboxIndex !== null ? (filteredGallery[lightboxIndex] ?? null) : null;

  return (
    <>
      <PageIntro
        number="03"
        label="REVIEW & DOKUMENTASI"
        title="Perjalanan berlalu."
        accent="Cerita tinggal."
        description="Ruang untuk cerita, kesan, dan potret perjalanan menjelajahi Indonesia bersama Mepu."
      />

      <section className="section testimonials" id="ulasan">
        <div className="section-heading testimonials-header">
          <div>
            <p className="eyebrow olive">
              {hasRealReviews
                ? "CERITA PERJALANAN"
                : "CERITA PERJALANAN / CONTOH PROTOTYPE"}
            </p>
            <h2>
              Kata mereka yang
              <br />
              <em>pernah melangkah.</em>
            </h2>
          </div>
          <div className="review-summary-pill">
            <strong>{avgRating} ★</strong>
            <span>{data.testimonials.length} ulasan pelanggan</span>
          </div>
        </div>

        {hasMediaReviews && (
          <div className="catalog-toolbar">
            <div className="filters" aria-label="Filter ulasan">
              <SlidersHorizontal size={16} />
              <button
                type="button"
                className={reviewFilter === "all" ? "active" : ""}
                aria-pressed={reviewFilter === "all"}
                onClick={() => {
                  setReviewFilter("all");
                  setReviewLimit(REVIEWS_BATCH);
                }}
              >
                Semua ({data.testimonials.length})
              </button>
              <button
                type="button"
                className={reviewFilter === "media" ? "active" : ""}
                aria-pressed={reviewFilter === "media"}
                onClick={() => {
                  setReviewFilter("media");
                  setReviewLimit(REVIEWS_BATCH);
                }}
              >
                Foto &amp; Video (
                {
                  data.testimonials.filter((t) => (t.media?.length ?? 0) > 0)
                    .length
                }
                )
              </button>
            </div>
            <span className="result-count">
              Menampilkan {visibleReviews.length} dari {filteredReviews.length}{" "}
              ulasan
            </span>
          </div>
        )}

        <div className="testimonial-grid">
          {visibleReviews.map((t) => {
            const firstMedia = t.media?.[0];
            const mediaCount = t.media?.length ?? 0;
            const isLong = t.quote.length > 155;
            const firstYt =
              firstMedia?.mediaType === "video"
                ? getYouTubeEmbedUrl(firstMedia.url)
                : null;

            return (
              <Reveal as="article" className="testimonial-card" key={t.id}>
                <div className="testimonial-card-top">
                  <div
                    className="stars"
                    aria-label={`${t.rating} dari 5 bintang`}
                  >
                    {Array.from({ length: t.rating }, (_, i) => (
                      <Star key={i} size={13} fill="currentColor" />
                    ))}
                  </div>
                  {mediaCount > 0 && (
                    <button
                      type="button"
                      className="testimonial-media-chip"
                      onClick={() => setActiveReview(t)}
                    >
                      {firstMedia?.mediaType === "video" ? (
                        <Film size={12} />
                      ) : (
                        <ImageIcon size={12} />
                      )}
                      {mediaCount} media
                    </button>
                  )}
                </div>

                <blockquote className="testimonial-quote">
                  “{t.quote}”
                </blockquote>

                {(isLong || mediaCount > 0) && (
                  <button
                    type="button"
                    className="testimonial-expand-btn"
                    onClick={() => setActiveReview(t)}
                  >
                    {mediaCount > 0
                      ? "Lihat cerita & media"
                      : "Baca selengkapnya"}
                  </button>
                )}

                {firstMedia && (
                  <button
                    type="button"
                    className="testimonial-card-thumb"
                    onClick={() => setActiveReview(t)}
                    aria-label={`Buka media testimoni ${t.name}`}
                  >
                    {firstMedia.mediaType === "video" ? (
                      firstYt ? (
                        <div className="testimonial-video-badge">
                          <Film size={20} />
                          <span>Putar video YouTube</span>
                        </div>
                      ) : (
                        <video
                          src={assetUrl(firstMedia.url)}
                          muted
                          playsInline
                          preload="metadata"
                        />
                      )
                    ) : (
                      <img
                        src={assetUrl(firstMedia.url)}
                        alt={firstMedia.caption || `Foto testimoni ${t.name}`}
                        loading="lazy"
                      />
                    )}
                    {mediaCount > 1 && (
                      <span className="testimonial-thumb-more">
                        +{mediaCount - 1}
                      </span>
                    )}
                  </button>
                )}

                <footer className="testimonial-card-footer">
                  <strong>{t.name}</strong>
                  <span>{t.trip}</span>
                  <small>
                    {t.isDemo ? (
                      "Ulasan dummy prototype"
                    ) : t.sourceUrl && /^https:\/\//.test(t.sourceUrl) ? (
                      <a
                        href={t.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="testimonial-source-link"
                      >
                        <Instagram size={11} />{" "}
                        {t.sourceLabel || "Instagram @meputrip.travel"}{" "}
                        <ArrowUpRight size={11} />
                      </a>
                    ) : (
                      t.sourceLabel || "Pelanggan Meputrip"
                    )}
                  </small>
                </footer>
              </Reveal>
            );
          })}
        </div>

        {filteredReviews.length > REVIEWS_BATCH && (
          <div className="section-pagination">
            <span className="result-count">
              Menampilkan {visibleReviews.length} dari {filteredReviews.length}{" "}
              ulasan
            </span>
            <div className="section-pagination-actions">
              {visibleReviews.length < filteredReviews.length && (
                <>
                  <button
                    type="button"
                    className="btn outline-dark"
                    onClick={() =>
                      setReviewLimit((prev) => prev + REVIEWS_BATCH)
                    }
                  >
                    Muat{" "}
                    {Math.min(
                      REVIEWS_BATCH,
                      filteredReviews.length - visibleReviews.length,
                    )}{" "}
                    ulasan lagi
                  </button>
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => setReviewLimit(filteredReviews.length)}
                  >
                    Tampilkan semua ({filteredReviews.length})
                  </button>
                </>
              )}
              {visibleReviews.length > REVIEWS_BATCH && (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => setReviewLimit(REVIEWS_BATCH)}
                >
                  Ringkas tampilan
                </button>
              )}
            </div>
          </div>
        )}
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
            Galeri dokumentasi &amp; inspirasi destinasi.
            <br />
            Total {galleryItems.length} potret tersimpan di katalog.
          </p>
        </Reveal>

        {galleryRegions.length > 1 && (
          <div className="catalog-toolbar">
            <div className="filters" aria-label="Filter galeri berdasarkan wilayah">
              <SlidersHorizontal size={16} />
              <button
                type="button"
                className={galleryRegion === "all" ? "active" : ""}
                aria-pressed={galleryRegion === "all"}
                onClick={() => {
                  setGalleryRegion("all");
                  setGalleryLimit(GALLERY_BATCH);
                }}
              >
                Semua wilayah ({galleryItems.length})
              </button>
              {galleryRegions.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={galleryRegion === r.id ? "active" : ""}
                  aria-pressed={galleryRegion === r.id}
                  onClick={() => {
                    setGalleryRegion(r.id);
                    setGalleryLimit(GALLERY_BATCH);
                  }}
                >
                  {r.name} ({r.count})
                </button>
              ))}
            </div>
            <span className="result-count" aria-live="polite">
              Menampilkan {visibleGallery.length} dari {filteredGallery.length}{" "}
              foto
            </span>
          </div>
        )}

        <div className="documentation-grid">
          {visibleGallery.map((item, idx) => (
            <Reveal as="figure" key={item.id}>
              <button
                type="button"
                className="documentation-thumb-btn"
                onClick={() => setLightboxIndex(idx)}
                aria-label={`Perbesar dokumentasi ${item.title}`}
              >
                <img
                  src={assetUrl(item.image)}
                  alt={item.imageAlt}
                  loading="lazy"
                />
              </button>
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
                {item.caption && (
                  <p className="documentation-caption">{item.caption}</p>
                )}
                {item.photoCredit && (
                  <small>
                    <PhotoAttribution credit={item.photoCredit} />
                  </small>
                )}
              </figcaption>
            </Reveal>
          ))}
        </div>

        {filteredGallery.length > GALLERY_BATCH && (
          <div className="section-pagination">
            <span className="result-count">
              Menampilkan {visibleGallery.length} dari {filteredGallery.length}{" "}
              dokumentasi
            </span>
            <div className="section-pagination-actions">
              {visibleGallery.length < filteredGallery.length && (
                <>
                  <button
                    type="button"
                    className="btn outline-dark"
                    onClick={() =>
                      setGalleryLimit((prev) => prev + GALLERY_BATCH)
                    }
                  >
                    Muat{" "}
                    {Math.min(
                      GALLERY_BATCH,
                      filteredGallery.length - visibleGallery.length,
                    )}{" "}
                    foto lagi
                  </button>
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => setGalleryLimit(filteredGallery.length)}
                  >
                    Tampilkan semua ({filteredGallery.length})
                  </button>
                </>
              )}
              {visibleGallery.length > GALLERY_BATCH && (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => setGalleryLimit(GALLERY_BATCH)}
                >
                  Ringkas galeri
                </button>
              )}
            </div>
          </div>
        )}

        {filteredGallery.length === 0 && (
          <p className="empty-state">Galeri perjalanan belum tersedia.</p>
        )}
      </section>

      {activeReview && (
        <Modal
          title={`${activeReview.name} — ${activeReview.trip}`}
          onClose={() => setActiveReview(null)}
        >
          <div className="stars" style={{ justifyContent: "flex-start" }}>
            {Array.from({ length: activeReview.rating }, (_, i) => (
              <Star key={i} size={15} fill="currentColor" />
            ))}
          </div>
          <blockquote className="modal-quote">“{activeReview.quote}”</blockquote>
          {activeReview.sourceUrl && /^https:\/\//.test(activeReview.sourceUrl) && (
            <a
              href={activeReview.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="text-link"
            >
              <Instagram size={14} />{" "}
              {activeReview.sourceLabel || "Lihat sumber di Instagram"}{" "}
              <ArrowUpRight size={14} />
            </a>
          )}
          {activeReview.media && activeReview.media.length > 0 && (
            <div className="testimonial-modal-media">
              {activeReview.media.map((m) => {
                const ytEmbed =
                  m.mediaType === "video" ? getYouTubeEmbedUrl(m.url) : null;
                return (
                  <div className="testimonial-media-item" key={m.id}>
                    {m.mediaType === "video" ? (
                      ytEmbed ? (
                        <iframe
                          src={ytEmbed}
                          title={m.caption || `Video testimoni ${activeReview.name}`}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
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
                      <img
                        src={assetUrl(m.url)}
                        alt={m.caption || `Foto testimoni ${activeReview.name}`}
                      />
                    )}
                    {m.caption && <small>{m.caption}</small>}
                  </div>
                );
              })}
            </div>
          )}
        </Modal>
      )}

      {lightboxItem && lightboxIndex !== null && (
        <Modal title={lightboxItem.title} onClose={() => setLightboxIndex(null)}>
          <img
            className="modal-photo"
            src={assetUrl(lightboxItem.image)}
            alt={lightboxItem.imageAlt}
          />
          {lightboxItem.regionId && (
            <p className="eyebrow olive">
              {
                data.regions.find((region) => region.id === lightboxItem.regionId)
                  ?.name
              }
            </p>
          )}
          {lightboxItem.caption && <p>{lightboxItem.caption}</p>}
          {lightboxItem.photoCredit && (
            <small className="muted">
              <PhotoAttribution credit={lightboxItem.photoCredit} />
            </small>
          )}
          {filteredGallery.length > 1 && (
            <div className="lightbox-nav">
              <button
                type="button"
                className="btn outline-dark"
                onClick={() =>
                  setLightboxIndex(
                    (lightboxIndex - 1 + filteredGallery.length) %
                      filteredGallery.length,
                  )
                }
              >
                <ArrowLeft size={15} /> Sebelumnya
              </button>
              <span className="result-count">
                {lightboxIndex + 1} / {filteredGallery.length}
              </span>
              <button
                type="button"
                className="btn outline-dark"
                onClick={() =>
                  setLightboxIndex((lightboxIndex + 1) % filteredGallery.length)
                }
              >
                Berikutnya <ArrowRight size={15} />
              </button>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
