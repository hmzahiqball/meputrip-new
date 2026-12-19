-- ============================================================================
-- MEPUTRIP MIGRATION 004: TESTIMONI ASLI DARI INSTAGRAM (@meputrip.travel)
-- Sumber: Komentar postingan Instagram Trip Kaliurang, Yogyakarta (Moms Preneur)
-- Jalankan di Supabase SQL Editor setelah 001 (dan 003). Idempotent.
-- ============================================================================

begin;

-- 1. Tambah kolom info sumber testimoni (platform / akun / tautan postingan)
alter table public.testimonials
  add column if not exists source_label text,
  add column if not exists source_url text;

-- 2. Nonaktifkan testimoni dummy prototype agar tidak tampil bersama ulasan asli
update public.testimonials
set is_published = false
where id = 'example-1';

-- 3. Insert / Update seluruh testimoni dari tangkapan layar komentar Instagram
insert into public.testimonials (
  id,
  package_id,
  name,
  quote,
  trip_label,
  source_label,
  source_url,
  rating,
  is_demo,
  is_published,
  visited_at,
  sort_order
)
values
  (
    'ig-amelisavero',
    'trip-jawa',
    '@amelisavero',
    'Mepu Trip bukan sekadar perjalanan, tapi cara baru menikmati hidup lebih berwarna.. Aaseekk. 🔥😍😍sukses selalu @meputrip.travel .. Di tunggu Next trip nya😍😍',
    'Trip Kaliurang, Yogyakarta',
    'Komentar Instagram @meputrip.travel · 73 minggu lalu',
    'https://www.instagram.com/meputrip.travel/',
    5,
    false,
    true,
    null,
    1
  ),
  (
    'ig-ulfah-sani',
    'trip-jawa',
    '@ulfah.sani_',
    'Mau seru mau happy mau nyaman mau aman pelayanan terbaik & pengalaman liburan yg menyenangkan jangan salah pilih & ragu untuk memakai jasa @meputrip.travel untuk perjalanan liburan mu... 🔥❤️😍💃🥰😘👌',
    'Trip Kaliurang, Yogyakarta',
    'Komentar Instagram @meputrip.travel · 73 minggu lalu',
    'https://www.instagram.com/meputrip.travel/',
    5,
    false,
    true,
    null,
    2
  ),
  (
    'ig-euis-mulyani',
    'trip-jawa',
    '@euis.mulyani.18',
    'Moms Preneur emang teope begete kalau bikin trip always bikin kita happy dan kali ini adalah trip tergokil dan happy maksimal...makasih buketu teh Agys dan sahabat MP',
    'Trip Moms Preneur · Kaliurang, Yogyakarta',
    'Komentar Instagram @meputrip.travel · 73 minggu lalu',
    'https://www.instagram.com/meputrip.travel/',
    5,
    false,
    true,
    null,
    3
  ),
  (
    'ig-tami-sentana',
    'trip-jawa',
    '@tami_sentana',
    'masyaallah.. liburan seru gkan bisa dilupain n pastinya pengen di ulang lagi dgn destinasi yg lebih seru lg.. thanks mepu.. 🙏🥰',
    'Trip Kaliurang, Yogyakarta',
    'Komentar Instagram @meputrip.travel · 73 minggu lalu',
    'https://www.instagram.com/meputrip.travel/',
    5,
    false,
    true,
    null,
    4
  ),
  (
    'ig-yuliyuliana691',
    'trip-jawa',
    '@yuliyuliana691',
    'Mantaaaffff surantaffff endol takendol kendol Mepurtip...terus melaju dengan hati membuat kami selalu menanti...WELLLLLLLL',
    'Trip Kaliurang, Yogyakarta',
    'Komentar Instagram @meputrip.travel · 73 minggu lalu',
    'https://www.instagram.com/meputrip.travel/',
    5,
    false,
    true,
    null,
    5
  ),
  (
    'ig-maringan-bdg',
    'trip-jawa',
    '@maringan_bdg',
    'Keseruan yg super2 top ini mah baru merasakan happy yg sangat2 happy kereeeen MEPU trip',
    'Trip Kaliurang, Yogyakarta',
    'Komentar Instagram @meputrip.travel · 73 minggu lalu',
    'https://www.instagram.com/meputrip.travel/',
    5,
    false,
    true,
    null,
    6
  ),
  (
    'ig-ramabeningfamily',
    'trip-jawa',
    '@ramabeningfamily',
    'Seru susah move on🔥😍',
    'Trip Kaliurang, Yogyakarta',
    'Komentar Instagram @meputrip.travel · 73 minggu lalu',
    'https://www.instagram.com/meputrip.travel/',
    5,
    false,
    true,
    null,
    7
  ),
  (
    'ig-moms-preneur-healing',
    'trip-jawa',
    '@moms_preneur_',
    'pengen healing lagi 😂😂',
    'Trip Moms Preneur · Kaliurang, Yogyakarta',
    'Komentar Instagram @meputrip.travel · 73 minggu lalu',
    'https://www.instagram.com/meputrip.travel/',
    5,
    false,
    true,
    null,
    8
  ),
  (
    'ig-moms-preneur-next',
    'trip-jawa',
    '@moms_preneur_',
    'MEPU trip next trip ya',
    'Trip Moms Preneur · Kaliurang, Yogyakarta',
    'Komentar Instagram @meputrip.travel · 73 minggu lalu',
    'https://www.instagram.com/meputrip.travel/',
    5,
    false,
    true,
    null,
    9
  ),
  -- Komentar reaksi emoji saja (disimpan sebagai draft / non-publish agar tampilan tetap rapi)
  (
    'ig-affiliatemasterclass2025',
    'trip-jawa',
    '@affiliatemasterclass2025',
    '😍😍😍',
    'Trip Kaliurang, Yogyakarta',
    'Komentar Instagram @meputrip.travel · 75 minggu lalu',
    'https://www.instagram.com/meputrip.travel/',
    5,
    false,
    false,
    null,
    10
  ),
  (
    'ig-dietwith-davina',
    'trip-jawa',
    '@dietwith.davina',
    '👏👏',
    'Trip Kaliurang, Yogyakarta',
    'Komentar Instagram @meputrip.travel · 73 minggu lalu',
    'https://www.instagram.com/meputrip.travel/',
    5,
    false,
    false,
    null,
    11
  )
on conflict (id) do update set
  package_id = excluded.package_id,
  name = excluded.name,
  quote = excluded.quote,
  trip_label = excluded.trip_label,
  source_label = excluded.source_label,
  source_url = excluded.source_url,
  rating = excluded.rating,
  is_demo = excluded.is_demo,
  is_published = excluded.is_published,
  sort_order = excluded.sort_order;

commit;
