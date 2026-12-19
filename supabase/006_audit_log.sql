-- =============================================================================
-- 006: Riwayat perubahan & tempat sampah CMS
-- Jalankan setelah 001–004 (dan 005 bila ada) di Supabase SQL Editor.
-- Idempoten (aman diulang). Bila 007 sudah dijalankan dan file ini diulang,
-- jalankan ulang 007 juga (007 menjadikan pulihkan/kembalikan khusus owner).
--
-- Setiap insert/update/delete pada tabel konten dicatat di public.audit_log
-- beserta data lama/baru, admin yang melakukannya dan id transaksinya. CMS
-- memakainya untuk tab "Riwayat": melihat perubahan, mengembalikan versi
-- sebelumnya, dan memulihkan data yang terhapus (termasuk baris anak yang
-- ikut terhapus lewat cascade dalam transaksi yang sama).
--
-- Inquiry sengaja tidak dicatat: isinya data pribadi pelanggan.
-- Log hanya bisa dibaca admin; tidak ada yang bisa mengubah/menghapusnya
-- lewat API (hanya trigger ini yang menulis). Lihat bagian retensi di bawah.
-- =============================================================================

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  row_id text not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  old_data jsonb,
  new_data jsonb,
  actor uuid,
  actor_email text,
  tx bigint not null default txid_current(),
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_log_created on public.audit_log (created_at desc);
create index if not exists idx_audit_log_row on public.audit_log (table_name, row_id);
create index if not exists idx_audit_log_deletes on public.audit_log (tx) where action = 'delete';

create or replace function public.log_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  old_json jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  new_json jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  rec jsonb := coalesce(new_json, old_json);
  who uuid := auth.uid();
begin
  -- An update that only touched updated_at is not a change worth keeping.
  if tg_op = 'UPDATE' and (old_json - 'updated_at') = (new_json - 'updated_at') then
    return null;
  end if;
  insert into public.audit_log (table_name, row_id, action, old_data, new_data, actor, actor_email)
  values (
    tg_table_name,
    coalesce(
      rec ->> 'id',
      concat_ws(':',
        rec ->> 'package_id', rec ->> 'destination_id',
        rec ->> 'program_id', rec ->> 'site_id')
    ),
    lower(tg_op),
    old_json,
    new_json,
    who,
    (select email from public.admin_users where user_id = who)
  );
  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'media_assets', 'regions', 'cities', 'destinations', 'packages',
    'package_destinations', 'package_itineraries', 'package_inclusions',
    'package_departures', 'industry_programs', 'industry_sites',
    'industry_program_sites', 'testimonials', 'testimonial_media',
    'documentation_gallery', 'catalog_pdfs', 'legal_documents',
    'company_profile', 'contact_settings'
  ] loop
    execute format('drop trigger if exists trg_audit on public.%I', t);
    execute format(
      'create trigger trg_audit after insert or update or delete on public.%I
         for each row execute function public.log_change()', t);
  end loop;
end;
$$;

alter table public.audit_log enable row level security;

drop policy if exists "Admin read audit_log" on public.audit_log;
create policy "Admin read audit_log" on public.audit_log
  for select using (public.is_admin());

-- No insert/update/delete policy: only the trigger (security definer) writes.
revoke insert, update, delete, truncate on public.audit_log from anon, authenticated;

-- Retensi: log yang lebih tua dari 180 hari dibuang saat ada perubahan baru,
-- paling banyak sekali per hari, supaya tabel tidak tumbuh tanpa batas.
create or replace function public.prune_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.audit_log
    where created_at > now() - interval '1 day' and id < new.id
  ) then
    delete from public.audit_log where created_at < now() - interval '180 days';
  end if;
  return null;
end;
$$;

drop trigger if exists trg_audit_prune on public.audit_log;
create trigger trg_audit_prune after insert on public.audit_log
  for each row execute function public.prune_audit_log();

-- -----------------------------------------------------------------------------
-- Pulihkan & kembalikan (dipanggil CMS lewat RPC). security invoker: RLS tabel
-- tetap berlaku, jadi hanya admin yang bisa. Satu panggilan = satu transaksi:
-- semua baris pulih, atau tidak ada sama sekali.
-- -----------------------------------------------------------------------------

-- Parent tables first, so children find their foreign keys on restore.
create or replace function public.audit_table_order(t text)
returns int
language sql
immutable
as $$
  select coalesce(array_position(array[
    'media_assets', 'regions', 'cities', 'destinations', 'packages',
    'package_destinations', 'package_itineraries', 'package_inclusions',
    'package_departures', 'industry_programs', 'industry_sites',
    'industry_program_sites', 'testimonials', 'testimonial_media',
    'documentation_gallery', 'catalog_pdfs', 'legal_documents',
    'company_profile', 'contact_settings'
  ], t), 999);
$$;

-- Re-inserts every row deleted in transaction p_tx (e.g. a package together
-- with the itinerary rows its delete cascaded to). Returns the row count.
create or replace function public.restore_deleted(p_tx bigint)
returns int
language plpgsql
security invoker
set search_path = public
as $$
declare
  entry record;
  restored int := 0;
begin
  if not public.is_admin() then
    raise exception 'Hanya admin yang bisa memulihkan data';
  end if;
  for entry in
    select table_name, old_data from public.audit_log
    where tx = p_tx and action = 'delete'
    order by public.audit_table_order(table_name), id
  loop
    execute format(
      'insert into public.%I select (jsonb_populate_record(null::public.%I, $1)).*',
      entry.table_name, entry.table_name)
    using entry.old_data;
    restored := restored + 1;
  end loop;
  if restored = 0 then
    raise exception 'Tidak ada data terhapus pada transaksi %', p_tx;
  end if;
  return restored;
end;
$$;

-- Puts a row back to how it was before the logged update p_id.
create or replace function public.revert_change(p_id bigint)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  entry public.audit_log;
  cols text;
begin
  if not public.is_admin() then
    raise exception 'Hanya admin yang bisa mengembalikan perubahan';
  end if;
  select * into entry from public.audit_log where id = p_id and action = 'update';
  if not found then
    raise exception 'Perubahan % tidak ditemukan', p_id;
  end if;
  select string_agg(format('%I', k), ', ') into cols
  from jsonb_object_keys(entry.old_data) k
  where k not in ('id', 'created_at', 'updated_at');
  execute format(
    'update public.%I t set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where t.id::text = $2',
    entry.table_name, cols, cols, entry.table_name)
  using entry.old_data, entry.row_id;
  if not found then
    raise exception 'Data % sudah tidak ada', entry.row_id;
  end if;
end;
$$;

revoke execute on function public.restore_deleted(bigint) from public, anon;
revoke execute on function public.revert_change(bigint) from public, anon;
grant execute on function public.restore_deleted(bigint) to authenticated;
grant execute on function public.revert_change(bigint) to authenticated;
