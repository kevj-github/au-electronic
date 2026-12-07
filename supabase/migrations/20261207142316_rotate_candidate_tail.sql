-- Preserve the 3,000-key probe budget while allowing rare pairs outside the
-- fixed prefix to surface. When the common keys cannot fill the requested
-- batch, spend the last 250 probes on a different tail window each Jakarta day.
-- Each probe still checks the entire key index for partners.
create or replace function public.cari_kandidat_kemiripan(p_limit int default 300)
returns table(kunci_a text, kunci_b text, skor real, prioritas bigint)
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_batch constant int := 250;
  v_cap   constant int := 3000;
  v_tail_start constant int := v_cap - v_batch + 1;
  v_from  int := 1;
  v_end   int;
  v_windows int;
  v_window  int;
  v_total int;
  v_t     bigint;
  v_next  bigint;
begin
  if p_limit is null or p_limit <= 0 then
    return;
  end if;

  perform set_config('pg_trgm.similarity_threshold', '0.45', true);

  create temp table _kk on commit drop as
    select kunci, n, row_number() over (order by n desc, kunci)::int as rn
      from (select public.kunci_barang(i.nama_barang) as kunci, count(*) as n
              from public.item_pesanan i
              join public.pesanan p on p.id = i.pesanan_id
             where p.status <> 'dibatalkan'
             group by 1) s;
  create index on _kk using gin (kunci extensions.gin_trgm_ops);
  create unique index on _kk (rn);
  analyze _kk;

  create temp table _pp (ka text, kb text, pr bigint, primary key (ka, kb)) on commit drop;

  select count(*) into v_total from _kk;

  v_end := least(v_total, v_cap) + 1;
  while v_from < v_end loop
    insert into _pp
    select least(a.kunci, b.kunci), greatest(a.kunci, b.kunci), a.n + b.n
      from _kk a
      join _kk b on b.kunci <> a.kunci and b.kunci % a.kunci
     where a.rn >= v_from and a.rn < least(v_from + v_batch, v_end)
       and similarity(a.kunci, b.kunci) >= 0.45
       and not exists (select 1 from public.usulan_kemiripan u
                        where u.kunci_a = least(a.kunci, b.kunci)
                          and u.kunci_b = greatest(a.kunci, b.kunci))
       and not exists (select 1
                         from public.alias_barang x
                         join public.alias_barang y on y.barang_id = x.barang_id
                        where x.kunci = a.kunci and y.kunci = b.kunci)
    on conflict do nothing;

    v_from := v_from + v_batch;

    select pr into v_t from _pp order by pr desc, ka, kb offset p_limit - 1 limit 1;
    select n into v_next from _kk where rn = v_from;
    -- Before any jump, all unprobed pairs have both keys ranked at v_from
    -- or later. If the p_limit-th result beats that bound, the top is exact.
    exit when v_next is null or (v_t is not null and 2 * v_next < v_t);

    if v_from = v_tail_start and v_total > v_cap and v_t is null then
      v_windows := (v_total - v_tail_start + v_batch) / v_batch;
      v_window := ((now() at time zone 'Asia/Jakarta')::date - date '0001-01-01') % v_windows;
      v_from := v_tail_start + v_window * v_batch;
      v_end := least(v_from + v_batch, v_total + 1);
    end if;
  end loop;

  return query
  select _pp.ka, _pp.kb, similarity(_pp.ka, _pp.kb)::real, _pp.pr
    from _pp
   order by _pp.pr desc, _pp.ka, _pp.kb
   limit p_limit;
end;
$$;

revoke execute on function public.cari_kandidat_kemiripan(int) from public, anon, authenticated;
grant execute on function public.cari_kandidat_kemiripan(int) to service_role;
