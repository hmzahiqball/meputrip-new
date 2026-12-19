import { useState } from "react";
import { ArrowUpRight, Download, MapPin } from "lucide-react";
import CatalogCard from "../components/CatalogCard";
import CatalogPhoto, { PhotoReferenceLink } from "../components/CatalogPhoto";
import Modal from "../components/Modal";
import catalogs from "../data/javaCatalogs.json";
import industry from "../data/industryLocations.json";
import industryPhotos from "../data/industryPhotos.json";
import type {
  IndustryProgram,
  IndustrySite,
  PhotoCredit,
  TravelData,
} from "../types/travel";
import { assetUrl } from "../utils/assetUrl";
import { mapLink } from "../utils/mapLink";

const fallbackSites: Record<string, IndustrySite> = Object.fromEntries(
  Object.entries(industry.sites).map(([id, s]) => {
    const raw = s as {
      name: string;
      location: string;
      source?: string;
      mapQuery?: string;
      note?: string;
      photoReference?: string;
    };
    const photo = (
      industryPhotos as Partial<Record<string, PhotoCredit & { image: string }>>
    )[id];
    return [
      id,
      {
        id,
        name: raw.name,
        location: raw.location,
        source: raw.source,
        mapQuery: raw.mapQuery,
        note: raw.note,
        photoReference: raw.photoReference,
        image: photo?.image,
        imageAlt: photo?.caption ?? raw.name,
        photoCredit: photo,
      },
    ];
  }),
);

const fallbackPrograms: IndustryProgram[] = catalogs.industry.map((entry) => ({
  id: entry.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
  name: entry.name,
  description: entry.description,
  siteIds:
    (industry.programs as Record<string, string[]>)[entry.name] ?? [],
}));

export default function IndustryCatalog({
  data,
  onInquiry,
}: {
  data?: TravelData;
  onInquiry: (initial: string) => void;
}) {
  const [programName, setProgramName] = useState("");
  const [siteId, setSiteId] = useState("");

  const programsList = data?.industry?.programs.length
    ? data.industry.programs
    : fallbackPrograms;
  const siteIndex =
    data?.industry && Object.keys(data.industry.sites).length > 0
      ? data.industry.sites
      : fallbackSites;
  const pdfUrl =
    data?.catalogPdfs?.find((pdf) => pdf.category === "industry")?.fileUrl ??
    "/katalog/kunjungan-industri-pulau-jawa.pdf";

  const program = programsList.find(({ name }) => name === programName);
  const site = siteIndex[siteId];

  return (
    <>
      <section className="section industry-catalog" id="katalog-industri">
        <div className="section-heading">
          <div>
            <p className="eyebrow olive">PULAU JAWA</p>
            <h1>Kunjungan Industri</h1>
          </div>
          <a className="text-link" href={assetUrl(pdfUrl)} download>
            Unduh PDF katalog <Download size={15} />
          </a>
        </div>
        <p>
          Temukan perusahaan dan instansi sesuai fokus studi. Jadwal dan akses
          kunjungan mengikuti persetujuan instansi tujuan.
        </p>
        <label className="industry-selector">
          Pilih jurusan
          <select
            value={programName}
            onChange={(event) => {
              setProgramName(event.target.value);
              setSiteId("");
            }}
          >
            <option value="">
              Pilih salah satu dari {programsList.length} jurusan
            </option>
            {programsList.map(({ id, name }) => (
              <option key={id} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {program && (
          <div aria-live="polite">
            <div className="industry-focus">
              <h2>{program.name}</h2>
              <p>
                <strong>Fokus studi.</strong> {program.description}
              </p>
            </div>
            <div className="destination-grid">
              {program.siteIds
                .filter((id) => Boolean(siteIndex[id]))
                .map((id) => {
                  const item = siteIndex[id];
                  return (
                    <CatalogCard
                      key={id}
                      name={item.name}
                      location={item.location}
                      category="Kunjungan industri"
                      image={item.image}
                      imageAlt={item.imageAlt ?? item.name}
                      photoCredit={item.photoCredit}
                      photoReference={item.photoReference}
                      onDetail={() => setSiteId(id)}
                    />
                  );
                })}
            </div>
          </div>
        )}
      </section>
      {site && program && (
        <Modal title={site.name} onClose={() => setSiteId("")}>
          {site.image && (
            <CatalogPhoto
              image={site.image}
              alt={site.imageAlt ?? site.name}
              credit={site.photoCredit}
            />
          )}
          <p className="eyebrow olive">{program.name}</p>
          <p className="industry-address">
            <MapPin size={16} /> {site.location}
          </p>
          {site.note && <p>{site.note}</p>}
          <div className="industry-links">
            {site.photoReference && (
              <PhotoReferenceLink href={site.photoReference} name={site.name} />
            )}
            {site.mapQuery && (
              <a
                className="text-link"
                href={mapLink(site.mapQuery)}
                target="_blank"
                rel="noreferrer"
              >
                Buka lokasi di Google Maps <ArrowUpRight size={15} />
              </a>
            )}
            {site.source && (
              <a
                className="text-link"
                href={site.source}
                target="_blank"
                rel="noreferrer"
              >
                Sumber lokasi <ArrowUpRight size={15} />
              </a>
            )}
          </div>
          <button
            className="btn red"
            onClick={() => {
              setSiteId("");
              onInquiry(`Kunjungan Industri ${program.name} – ${site.name}`);
            }}
          >
            Konsultasikan kunjungan <ArrowUpRight size={16} />
          </button>
        </Modal>
      )}
    </>
  );
}
