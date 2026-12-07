-- Nightly similarity candidates (spec §5 step 1). Names only: reads
-- item_pesanan.nama_barang, pesanan.status, alias_barang, usulan_kemiripan; no
-- priced column. service_role only (the nightly job's admin client).
--
-- Perf: instead of a cross join of every key against every key, each key probes
-- the GIN trigram index on kunci_barang(nama_barang) with the `%` operator
-- (threshold set to 0.45 for the call), so only near neighbours are visited.
create or replace function public.cari_kandidat_kemiripan(p_limit int default 300)
returns table(kunci_a text, kunci_b text, skor real, prioritas bigint)
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
begin
  perform set_config('pg_trgm.similarity_threshold', '0.45', true);

  return query
  with k as materialized (
    select public.kunci_barang(i.nama_barang) as kunci, count(*) as n
      from public.item_pesanan i
      join public.pesanan p on p.id = i.pesanan_id
     where p.status <> 'dibatalkan'
     group by 1
  ),
  nb as (
    select a.kunci as ka, b.kunci as kb, a.n + b.n as pr
      from k a
      cross join lateral (
        select distinct public.kunci_barang(i2.nama_barang) as kunci
          from public.item_pesanan i2
         where public.kunci_barang(i2.nama_barang) % a.kunci
           and public.kunci_barang(i2.nama_barang) > a.kunci
      ) c
      join k b on b.kunci = c.kunci
  )
  select nb.ka, nb.kb, similarity(nb.ka, nb.kb)::real, nb.pr
    from nb
   where similarity(nb.ka, nb.kb) >= 0.45
     and not exists (select 1 from public.usulan_kemiripan u
                      where u.kunci_a = nb.ka and u.kunci_b = nb.kb)
     and not exists (select 1
                       from public.alias_barang x
                       join public.alias_barang y on y.barang_id = x.barang_id
                      where x.kunci = nb.ka and y.kunci = nb.kb)
   order by nb.pr desc, nb.ka, nb.kb
   limit greatest(p_limit, 0);
end;
$$;

revoke execute on function public.cari_kandidat_kemiripan(int) from public, anon, authenticated;
grant execute on function public.cari_kandidat_kemiripan(int) to service_role;
