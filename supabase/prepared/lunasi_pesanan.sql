-- Apply before deploying the order-list payment shortcut.
create or replace function public.lunasi_pesanan(p_pesanan_id uuid, p_tanggal_bayar date)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  sisa numeric;
begin
  if owner_id is null or public.current_user_role() is distinct from 'owner' then
    raise insufficient_privilege using message = 'Hanya owner yang dapat mencatat pembayaran.';
  end if;
  if p_tanggal_bayar is null or not isfinite(p_tanggal_bayar) then
    raise invalid_parameter_value using message = 'Tanggal pembayaran tidak valid.';
  end if;

  -- Payment and item writes already update their parent through triggers. Take
  -- that lock before reading the balance, and keep it through the payment insert.
  perform 1 from public.pesanan where id = p_pesanan_id for no key update;
  if not found then
    raise no_data_found using message = 'Pesanan tidak ditemukan.';
  end if;

  select
    coalesce((select sum(subtotal) from public.item_pesanan_owner where pesanan_id = p_pesanan_id), 0)
    - coalesce((select sum(jumlah) from public.pembayaran_owner where pesanan_id = p_pesanan_id), 0)
  into sisa;
  if sisa <= 0 then
    return false;
  end if;

  insert into public.pembayaran (pesanan_id, jumlah, metode, catatan, dibayar_pada, dicatat_oleh)
  values (p_pesanan_id, sisa, 'transfer', null, p_tanggal_bayar::timestamp at time zone 'UTC', owner_id);
  return true;
end;
$$;

revoke execute on function public.lunasi_pesanan(uuid, date) from public, anon;
grant execute on function public.lunasi_pesanan(uuid, date) to authenticated;
