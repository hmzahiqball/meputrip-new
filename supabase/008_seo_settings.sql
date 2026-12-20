-- =============================================================================
-- 008: Konfigurasi Google SEO terpusat (seo_settings)
-- Jalankan setelah 007 di Supabase SQL Editor. Idempoten (aman diulang).
--
-- Singleton (id = true): menyimpan metadata global, Open Graph, Twitter Card,
-- Google Search Console verification, JSON-LD TravelAgency, dan override
-- title/description per halaman katalog agar bisa diatur langsung dari CMS.
-- =============================================================================

create table if not exists public.seo_settings (
  id boolean primary key default true check (id = true),
  site_url text not null default 'https://meputrip.com/',
  site_name text not null default 'Mepu Trip Travel',
  default_title text not null default 'Mepu Trip Travel — Wisata Edukatif, Kunjungan Industri & Open Trip Indonesia',
  default_description text not null default 'Jelajahi wisata alam Pulau Jawa, paket open & private trip Indonesia, serta program kunjungan industri kampus dan sekolah bersama PT Mepu Trip Travel.',
  keywords text not null default 'travel indonesia, kunjungan industri pulau jawa, wisata alam jawa, open trip indonesia, private trip kampus, agen perjalanan bandung, mepu trip travel',
  og_image_url text not null default '/images/bromo.jpg',
  twitter_handle text not null default '@meputrip.travel',
  google_site_verification text not null default '',
  robots_directive text not null default 'index, follow' check (robots_directive in ('index, follow', 'noindex, nofollow')),
  agency_legal_name text not null default 'PT Mepu Trip Travel',
  price_range text not null default 'Rp550.000 - Rp3.500.000',
  area_served text not null default 'Indonesia',
  page_overrides jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_seo_settings_updated_at on public.seo_settings;
create trigger trg_seo_settings_updated_at
  before update on public.seo_settings
  for each row execute function public.set_updated_at();

alter table public.seo_settings enable row level security;

drop policy if exists "Public read seo_settings" on public.seo_settings;
drop policy if exists "Admin write seo_settings" on public.seo_settings;
create policy "Public read seo_settings"
  on public.seo_settings for select using (true);
create policy "Admin write seo_settings"
  on public.seo_settings for all
  using (public.is_admin())
  with check (public.is_admin());

-- Jika 007_roles.sql sudah terpasang, batasi penulisan seo_settings ke owner saja.
do $$
begin
  if exists (
    select 1 from pg_proc
    where proname = 'is_owner' and pronamespace = 'public'::regnamespace
  ) then
    drop policy if exists "Owner only insert" on public.seo_settings;
    drop policy if exists "Owner only update" on public.seo_settings;
    drop policy if exists "Owner only delete" on public.seo_settings;
    create policy "Owner only insert" on public.seo_settings as restrictive
      for insert with check (public.is_owner());
    create policy "Owner only update" on public.seo_settings as restrictive
      for update using (public.is_owner()) with check (public.is_owner());
    create policy "Owner only delete" on public.seo_settings as restrictive
      for delete using (public.is_owner());
  end if;
end;
$$;

-- Seed default awal (aman jika sudah pernah diisi)
insert into public.seo_settings (id)
values (true)
on conflict (id) do nothing;

-- Perbarui otomatis jika sebelumnya sempat tersimpan dengan URL GitHub Pages
update public.seo_settings
set site_url = 'https://meputrip.com/'
where id = true
  and site_url = 'https://hmzahiqball.github.io/meputrip-new/';
