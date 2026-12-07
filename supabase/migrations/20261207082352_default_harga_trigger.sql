-- Default price for item_pesanan lines (spec section 6).
--
--  * isi_harga_default(): BEFORE INSERT/UPDATE trigger that fills harga_satuan from the
--    customer's most recent PAID price for the same item (or a confirmed group
--    of spellings), and always sets harga_otomatis (true only when it filled).
--  * guard_item_pesanan_write(): non-owner INSERT also forces harga_otomatis to
--    false (defence in depth; the trigger below does it again).
--  * create_pesanan_atomic(): a null / '' harga_satuan now reaches the table as
--    NULL ("no price given") instead of being coalesced to 0.

create or replace function public.isi_harga_default()
 returns trigger
 language plpgsql
 security definer
 set search_path = public
as $function$
declare
  v_pelanggan uuid;
  v_kunci     text;
  v_barang    uuid;
  v_harga     numeric;
begin
  -- UPDATE: harga_otomatis is database-controlled. Changing the price clears
  -- the flag (the owner has now chosen it); nothing else can set it to true.
  if tg_op = 'UPDATE' then
    new.harga_otomatis := case
      when new.harga_satuan is distinct from old.harga_satuan then false
      else old.harga_otomatis end;
    return new;
  end if;

  -- INSERT. Eligible: owner left the price blank (null), or a non-owner insert (the
  -- write guard has already forced harga_satuan to 0 for them).
  if not (new.harga_satuan is null
          or public.current_user_role() is distinct from 'owner') then
    new.harga_otomatis := false;
    return new;
  end if;

  select p.pelanggan_id into v_pelanggan
    from public.pesanan p where p.id = new.pesanan_id;

  if v_pelanggan is not null then
    v_kunci := public.kunci_barang(new.nama_barang);
    select a.barang_id into v_barang
      from public.alias_barang a where a.kunci = v_kunci;

    select i.harga_satuan into v_harga
      from public.item_pesanan i
      join public.pesanan p on p.id = i.pesanan_id
     where p.pelanggan_id = v_pelanggan
       and p.status <> 'dibatalkan'
       and i.pesanan_id <> new.pesanan_id
       and i.harga_satuan > 0
       and public.kunci_barang(i.nama_barang) in (
             select v_kunci
             union
             select a2.kunci from public.alias_barang a2
              where v_barang is not null and a2.barang_id = v_barang)
     order by p.created_at desc, i.id desc
     limit 1;
  end if;

  new.harga_otomatis := v_harga is not null;
  new.harga_satuan   := coalesce(v_harga, 0);
  return new;
end;
$function$;

-- harga_otomatis is fully database-controlled (INSERT and UPDATE, owner
-- included); the app never writes it.
--
-- The "zz" prefix matters: BEFORE triggers fire in name order, and this one
-- must run AFTER item_pesanan_write_guard, which zeroes harga_satuan for
-- non-owners. Renaming it to sort earlier would let the guard overwrite the
-- default.
drop trigger if exists item_pesanan_zz_isi_harga_default on public.item_pesanan;
create trigger item_pesanan_zz_isi_harga_default
  before insert or update of harga_satuan, harga_otomatis on public.item_pesanan
  for each row execute function public.isi_harga_default();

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
    new.harga_satuan   := 0;
    new.harga_otomatis := false;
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

create or replace function public.create_pesanan_atomic(
  p_pelanggan_id       uuid,
  p_nama_pelanggan     text,
  p_catatan            text,
  p_tanggal_pengiriman date,
  p_items              jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_pesanan_id uuid;
  v_kode       text;
  v_role       text := public.current_user_role();
  v_locked     text;
begin
  if v_role is null then
    raise exception 'Tidak terautentikasi.';
  end if;

  if p_pelanggan_id is null and coalesce(btrim(p_nama_pelanggan), '') = '' then
    raise exception 'Pilih pelanggan atau masukkan nama pelanggan.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'Tambahkan minimal satu barang.';
  end if;

  -- Mirrors requireUnlocked() in the app: helpers only, fail closed on a
  -- missing/unreadable row rather than treating it as unlocked.
  if v_role <> 'owner' then
    select value into v_locked
      from public.settings
     where key = 'pesanan_locked';

    if v_locked is null then
      raise exception 'Tidak dapat memverifikasi status kunci pesanan.';
    end if;
    if v_locked = 'true' then
      raise exception 'Pembuatan pesanan baru sedang dikunci oleh pemilik.';
    end if;
  end if;

  -- Validated here too, not just in the app: this is what the `check (qty > 0)`
  -- violation used to look like, and a direct RPC caller skips the app checks.
  if exists (
    select 1
      from jsonb_array_elements(p_items) as it
     where coalesce(btrim(it->>'nama_barang'), '') = ''
  ) then
    raise exception 'Nama barang tidak boleh kosong.';
  end if;

  if exists (
    select 1
      from jsonb_array_elements(p_items) as it
     where (it->>'qty') is null
        or (it->>'qty') !~ '^[0-9]+$'
        or (it->>'qty')::numeric < 1
  ) then
    raise exception 'Qty setiap barang harus berupa angka bulat minimal 1.';
  end if;

  v_kode := public.next_kode_pesanan();

  -- dibuat_oleh and status are overwritten by guard_pesanan_write for
  -- non-owners; passing them keeps the owner path explicit.
  insert into public.pesanan (
    kode_pesanan, pelanggan_id, nama_pelanggan, catatan,
    tanggal_pengiriman, dibuat_oleh, status
  )
  values (
    v_kode,
    p_pelanggan_id,
    case when p_pelanggan_id is null then nullif(btrim(p_nama_pelanggan), '') end,
    nullif(btrim(p_catatan), ''),
    p_tanggal_pengiriman,
    auth.uid(),
    'diproses'
  )
  returning id into v_pesanan_id;

  -- harga_satuan is zeroed by guard_item_pesanan_write for non-owners, so the
  -- value sent by a helper is irrelevant.
  insert into public.item_pesanan (pesanan_id, nama_barang, qty, harga_satuan, catatan_item)
  select v_pesanan_id,
         btrim(it->>'nama_barang'),
         (it->>'qty')::numeric,
         nullif(it->>'harga_satuan', '')::numeric,
         null
    from jsonb_array_elements(p_items) as it;

  return v_pesanan_id;
end;
$$;
