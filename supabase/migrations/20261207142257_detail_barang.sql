-- Item sales detail for a group or a single normalized key. Weeks start on
-- Monday in Jakarta. Sales totals exclude cancelled orders.
create or replace function public.detail_barang(p_barang_id uuid, p_kunci text)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $function$
declare
  v_nama text;
  v_kunci text[];
  v_detail jsonb;
begin
  if public.current_user_role() is distinct from 'owner' then
    raise exception 'Hanya pemilik.';
  end if;

  if (p_barang_id is null) = (p_kunci is null) then
    raise exception 'Pilih salah satu barang atau kunci.';
  end if;

  if p_barang_id is not null then
    select b.nama into v_nama from public.barang b where b.id = p_barang_id;
    select array_agg(a.kunci order by a.kunci) into v_kunci
      from public.alias_barang a where a.barang_id = p_barang_id;
  else
    v_kunci := array[p_kunci];
    v_nama := public.nama_standar(v_kunci);
  end if;

  if v_nama is null then
    return null;
  end if;

  with penjualan as (
    select public.kunci_barang(i.nama_barang) as kunci, i.qty,
           date_trunc('week', p.created_at at time zone 'Asia/Jakarta')::date as minggu,
           p.pelanggan_id, p.nama_pelanggan
      from public.item_pesanan i
      join public.pesanan p on p.id = i.pesanan_id
     where public.kunci_barang(i.nama_barang) = any (v_kunci)
       and p.status <> 'dibatalkan'
  ), jumlah_ejaan as (
    select p.kunci, sum(p.qty) as qty
      from penjualan p
     group by p.kunci
  ), ejaan as (
    select k.kunci, coalesce(public.nama_standar(array[k.kunci]), k.kunci) as contoh_nama,
           coalesce(j.qty, 0) as terjual
      from unnest(v_kunci) as k(kunci)
      left join jumlah_ejaan j on j.kunci = k.kunci
  ), jumlah_mingguan as (
    select p.minggu, sum(p.qty) as qty
      from penjualan p
     group by p.minggu
  ), rentang as (
    select min(m.minggu) as awal, max(m.minggu) as akhir
      from jumlah_mingguan m
  ), mingguan as (
    select s.minggu::date as minggu, coalesce(m.qty, 0) as qty
      from rentang r
     cross join lateral generate_series(r.awal::timestamp, r.akhir::timestamp, interval '1 week') s(minggu)
      left join jumlah_mingguan m on m.minggu = s.minggu::date
  ), jumlah_pelanggan as (
    select p.pelanggan_id, case when p.pelanggan_id is null then lower(btrim(p.nama_pelanggan)) end as nama_tamu,
           min(nullif(btrim(p.nama_pelanggan), '')) as nama_pesanan, sum(p.qty) as qty
      from penjualan p
     group by p.pelanggan_id, case when p.pelanggan_id is null then lower(btrim(p.nama_pelanggan)) end
  ), pelanggan_teratas as (
    select coalesce(p.nama, j.nama_pesanan, 'Tanpa nama') as nama, j.qty
      from jumlah_pelanggan j
      left join public.pelanggan p on p.id = j.pelanggan_id
     order by j.qty desc, nama, j.pelanggan_id, j.nama_tamu
     limit 10
  )
  select jsonb_build_object(
    'nama', v_nama,
    'ejaan', coalesce((select jsonb_agg(e order by e.kunci) from ejaan e), '[]'::jsonb),
    'mingguan', coalesce((select jsonb_agg(m order by m.minggu) from mingguan m), '[]'::jsonb),
    'pelanggan_teratas', coalesce((
      select jsonb_agg(p order by p.qty desc, p.nama) from pelanggan_teratas p
    ), '[]'::jsonb)
  ) into v_detail;

  return v_detail;
end;
$function$;

revoke execute on function public.detail_barang(uuid, text) from public, anon;
grant execute on function public.detail_barang(uuid, text) to authenticated;
