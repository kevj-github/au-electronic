-- Perf rewrite of cari_kandidat_kemiripan: a cross join of every key against every key is ~33M similarity calls,
-- and probing the item_pesanan trigram index once per key costs ~3ms each (the
-- expression is re-evaluated per heap row; ~24s measured on ~8,100 keys).
-- Instead the distinct non-cancelled keys go into a small temp table with its
-- own GIN trigram index, and each key probes that with `%` (threshold 0.45).
create or replace function public.cari_kandidat_kemiripan(p_limit int default 300)
returns table(kunci_a text, kunci_b text, skor real, prioritas bigint)
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
begin
  perform set_config('pg_trgm.similarity_threshold', '0.45', true);

  create temp table _kk on commit drop as
    select public.kunci_barang(i.nama_barang) as kunci, count(*) as n
      from public.item_pesanan i
      join public.pesanan p on p.id = i.pesanan_id
     where p.status <> 'dibatalkan'
     group by 1;
  create index on _kk using gin (kunci extensions.gin_trgm_ops);
  analyze _kk;

  return query
  with nb as (
    select a.kunci as ka, b.kunci as kb, a.n + b.n as pr
      from _kk a
      join _kk b on b.kunci > a.kunci and b.kunci % a.kunci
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
