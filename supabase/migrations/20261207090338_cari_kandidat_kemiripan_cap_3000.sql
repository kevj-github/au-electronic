-- Lower the probe cap from 5000 to 3000 keys: measured worst case (limit above the number of valid pairs) was 7.6s at 5000, too close to the 8s authenticator statement_timeout. Otherwise identical to 20261207090255.
-- the `authenticator` role's statement_timeout = 8s (service_role has no
-- override of its own, so it inherits that), and the previous version took
-- ~7.4s regardless of p_limit. A role-level setting is not changed.
--
-- Keys are probed best-sellers first (n = non-cancelled line count) in
-- batches. A pair (x, y) scores n_x + n_y, so every pair not yet found
-- involves only unprobed keys and scores <= 2 * (next key's n). Probing stops
-- once the p_limit-th best valid pair already scores more than that bound,
-- so the head of the list is exact and the cost scales with p_limit.
-- If fewer than p_limit valid pairs exist, probing stops at v_cap keys
-- (~4.5s worst case) and returns what it found: the pairs missed are those
-- between the rarest-selling keys, the lowest priority anyway.
create or replace function public.cari_kandidat_kemiripan(p_limit int default 300)
returns table(kunci_a text, kunci_b text, skor real, prioritas bigint)
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_batch constant int := 250;
  v_cap   constant int := 3000;
  v_from  int := 1;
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

  while v_from <= least(v_total, v_cap) loop
    insert into _pp
    select least(a.kunci, b.kunci), greatest(a.kunci, b.kunci), a.n + b.n
      from _kk a
      join _kk b on b.kunci <> a.kunci and b.kunci % a.kunci
     where a.rn >= v_from and a.rn < v_from + v_batch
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
    exit when v_next is null or (v_t is not null and 2 * v_next < v_t);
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
