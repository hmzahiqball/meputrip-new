-- ============================================================================
-- MEPUTRIP PRODUCTION SCHEMA (PostgreSQL / Supabase)
-- ============================================================================

-- 1. EXTENSIONS & ENUMS
create extension if not exists "pgcrypto";

do $$ begin
  create type public.city_kind as enum ('kota', 'kabupaten', 'kawasan');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.trip_type as enum ('open', 'private');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.inclusion_kind as enum ('included', 'excluded');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.departure_status as enum ('open', 'almost_full', 'full', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.inquiry_status as enum ('new', 'contacted', 'quoted', 'booked', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.catalog_category as enum ('nature', 'industry');
exception when duplicate_object then null; end $$;

-- Helper trigger untuk updated_at otomatis
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 2. ADMIN ACCESS CONTROL
-- ============================================================================
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  role text not null default 'owner',
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
  );
$$;

-- ============================================================================
-- 3. MEDIA & PHOTO ATTRIBUTION
-- ============================================================================
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  storage_bucket text,
  storage_path text,
  url text not null,
  alt_text text not null default '',
  caption text,
  title text,
  author text,
  source_url text,
  license text,
  license_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint media_url_format check (url ~ '^(https://|/images/)')
);

drop trigger if exists trg_media_assets_updated_at on public.media_assets;
create trigger trg_media_assets_updated_at
  before update on public.media_assets
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 4. WILAYAH & KOTA (Peta Eksplorasi)
-- ============================================================================
create table if not exists public.regions (
  id text primary key,
  name text not null,
  tagline text not null,
  description text not null,
  sort_order int not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_regions_updated_at on public.regions;
create trigger trg_regions_updated_at
  before update on public.regions
  for each row execute function public.set_updated_at();

create table if not exists public.cities (
  id text primary key,
  region_id text not null references public.regions(id) on update cascade on delete restrict,
  name text not null,
  kind public.city_kind,
  latitude double precision,
  longitude double precision,
  description text,
  is_published boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cities_id_region_unique unique (id, region_id),
  constraint cities_coordinates_pair check (
    (latitude is null and longitude is null) or
    (
      latitude between -90 and 90 and
      longitude between -180 and 180
    )
  )
);

create index if not exists idx_cities_region on public.cities(region_id);

drop trigger if exists trg_cities_updated_at on public.cities;
create trigger trg_cities_updated_at
  before update on public.cities
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 5. DESTINASI WISATA
-- ============================================================================
create table if not exists public.destinations (
  id text primary key,
  region_id text not null,
  city_id text not null,
  name text not null,
  category text not null,
  description text not null default '',
  media_id uuid references public.media_assets(id) on delete set null,
  fallback_image_url text,
  fallback_image_alt text not null default '',
  map_query text,
  is_featured boolean not null default false,
  is_published boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fk_destinations_city_region
    foreign key (city_id, region_id)
    references public.cities(id, region_id)
    on update cascade on delete restrict
);

create index if not exists idx_destinations_city on public.destinations(city_id);
create index if not exists idx_destinations_region_pub on public.destinations(region_id, is_published);

drop trigger if exists trg_destinations_updated_at on public.destinations;
create trigger trg_destinations_updated_at
  before update on public.destinations
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 6. PAKET PERJALANAN & DETAIL OPERASIONAL
-- ============================================================================
create table if not exists public.packages (
  id text primary key,
  region_id text not null,
  city_id text not null,
  name text not null,
  type public.trip_type not null,
  duration_label text not null,
  duration_days int check (duration_days is null or duration_days > 0),
  duration_nights int check (duration_nights is null or duration_nights >= 0),
  price_display text not null,
  price_amount numeric(12, 2) check (price_amount is null or price_amount >= 0),
  departure_summary text not null,
  availability_label text not null,
  min_pax int not null default 1 check (min_pax > 0),
  max_pax int check (max_pax is null or max_pax >= min_pax),
  media_id uuid references public.media_assets(id) on delete set null,
  fallback_image_url text not null default '/images/forest.jpg',
  description text not null,
  is_featured boolean not null default false,
  is_published boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fk_packages_city_region
    foreign key (city_id, region_id)
    references public.cities(id, region_id)
    on update cascade on delete restrict
);

create index if not exists idx_packages_region_pub on public.packages(region_id, is_published);

drop trigger if exists trg_packages_updated_at on public.packages;
create trigger trg_packages_updated_at
  before update on public.packages
  for each row execute function public.set_updated_at();

create table if not exists public.package_destinations (
  package_id text not null references public.packages(id) on update cascade on delete cascade,
  destination_id text not null references public.destinations(id) on update cascade on delete cascade,
  day_number int,
  sort_order int not null default 0,
  primary key (package_id, destination_id)
);

create table if not exists public.package_itineraries (
  id uuid primary key default gen_random_uuid(),
  package_id text not null references public.packages(id) on update cascade on delete cascade,
  day_number int not null check (day_number > 0),
  title text not null,
  activities text not null,
  meals text,
  accommodation text,
  unique (package_id, day_number)
);

create table if not exists public.package_inclusions (
  id uuid primary key default gen_random_uuid(),
  package_id text not null references public.packages(id) on update cascade on delete cascade,
  kind public.inclusion_kind not null,
  item_text text not null,
  sort_order int not null default 0
);

create table if not exists public.package_departures (
  id uuid primary key default gen_random_uuid(),
  package_id text not null references public.packages(id) on update cascade on delete cascade,
  departure_date date not null,
  return_date date,
  quota_total int not null check (quota_total > 0),
  quota_booked int not null default 0 check (quota_booked >= 0 and quota_booked <= quota_total),
  price_override numeric(12, 2),
  status public.departure_status not null default 'open',
  notes text,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 7. KUNJUNGAN INDUSTRI
-- ============================================================================
create table if not exists public.industry_programs (
  id text primary key,
  name text not null unique,
  description text,
  sort_order int not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_industry_programs_updated_at on public.industry_programs;
create trigger trg_industry_programs_updated_at
  before update on public.industry_programs
  for each row execute function public.set_updated_at();

create table if not exists public.industry_sites (
  id text primary key,
  city_id text references public.cities(id) on update cascade on delete set null,
  name text not null,
  location_address text not null,
  map_query text,
  official_source_url text,
  photo_reference_url text,
  note text,
  media_id uuid references public.media_assets(id) on delete set null,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_industry_sites_updated_at on public.industry_sites;
create trigger trg_industry_sites_updated_at
  before update on public.industry_sites
  for each row execute function public.set_updated_at();

create table if not exists public.industry_program_sites (
  program_id text not null references public.industry_programs(id) on update cascade on delete cascade,
  site_id text not null references public.industry_sites(id) on update cascade on delete cascade,
  sort_order int not null default 0,
  primary key (program_id, site_id)
);

-- ============================================================================
-- 8. REVIEW, DOKUMENTASI & KATALOG PDF
-- ============================================================================
create table if not exists public.testimonials (
  id text primary key,
  package_id text references public.packages(id) on update cascade on delete set null,
  name text not null,
  quote text not null,
  trip_label text not null,
  source_label text,
  source_url text,
  rating int not null check (rating between 1 and 5),
  is_demo boolean not null default false,
  is_published boolean not null default true,
  visited_at date,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_testimonials_updated_at on public.testimonials;
create trigger trg_testimonials_updated_at
  before update on public.testimonials
  for each row execute function public.set_updated_at();

create table if not exists public.testimonial_media (
  id uuid primary key default gen_random_uuid(),
  testimonial_id text not null references public.testimonials(id) on update cascade on delete cascade,
  media_type text not null default 'image' check (media_type in ('image', 'video')),
  url text not null,
  caption text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  constraint testimonial_media_url_format check (url ~ '^(https://|/images/|/videos/)')
);

create index if not exists idx_testimonial_media_parent
  on public.testimonial_media(testimonial_id, sort_order);

create table if not exists public.documentation_gallery (
  id uuid primary key default gen_random_uuid(),
  region_id text references public.regions(id) on update cascade on delete set null,
  destination_id text references public.destinations(id) on update cascade on delete set null,
  package_id text references public.packages(id) on update cascade on delete set null,
  media_id uuid not null references public.media_assets(id) on delete restrict,
  title text not null,
  caption text,
  taken_at date,
  is_published boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.catalog_pdfs (
  id text primary key,
  category public.catalog_category not null,
  title text not null,
  file_url text not null,
  version text not null default '1.0',
  is_published boolean not null default true,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_catalog_pdfs_updated_at on public.catalog_pdfs;
create trigger trg_catalog_pdfs_updated_at
  before update on public.catalog_pdfs
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 9. PROFIL PERUSAHAAN, LEGALITAS, KONTAK & INQUIRY LEADS
-- ============================================================================
create table if not exists public.company_profile (
  id boolean primary key default true check (id = true),
  name text not null,
  story text not null,
  vision text not null,
  mission text not null,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_company_profile_updated_at on public.company_profile;
create trigger trg_company_profile_updated_at
  before update on public.company_profile
  for each row execute function public.set_updated_at();

create table if not exists public.contact_settings (
  id boolean primary key default true check (id = true),
  whatsapp text not null default '',
  email text not null default '',
  phone text not null default '',
  address text not null default '',
  instagram text not null default '',
  hours text not null default '',
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_contact_settings_updated_at on public.contact_settings;
create trigger trg_contact_settings_updated_at
  before update on public.contact_settings
  for each row execute function public.set_updated_at();

create table if not exists public.legal_documents (
  id text primary key,
  title text not null,
  document_number text,
  status text not null,
  url text not null default '',
  file_type text not null default 'pdf' check (file_type in ('pdf', 'image', 'link')),
  is_published boolean not null default true,
  sort_order int not null default 0,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_legal_documents_updated_at on public.legal_documents;
create trigger trg_legal_documents_updated_at
  before update on public.legal_documents
  for each row execute function public.set_updated_at();

create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null check (char_length(customer_name) <= 80),
  destination_or_topic text not null check (char_length(destination_or_topic) <= 150),
  people_count int not null check (people_count between 1 and 500),
  planned_month text not null,
  notes text default '' check (char_length(notes) <= 1000),
  source_page text,
  status public.inquiry_status not null default 'new',
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_inquiries_updated_at on public.inquiries;
create trigger trg_inquiries_updated_at
  before update on public.inquiries
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 10. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
alter table public.admin_users enable row level security;
alter table public.media_assets enable row level security;
alter table public.regions enable row level security;
alter table public.cities enable row level security;
alter table public.destinations enable row level security;
alter table public.packages enable row level security;
alter table public.package_destinations enable row level security;
alter table public.package_itineraries enable row level security;
alter table public.package_inclusions enable row level security;
alter table public.package_departures enable row level security;
alter table public.industry_programs enable row level security;
alter table public.industry_sites enable row level security;
alter table public.industry_program_sites enable row level security;
alter table public.testimonials enable row level security;
alter table public.testimonial_media enable row level security;
alter table public.documentation_gallery enable row level security;
alter table public.catalog_pdfs enable row level security;
alter table public.company_profile enable row level security;
alter table public.contact_settings enable row level security;
alter table public.legal_documents enable row level security;
alter table public.inquiries enable row level security;

drop policy if exists "Admin read admin_users" on public.admin_users;
create policy "Admin read admin_users" on public.admin_users for select using (public.is_admin());

drop policy if exists "Public read media" on public.media_assets;
drop policy if exists "Admin write media" on public.media_assets;
create policy "Public read media" on public.media_assets for select using (true);
create policy "Admin write media" on public.media_assets for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read regions" on public.regions;
drop policy if exists "Admin write regions" on public.regions;
create policy "Public read regions" on public.regions for select using (is_published or public.is_admin());
create policy "Admin write regions" on public.regions for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read cities" on public.cities;
drop policy if exists "Admin write cities" on public.cities;
create policy "Public read cities" on public.cities for select using (is_published or public.is_admin());
create policy "Admin write cities" on public.cities for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read destinations" on public.destinations;
drop policy if exists "Admin write destinations" on public.destinations;
create policy "Public read destinations" on public.destinations for select using (is_published or public.is_admin());
create policy "Admin write destinations" on public.destinations for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read packages" on public.packages;
drop policy if exists "Admin write packages" on public.packages;
create policy "Public read packages" on public.packages for select using (is_published or public.is_admin());
create policy "Admin write packages" on public.packages for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read pkg_dest" on public.package_destinations;
drop policy if exists "Admin write pkg_dest" on public.package_destinations;
create policy "Public read pkg_dest" on public.package_destinations for select using (true);
create policy "Admin write pkg_dest" on public.package_destinations for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read pkg_itin" on public.package_itineraries;
drop policy if exists "Admin write pkg_itin" on public.package_itineraries;
create policy "Public read pkg_itin" on public.package_itineraries for select using (true);
create policy "Admin write pkg_itin" on public.package_itineraries for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read pkg_incl" on public.package_inclusions;
drop policy if exists "Admin write pkg_incl" on public.package_inclusions;
create policy "Public read pkg_incl" on public.package_inclusions for select using (true);
create policy "Admin write pkg_incl" on public.package_inclusions for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read pkg_dep" on public.package_departures;
drop policy if exists "Admin write pkg_dep" on public.package_departures;
create policy "Public read pkg_dep" on public.package_departures for select using (true);
create policy "Admin write pkg_dep" on public.package_departures for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read ind_programs" on public.industry_programs;
drop policy if exists "Admin write ind_programs" on public.industry_programs;
create policy "Public read ind_programs" on public.industry_programs for select using (is_published or public.is_admin());
create policy "Admin write ind_programs" on public.industry_programs for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read ind_sites" on public.industry_sites;
drop policy if exists "Admin write ind_sites" on public.industry_sites;
create policy "Public read ind_sites" on public.industry_sites for select using (is_published or public.is_admin());
create policy "Admin write ind_sites" on public.industry_sites for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read ind_prog_sites" on public.industry_program_sites;
drop policy if exists "Admin write ind_prog_sites" on public.industry_program_sites;
create policy "Public read ind_prog_sites" on public.industry_program_sites for select using (true);
create policy "Admin write ind_prog_sites" on public.industry_program_sites for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read testimonials" on public.testimonials;
drop policy if exists "Admin write testimonials" on public.testimonials;
create policy "Public read testimonials" on public.testimonials for select using (is_published or public.is_admin());
create policy "Admin write testimonials" on public.testimonials for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read testimonial_media" on public.testimonial_media;
drop policy if exists "Admin write testimonial_media" on public.testimonial_media;
create policy "Public read testimonial_media" on public.testimonial_media for select using (true);
create policy "Admin write testimonial_media" on public.testimonial_media for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read gallery" on public.documentation_gallery;
drop policy if exists "Admin write gallery" on public.documentation_gallery;
create policy "Public read gallery" on public.documentation_gallery for select using (is_published or public.is_admin());
create policy "Admin write gallery" on public.documentation_gallery for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read pdfs" on public.catalog_pdfs;
drop policy if exists "Admin write pdfs" on public.catalog_pdfs;
create policy "Public read pdfs" on public.catalog_pdfs for select using (is_published or public.is_admin());
create policy "Admin write pdfs" on public.catalog_pdfs for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read company" on public.company_profile;
drop policy if exists "Admin write company" on public.company_profile;
create policy "Public read company" on public.company_profile for select using (true);
create policy "Admin write company" on public.company_profile for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read contact" on public.contact_settings;
drop policy if exists "Admin write contact" on public.contact_settings;
create policy "Public read contact" on public.contact_settings for select using (true);
create policy "Admin write contact" on public.contact_settings for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read legal" on public.legal_documents;
drop policy if exists "Admin write legal" on public.legal_documents;
create policy "Public read legal" on public.legal_documents for select using (is_published or public.is_admin());
create policy "Admin write legal" on public.legal_documents for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public insert inquiry" on public.inquiries;
drop policy if exists "Admin manage inquiries" on public.inquiries;
create policy "Public insert inquiry" on public.inquiries for insert with check (true);
create policy "Admin manage inquiries" on public.inquiries for all using (public.is_admin()) with check (public.is_admin());

-- ============================================================================
-- 11. SUPABASE STORAGE BUCKET & POLICY
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('meputrip-assets', 'meputrip-assets', true)
on conflict (id) do nothing;

drop policy if exists "Public read assets" on storage.objects;
drop policy if exists "Admin upload assets" on storage.objects;
drop policy if exists "Admin update assets" on storage.objects;
drop policy if exists "Admin delete assets" on storage.objects;

create policy "Public read assets"
  on storage.objects for select
  using (bucket_id = 'meputrip-assets');

create policy "Admin upload assets"
  on storage.objects for insert
  with check (bucket_id = 'meputrip-assets' and public.is_admin());

create policy "Admin update assets"
  on storage.objects for update
  using (bucket_id = 'meputrip-assets' and public.is_admin());

create policy "Admin delete assets"
  on storage.objects for delete
  using (bucket_id = 'meputrip-assets' and public.is_admin());
