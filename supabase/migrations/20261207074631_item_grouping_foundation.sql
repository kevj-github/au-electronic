-- Item grouping foundation (spec docs/superpowers/specs/2026-12-07-item-grouping-sales-insights-design.md §1, §2).
--
--   * kunci_barang(text): the one name key used everywhere names are compared.
--   * barang / alias_barang / usulan_kemiripan: owner-only grouping tables and
--     the similarity-suggestion queue. Not added to the Realtime publication.
--   * item_pesanan.harga_otomatis: marks a price filled by the default-price
--     trigger (Task 2). It is price metadata, so it is masked like
--     harga_satuan: no column SELECT for anon/authenticated (none is granted
--     here, and the table-level grants on item_pesanan carry no `r`), the
--     owner reads it through item_pesanan_owner, and security_posture()
--     asserts it stays ungranted.

create extension if not exists pg_trgm with schema extensions;

-- 1. Name key ---------------------------------------------------------------
-- Lowercase, trim, collapse whitespace runs (including the non-breaking space
-- phone keyboards insert) to one space. No abbreviation expansion or word
-- reordering: that is the owner's job via groups, so the automatic key is
-- never wrong.
create or replace function public.kunci_barang(p_nama text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select pg_catalog.btrim(
           pg_catalog.regexp_replace(
             pg_catalog.lower(p_nama),
             '[[:space:]' || pg_catalog.chr(160) || ']+', ' ', 'g'),
           ' ')
$$;

create index if not exists item_pesanan_kunci_idx
  on public.item_pesanan (public.kunci_barang(nama_barang));

create index if not exists item_pesanan_kunci_trgm_idx
  on public.item_pesanan using gin (public.kunci_barang(nama_barang) extensions.gin_trgm_ops);

-- 2. Tables -----------------------------------------------------------------
create table if not exists public.barang (
  id         uuid primary key default gen_random_uuid(),
  nama       text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.alias_barang (
  kunci       text primary key,
  barang_id   uuid not null references public.barang(id) on delete cascade,
  dibuat_oleh uuid references public.users(id) on delete set null,
  created_at  timestamptz not null default now()
);

create index if not exists alias_barang_barang_id_idx
  on public.alias_barang (barang_id);

create table if not exists public.usulan_kemiripan (
  id            uuid primary key default gen_random_uuid(),
  kunci_a       text not null,
  kunci_b       text not null,
  skor_trigram  real,
  ai_putusan    text check (ai_putusan in ('sama','ragu','beda')),
  ai_alasan     text,
  prioritas     int not null default 0,
  status        text not null default 'menunggu'
                  check (status in ('menunggu','ya','tidak','otomatis_beda','otomatis_sudah_sama')),
  dijawab_oleh  uuid references public.users(id) on delete set null,
  dijawab_pada  timestamptz,
  created_at    timestamptz not null default now(),
  unique (kunci_a, kunci_b),
  check (kunci_a < kunci_b)
);

create index if not exists usulan_kemiripan_status_prioritas_idx
  on public.usulan_kemiripan (status, prioritas desc);

-- RLS: owner-only for every action; helpers get nothing.
alter table public.barang           enable row level security;
alter table public.alias_barang     enable row level security;
alter table public.usulan_kemiripan enable row level security;

create policy barang_select on public.barang for select using (current_user_role() = 'owner');
create policy barang_insert on public.barang for insert with check (current_user_role() = 'owner');
create policy barang_update on public.barang for update using (current_user_role() = 'owner') with check (current_user_role() = 'owner');
create policy barang_delete on public.barang for delete using (current_user_role() = 'owner');

create policy alias_barang_select on public.alias_barang for select using (current_user_role() = 'owner');
create policy alias_barang_insert on public.alias_barang for insert with check (current_user_role() = 'owner');
create policy alias_barang_update on public.alias_barang for update using (current_user_role() = 'owner') with check (current_user_role() = 'owner');
create policy alias_barang_delete on public.alias_barang for delete using (current_user_role() = 'owner');

create policy usulan_kemiripan_select on public.usulan_kemiripan for select using (current_user_role() = 'owner');
create policy usulan_kemiripan_insert on public.usulan_kemiripan for insert with check (current_user_role() = 'owner');
create policy usulan_kemiripan_update on public.usulan_kemiripan for update using (current_user_role() = 'owner') with check (current_user_role() = 'owner');
create policy usulan_kemiripan_delete on public.usulan_kemiripan for delete using (current_user_role() = 'owner');

-- 3. harga_otomatis ---------------------------------------------------------
alter table public.item_pesanan
  add column if not exists harga_otomatis boolean not null default false;

-- Appended last so the existing columns and the owner-check predicate are
-- unchanged. create or replace keeps the view's owner, options and grants.
create or replace view public.item_pesanan_owner as
  select i.id,
         i.pesanan_id,
         i.nama_barang,
         i.qty,
         i.harga_satuan,
         i.subtotal,
         i.diambil_oleh_helper,
         i.dicek_oleh_owner,
         i.jumlah_diambil,
         i.harga_otomatis
    from public.item_pesanan i
   where current_user_role() = 'owner';

-- 4. Write guard: helpers cannot flip harga_otomatis on UPDATE ---------------
-- Live definition, with only the harga_otomatis line added to the UPDATE branch.
create or replace function public.guard_item_pesanan_write()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_status text;
begin
  if new.jumlah_diambil > new.qty then
    new.jumlah_diambil := new.qty;
  end if;
  if new.jumlah_diambil < 0 then
    new.jumlah_diambil := 0;
  end if;

  if public.current_user_role() = 'owner' then
    return new;
  end if;

  select status into v_status from public.pesanan where id = new.pesanan_id;

  if v_status in ('selesai', 'dibatalkan') then
    raise exception 'Pesanan yang sudah selesai atau dibatalkan tidak bisa diubah.';
  end if;

  if tg_op = 'INSERT' then
    new.harga_satuan := 0;
    return new;
  end if;

  -- UPDATE: revert owner-only fields
  new.harga_satuan     := old.harga_satuan;
  new.harga_otomatis   := old.harga_otomatis;
  new.dicek_oleh_owner := old.dicek_oleh_owner;
  new.pesanan_id       := old.pesanan_id;

  return new;
end;
$function$;

-- 5. security_posture(): assert harga_otomatis stays ungranted --------------
-- Live definition, with only the item_pesanan column filter widened.
create or replace function public.security_posture()
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public', 'pg_catalog'
as $function$
  select jsonb_build_object(

    'priced_column_grants', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'table', c.relname, 'column', att.attname,
               'grantee', a.grantee::regrole::text)
             order by c.relname, att.attname, a.grantee::regrole::text), '[]'::jsonb)
        from pg_class c
        join pg_namespace n   on n.oid = c.relnamespace
        join pg_attribute att on att.attrelid = c.oid
        cross join lateral aclexplode(att.attacl) a
       where n.nspname = 'public'
         and ((c.relname = 'item_pesanan' and att.attname in ('harga_satuan','subtotal','harga_otomatis'))
           or (c.relname = 'pembayaran'   and att.attname = 'jumlah'))
         and a.privilege_type = 'SELECT'
         and a.grantee::regrole::text in ('anon','authenticated')
    ),

    'table_select_grants', (
      select coalesce(jsonb_agg(distinct jsonb_build_object(
               'table', c.relname, 'grantee', a.grantee::regrole::text)), '[]'::jsonb)
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        cross join lateral aclexplode(c.relacl) a
       where n.nspname = 'public'
         and c.relname in ('item_pesanan','pembayaran')
         and a.privilege_type = 'SELECT'
         and a.grantee::regrole::text in ('anon','authenticated')
    ),

    'owner_views', (
      select coalesce(jsonb_object_agg(c.relname, jsonb_build_object(
               'rechecks_owner',
                 pg_get_viewdef(c.oid, true) like '%current_user_role() = ''owner''%',
               'security_invoker',
                 coalesce(array_to_string(c.reloptions,',') like '%security_invoker=true%', false)
             )), '{}'::jsonb)
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public'
         and c.relname in ('item_pesanan_owner','pembayaran_owner','pesanan_unpaid_owner')
    ),

    'realtime_tables', (
      select coalesce(jsonb_agg(tablename order by tablename), '[]'::jsonb)
        from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public'
    )
  );
$function$;
