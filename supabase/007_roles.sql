-- =============================================================================
-- 007: Role admin — owner & editor
-- Jalankan setelah 006 di Supabase SQL Editor. Idempoten (aman diulang).
--
-- owner  : semua akses (semua admin yang sudah ada bernilai 'owner',
--          jadi tidak ada yang berubah bagi mereka).
-- editor : boleh menambah & mengubah konten, mengunggah foto, membaca dan
--          memperbarui inquiry. TIDAK boleh menghapus data atau file,
--          memulihkan/mengembalikan dari riwayat, atau mengubah profil
--          perusahaan, kontak dan dokumen legal.
--
-- Pembatasan memakai policy RESTRICTIVE: berlaku di atas policy admin yang
-- sudah ada (keduanya harus lolos), tanpa mengubah policy lama.
--
-- Menambah editor (akun harus sudah dibuat di Authentication > Users):
--   insert into public.admin_users (user_id, email, role)
--   select id, email, 'editor' from auth.users where email = 'editor@contoh.com';
-- =============================================================================

alter table public.admin_users
  drop constraint if exists admin_users_role_check;
alter table public.admin_users
  add constraint admin_users_role_check check (role in ('owner', 'editor')) not valid;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = auth.uid() and role = 'owner'
  );
$$;

do $$
declare
  t text;
begin
  -- Deleting is owner-only everywhere.
  foreach t in array array[
    'media_assets', 'regions', 'cities', 'destinations', 'packages',
    'package_destinations', 'package_itineraries', 'package_inclusions',
    'package_departures', 'industry_programs', 'industry_sites',
    'industry_program_sites', 'testimonials', 'testimonial_media',
    'documentation_gallery', 'catalog_pdfs', 'inquiries'
  ] loop
    execute format('drop policy if exists "Owner only delete" on public.%I', t);
    execute format(
      'create policy "Owner only delete" on public.%I as restrictive
         for delete using (public.is_owner())', t);
  end loop;

  -- Company identity and legal documents: every write is owner-only.
  foreach t in array array['company_profile', 'contact_settings', 'legal_documents'] loop
    execute format('drop policy if exists "Owner only insert" on public.%I', t);
    execute format('drop policy if exists "Owner only update" on public.%I', t);
    execute format('drop policy if exists "Owner only delete" on public.%I', t);
    execute format(
      'create policy "Owner only insert" on public.%I as restrictive
         for insert with check (public.is_owner())', t);
    execute format(
      'create policy "Owner only update" on public.%I as restrictive
         for update using (public.is_owner()) with check (public.is_owner())', t);
    execute format(
      'create policy "Owner only delete" on public.%I as restrictive
         for delete using (public.is_owner())', t);
  end loop;
end;
$$;

-- Removing stored files is owner-only as well.
drop policy if exists "Owner only delete assets" on storage.objects;
create policy "Owner only delete assets" on storage.objects as restrictive
  for delete using (bucket_id <> 'meputrip-assets' or public.is_owner());

-- Restore / revert (006) become owner-only.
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
  if not public.is_owner() then
    raise exception 'Hanya owner yang bisa memulihkan data';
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
  if not public.is_owner() then
    raise exception 'Hanya owner yang bisa mengembalikan perubahan';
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
