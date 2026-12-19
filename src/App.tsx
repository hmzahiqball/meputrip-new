import { assetUrl } from "./utils/assetUrl";
import { lazy, Suspense, useEffect, useState } from "react";
import { ArrowUpRight, RefreshCw, Compass, Clock } from "lucide-react";
import Header from "./components/Header";
import Modal from "./components/Modal";
import CatalogPhoto from "./components/CatalogPhoto";
import Inquiry from "./components/Inquiry";
import Explorer from "./sections/Explorer";
import TripSections from "./sections/TripSections";
import Footer from "./components/Footer";
import { usePageRoute } from "./hooks/usePageRoute";
import { pages } from "./utils/navigation";
import { useTravelData } from "./hooks/useTravelData";
import { config } from "./config/site";
import { mapLink } from "./utils/mapLink";
import type { Destination, TripPackage } from "./types/travel";

const IndustryCatalog = lazy(() => import("./sections/IndustryCatalog"));
const ProfilePage = lazy(() => import("./sections/ProfilePage"));
const ReviewsPage = lazy(() => import("./sections/ReviewsPage"));
const CmsPage = lazy(() => import("./cms/CmsPage"));

export default function App() {
  const { data, error, retry } = useTravelData();
  // A new route object per hashchange: the effect below also re-runs when a
  // link repeats the current page/anchor after the catalog map rewrote the
  // URL with replaceState.
  const route = usePageRoute();
  const { page, anchor, region, city } = route;
  const [destination, setDestination] = useState<Destination | null>(null),
    [trip, setTrip] = useState<TripPackage | null>(null),
    [inquiry, setInquiry] = useState<string | null>(null);

  useEffect(() => {
    document.title =
      page === "__cms__"
        ? "Studio CMS | Meputrip"
        : `${pages.find((item) => item.id === page)?.label} | Meputrip`;
    setTrip(null);
    setDestination(null);
    setInquiry(null);
    if (page === "__cms__") return;
    // Runs on navigation only, not when data arrives, so a visitor who already
    // scrolled the early-rendered page is not pulled back to the top. Anchors
    // inside lazy pages or data-driven sections appear later: keep looking for
    // up to 10 s before falling back to the top.
    let frame = 0;
    const deadline = performance.now() + 10_000;
    const settle = () => {
      const target = anchor ? document.getElementById(anchor) : null;
      if (anchor && !target && performance.now() < deadline) {
        frame = requestAnimationFrame(settle);
        return;
      }
      if (target)
        target.scrollIntoView({ behavior: "instant", block: "start" });
      else window.scrollTo({ top: 0, behavior: "instant" });
      document.getElementById("main")?.focus({ preventScroll: true });
    };
    frame = requestAnimationFrame(settle);
    return () => cancelAnimationFrame(frame);
  }, [route]);

  function inquire(initial: string) {
    setTrip(null);
    setDestination(null);
    setInquiry(initial);
  }

  if (page === "__cms__") {
    return (
      <Suspense
        fallback={
          <div className="loading-state" role="status">
            <Compass className="loading-icon" size={40} />
            <h1>Memuat Studio CMS…</h1>
          </div>
        }
      >
        <CmsPage onDataChanged={retry} />
      </Suspense>
    );
  }

  return (
    <>
      <a className="skip-link" href={`#/${page}/main`}>
        Lewati navigasi
      </a>
      <Header page={page} />
      <main id="main" tabIndex={-1}>
        {page === "pesan-perjalanan" && !error && (
          <Explorer
            data={data}
            region={region}
            city={city}
            onDetail={setDestination}
          />
        )}
        {!data && !error && page !== "pesan-perjalanan" && (
          <div className="loading-state" role="status">
            <Compass className="loading-icon" size={40} />
            <h1>Menyiapkan perjalananmu…</h1>
            <p>Memuat peta dan katalog destinasi.</p>
          </div>
        )}
        {error && (
          <div className="error-state" role="alert">
            <h1>Katalog belum bisa dimuat.</h1>
            <p>{error}</p>
            <p>
              Sumber data: {config.dataSource}. Data contoh tidak menggantikan
              kegagalan koneksi secara otomatis.
            </p>
            <button className="btn red" onClick={retry}>
              <RefreshCw size={16} /> Coba lagi
            </button>
          </div>
        )}
        {data && (
          <>
            {page === "pesan-perjalanan" && (
              <TripSections data={data} onTrip={setTrip} onInquiry={inquire} />
            )}
            {page === "kunjungan-industri" && (
              <Suspense
                fallback={
                  <p className="section" role="status">
                    Memuat katalog kunjungan industri…
                  </p>
                }
              >
                <IndustryCatalog data={data} onInquiry={inquire} />
              </Suspense>
            )}
            {(page === "profil-mepu" || page === "review-dokumentasi") && (
              <Suspense
                fallback={
                  <p className="section" role="status">
                    Memuat halaman…
                  </p>
                }
              >
                {page === "profil-mepu" ? (
                  <ProfilePage data={data} />
                ) : (
                  <ReviewsPage data={data} />
                )}
              </Suspense>
            )}
          </>
        )}
      </main>
      {data && <Footer key={page} data={data} onInquiry={inquire} />}
      {destination && data && (
        <Modal title={destination.name} onClose={() => setDestination(null)}>
          {destination.image && (
            <CatalogPhoto
              image={destination.image}
              alt={destination.imageAlt}
              credit={destination.photoCredit}
            />
          )}
          <p className="eyebrow olive">
            {data.cities.find((c) => c.id === destination.cityId)?.name} /{" "}
            {data.regions.find((r) => r.id === destination.regionId)?.name} /{" "}
            {destination.category}
          </p>
          {destination.description && <p>{destination.description}</p>}
          {destination.mapQuery && (
            <a
              className="text-link"
              href={mapLink(destination.mapQuery)}
              target="_blank"
              rel="noreferrer"
            >
              Buka lokasi di Google Maps <ArrowUpRight size={15} />
            </a>
          )}
          <p className="muted">
            Konfirmasikan akses, tiket, dan fasilitas sebelum perjalanan.
          </p>
          {data.packages.some((p) => p.cityId === destination.cityId) && (
            <h3>Paket terkait</h3>
          )}
          {data.packages
            .filter((p) => p.cityId === destination.cityId)
            .map((p) => (
              <button
                key={p.id}
                className="related-trip"
                onClick={() => {
                  setDestination(null);
                  setTrip(p);
                }}
              >
                {p.name}
                <ArrowUpRight size={16} />
              </button>
            ))}
          <button className="btn red" onClick={() => inquire(destination.name)}>
            Konsultasikan destinasi <ArrowUpRight size={16} />
          </button>
        </Modal>
      )}
      {trip && (
        <Modal title={trip.name} onClose={() => setTrip(null)}>
          <img
            className="modal-photo"
            src={assetUrl(trip.image)}
            alt={`Foto ilustrasi ${trip.name}`}
          />
          <p className="eyebrow olive">
            {trip.type === "open" ? "OPEN TRIP" : "PRIVATE TRIP"}
          </p>
          <p>{trip.description}</p>
          <p className="duration">
            <Clock size={15} />
            {trip.duration}
          </p>
          <p>{trip.price}</p>
          <p>{trip.departure}</p>
          {trip.itineraries && trip.itineraries.length > 0 && (
            <div>
              <h3>Itinerary</h3>
              {trip.itineraries.map((it) => (
                <p key={it.id}>
                  <strong>
                    Hari {it.dayNumber} — {it.title}:
                  </strong>{" "}
                  {it.activities}
                </p>
              ))}
            </div>
          )}
          {trip.inclusions && trip.inclusions.length > 0 && (
            <div>
              <h3>Fasilitas</h3>
              <ul>
                {trip.inclusions.map((inc) => (
                  <li key={inc.id}>
                    {inc.kind === "included"
                      ? "Termasuk: "
                      : "Tidak termasuk: "}
                    {inc.itemText}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="muted">{trip.availability}</p>
          <button className="btn red" onClick={() => inquire(trip.name)}>
            Tanya detail paket <ArrowUpRight size={16} />
          </button>
        </Modal>
      )}
      {inquiry !== null && (
        <Inquiry
          initial={inquiry}
          number={config.whatsapp || data?.contact.whatsapp || ""}
          onClose={() => setInquiry(null)}
        />
      )}
    </>
  );
}
