export interface Region {
  id: string;
  name: string;
  tagline: string;
  description: string;
}
export interface City {
  id: string;
  regionId: string;
  name: string;
  latitude?: number;
  longitude?: number;
  kind?: "kota" | "kabupaten" | "kawasan";
  description?: string;
}
export interface Destination {
  id: string;
  cityId: string;
  regionId: string;
  name: string;
  description: string;
  category: string;
  image?: string;
  imageAlt: string;
  photoCredit?: PhotoCredit;
  mapQuery?: string;
}
export interface PhotoCredit {
  caption?: string;
  title: string;
  author: string;
  source: string;
  license: string;
  licenseUrl: string;
}
export interface PackageItinerary {
  id: string;
  dayNumber: number;
  title: string;
  activities: string;
  meals?: string;
  accommodation?: string;
}
export interface PackageInclusion {
  id: string;
  kind: "included" | "excluded";
  itemText: string;
}
export interface PackageDeparture {
  id: string;
  departureDate: string;
  returnDate?: string;
  quotaTotal: number;
  quotaBooked: number;
  priceOverride?: number;
  status: "open" | "almost_full" | "full" | "cancelled";
  notes?: string;
}
export interface TripPackage {
  id: string;
  regionId: string;
  cityId: string;
  name: string;
  duration: string;
  price: string;
  type: "open" | "private";
  departure: string;
  availability: string;
  image: string;
  description: string;
  itineraries?: PackageItinerary[];
  inclusions?: PackageInclusion[];
  departures?: PackageDeparture[];
}
export interface TestimonialMedia {
  id: string;
  mediaType: "image" | "video";
  url: string;
  caption?: string;
}
export interface Testimonial {
  id: string;
  name: string;
  quote: string;
  trip: string;
  sourceLabel?: string;
  sourceUrl?: string;
  rating: number;
  isDemo: boolean;
  media?: TestimonialMedia[];
}
export interface Company {
  name: string;
  story: string;
  vision: string;
  mission: string;
}
export interface LegalDocument {
  id: string;
  title: string;
  documentNumber?: string;
  status: string;
  url: string;
  fileType?: "pdf" | "image" | "link";
}
export interface Contact {
  whatsapp: string;
  email: string;
  phone: string;
  address: string;
  instagram: string;
  hours: string;
}
export interface IndustryProgram {
  id: string;
  name: string;
  description: string;
  siteIds: string[];
}
export interface IndustrySite {
  id: string;
  cityId?: string;
  name: string;
  location: string;
  source?: string;
  mapQuery?: string;
  note?: string;
  photoReference?: string;
  image?: string;
  imageAlt?: string;
  photoCredit?: PhotoCredit;
}
export interface IndustryCatalogData {
  programs: IndustryProgram[];
  sites: Record<string, IndustrySite>;
}
export interface DocumentationItem {
  id: string;
  regionId?: string;
  destinationId?: string;
  title: string;
  caption?: string;
  image: string;
  imageAlt: string;
  photoCredit?: PhotoCredit;
}
export interface CatalogPdf {
  id: string;
  category: "nature" | "industry";
  title: string;
  fileUrl: string;
  version: string;
}
export interface SeoPageOverride {
  title?: string;
  description?: string;
}
export interface SeoSettings {
  siteUrl: string;
  siteName: string;
  defaultTitle: string;
  defaultDescription: string;
  keywords: string;
  ogImageUrl: string;
  twitterHandle: string;
  googleSiteVerification: string;
  robotsDirective: "index, follow" | "noindex, nofollow";
  agencyLegalName: string;
  priceRange: string;
  areaServed: string;
  pageOverrides: Record<string, SeoPageOverride>;
}
export interface CoreTravelData {
  regions: Region[];
  cities: City[];
  destinations: Destination[];
  packages: TripPackage[];
  testimonials: Testimonial[];
  company: Company;
  legal: LegalDocument[];
  contact: Contact;
}
export interface TravelData extends CoreTravelData {
  industry?: IndustryCatalogData;
  documentation?: DocumentationItem[];
  catalogPdfs?: CatalogPdf[];
  seo?: SeoSettings;
}
export interface TravelRepository {
  load(signal?: AbortSignal): Promise<TravelData>;
}
