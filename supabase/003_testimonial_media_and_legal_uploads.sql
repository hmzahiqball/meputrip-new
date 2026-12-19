-- ============================================================================
-- MEPUTRIP MIGRATION 003:
-- 1. Foto & Video pada Testimoni (testimonial_media)
-- 2. Upload PDF / Foto Surat Legalitas (file_type pada legal_documents)
-- Jalankan file ini di Supabase SQL Editor (aman dijalankan ulang / idempotent).
-- ============================================================================

-- 1. Tabel media testimoni (mendukung banyak foto & video per testimoni)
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

alter table public.testimonial_media enable row level security;

drop policy if exists "Public read testimonial_media" on public.testimonial_media;
drop policy if exists "Admin write testimonial_media" on public.testimonial_media;

create policy "Public read testimonial_media"
  on public.testimonial_media for select
  using (true);

create policy "Admin write testimonial_media"
  on public.testimonial_media for all
  using (public.is_admin())
  with check (public.is_admin());

-- 2. Tambah kolom file_type pada legal_documents (pdf | image | link)
alter table public.legal_documents
  add column if not exists file_type text not null default 'pdf'
  check (file_type in ('pdf', 'image', 'link'));

-- 3. Pastikan bucket meputrip-assets mengizinkan MIME image, video, dan PDF
--    (jika bucket sebelumnya dibuat tanpa batas MIME, allowed_mime_types = null sudah mengizinkan semua)
update storage.buckets
set public = true,
    file_size_limit = 52428800 -- 50 MB (cukup untuk foto resolusi tinggi, PDF, dan video singkat)
where id = 'meputrip-assets';
