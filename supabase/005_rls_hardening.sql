-- =============================================================================
-- 005: RLS hardening
-- Jalankan setelah 001–004 di Supabase SQL Editor. Idempoten (aman diulang).
-- Tidak mengubah akses CMS: admin (public.is_admin()) tetap membaca dan
-- menulis semua baris seperti sebelumnya.
-- =============================================================================

-- 1. Baris turunan mengikuti visibilitas induknya.
--    Sebelumnya `using (true)`: itinerary, fasilitas, jadwal keberangkatan
--    (kuota, harga khusus), media testimoni, dan relasi program milik draft
--    yang belum dipublikasikan bisa dibaca siapa pun lewat API publik.

drop policy if exists "Public read pkg_dest" on public.package_destinations;
create policy "Public read pkg_dest"
  on public.package_destinations for select
  using (exists (
    select 1 from public.packages p
    where p.id = package_destinations.package_id and (p.is_published or public.is_admin())
  ));

drop policy if exists "Public read pkg_itin" on public.package_itineraries;
create policy "Public read pkg_itin"
  on public.package_itineraries for select
  using (exists (
    select 1 from public.packages p
    where p.id = package_itineraries.package_id and (p.is_published or public.is_admin())
  ));

drop policy if exists "Public read pkg_incl" on public.package_inclusions;
create policy "Public read pkg_incl"
  on public.package_inclusions for select
  using (exists (
    select 1 from public.packages p
    where p.id = package_inclusions.package_id and (p.is_published or public.is_admin())
  ));

drop policy if exists "Public read pkg_dep" on public.package_departures;
create policy "Public read pkg_dep"
  on public.package_departures for select
  using (exists (
    select 1 from public.packages p
    where p.id = package_departures.package_id and (p.is_published or public.is_admin())
  ));

drop policy if exists "Public read ind_prog_sites" on public.industry_program_sites;
create policy "Public read ind_prog_sites"
  on public.industry_program_sites for select
  using (exists (
    select 1 from public.industry_programs ip
    where ip.id = industry_program_sites.program_id and (ip.is_published or public.is_admin())
  ));

drop policy if exists "Public read testimonial_media" on public.testimonial_media;
create policy "Public read testimonial_media"
  on public.testimonial_media for select
  using (exists (
    select 1 from public.testimonials t
    where t.id = testimonial_media.testimonial_id and (t.is_published or public.is_admin())
  ));

-- 2. Formulir publik hanya boleh mengisi kolom formulir.
--    Sebelumnya pengunjung anonim bisa ikut mengisi status, admin_notes,
--    created_at, dst. Policy "Public insert inquiry" tetap berlaku; yang
--    dibatasi adalah kolomnya. CMS hanya select/update/delete inquiries,
--    jadi tidak terdampak.
revoke insert on public.inquiries from anon, authenticated;
grant insert (
  customer_name,
  destination_or_topic,
  people_count,
  planned_month,
  notes,
  source_page
) on public.inquiries to anon, authenticated;
