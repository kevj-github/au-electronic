-- Include the final microsecond when measuring the length of the inclusive
-- current window, so the equally long previous window starts at its first day.
-- Item sales per group / ungrouped key for a period, with the previous period
-- of equal length for the trend. Owner only, SECURITY INVOKER (RLS on the
-- grouping tables is the real boundary). Reads no priced column.
-- Period filter uses pesanan.created_at, like dashboard_summary; cancelled
-- orders (status = 'dibatalkan') are excluded. Current period is
-- [p_from, p_to], previous has the same duration in microseconds and excludes p_from.
create or replace function public.penjualan_barang(
  p_from timestamptz,
  p_to timestamptz,
  p_cari text default null,
  p_limit int default 50,
  p_offset int default 0
)
returns table(
  barang_id uuid, kunci text, nama text,
  qty bigint, qty_sebelumnya bigint,
  jumlah_pesanan bigint, jumlah_pelanggan bigint,
  total_baris bigint
)
language plpgsql
stable
set search_path = public
set timezone = UTC
as $function$
declare
  v_prev_from timestamptz;
  v_pola text;
begin
  if public.current_user_role() is distinct from 'owner' then
    raise exception 'Hanya pemilik.';
  end if;

  -- A valid four-digit date range can project its comparison window before
  -- PostgreSQL's earliest timestamp. Every representable earlier sale qualifies.
  begin
    v_prev_from := p_from - (p_to - p_from) - interval '1 microsecond';
  exception when datetime_field_overflow then
    v_prev_from := '-infinity'::timestamptz;
  end;

  if nullif(btrim(p_cari), '') is not null then
    v_pola := '%' || replace(replace(replace(btrim(p_cari), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
  with baris as (
    select public.kunci_barang(i.nama_barang) as k,
           i.nama_barang,
           i.qty,
           i.pesanan_id,
           (p.created_at >= p_from) as sekarang,
           coalesce(p.pelanggan_id::text, 'n:' || lower(btrim(p.nama_pelanggan))) as pel
      from public.item_pesanan i
      join public.pesanan p on p.id = i.pesanan_id
     where p.status <> 'dibatalkan'
       and p.created_at >= v_prev_from
       and p.created_at <= p_to
  ), gabung as (
    select a.barang_id as bid,
           case when a.barang_id is null then b.k end as kn,
           sum(b.qty) filter (where b.sekarang)      as q,
           sum(b.qty) filter (where not b.sekarang)  as qp,
           count(distinct b.pesanan_id) filter (where b.sekarang) as jp,
           count(distinct b.pel) filter (where b.sekarang)        as jpl,
           mode() within group (order by b.nama_barang)           as nama_mode
      from baris b
      left join public.alias_barang a on a.kunci = b.k
     group by a.barang_id, case when a.barang_id is null then b.k end
  ), hasil as (
    select g.bid, g.kn,
           coalesce(br.nama, g.nama_mode) as nm,
           coalesce(g.q, 0)::bigint as q,
           coalesce(g.qp, 0)::bigint as qp,
           g.jp, g.jpl
      from gabung g
      left join public.barang br on br.id = g.bid
     where coalesce(g.q, 0) > 0 or coalesce(g.qp, 0) > 0
  ), tersaring as (
    select h.* from hasil h
     where v_pola is null
        or h.nm ilike v_pola
        or (h.kn is not null and h.kn ilike v_pola)
        or (h.bid is not null and exists (
              select 1 from public.alias_barang a2
               where a2.barang_id = h.bid and a2.kunci ilike v_pola))
  )
  select t.bid, t.kn, t.nm, t.q, t.qp, t.jp, t.jpl,
         count(*) over ()::bigint
    from tersaring t
   order by t.q desc, t.qp desc, t.nm, t.kn nulls first, t.bid
   limit greatest(coalesce(p_limit, 50), 1)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$function$;

revoke execute on function public.penjualan_barang(timestamptz, timestamptz, text, int, int) from public, anon;
grant execute on function public.penjualan_barang(timestamptz, timestamptz, text, int, int) to authenticated;
