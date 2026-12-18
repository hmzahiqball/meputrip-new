import Reveal from "../components/Reveal";
import PageIntro from "../components/PageIntro";
import { Star } from "lucide-react";
import { assetUrl } from "../utils/assetUrl";
import type { Destination, TravelData } from "../types/travel";
import { PhotoAttribution } from "../components/CatalogPhoto";

export default function ReviewsPage({ data }: { data: TravelData }) {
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
                {t.isDemo
                  ? "Ulasan dummy untuk demonstrasi tampilan, bukan ulasan pelanggan sungguhan."
                  : "Ulasan dari pelanggan Meputrip."}
              </small>
            </figcaption>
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
    </>
  );
}
