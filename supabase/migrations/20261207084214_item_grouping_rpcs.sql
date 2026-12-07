-- Item grouping RPCs (owner only, SECURITY INVOKER; RLS on the grouping tables
-- is the real boundary, the explicit role check gives a clean error message):
--   nama_standar(text[])           most frequent original spelling among keys
--   jawab_usulan(uuid, text)       answer a similarity question (ya / tidak)
--   keluarkan_ejaan(text)          remove one spelling from its group
--   ubah_nama_barang(uuid, text)   rename a group
--   daftar_usulan(int)             the owner's pending queue, as groups

create or replace function public.nama_standar(p_kuncis text[])
returns text
language sql
stable
set search_path = public
as $function$
  select i.nama_barang
    from public.item_pesanan i
    join public.pesanan p on p.id = i.pesanan_id
   where public.kunci_barang(i.nama_barang) = any (p_kuncis)
   group by i.nama_barang
   order by count(*) desc, max(p.created_at) desc, i.nama_barang
   limit 1;
$function$;

create or replace function public.jawab_usulan(p_id uuid, p_jawaban text)
returns void
language plpgsql
set search_path = public
as $function$
declare
  u public.usulan_kemiripan%rowtype;
  ga uuid; gb uuid;
  keep uuid; drop_id uuid;
  na bigint; nb bigint;
  v_nama text;
begin
  if public.current_user_role() is distinct from 'owner' then
    raise exception 'Hanya pemilik.';
  end if;
  if p_jawaban is null or p_jawaban not in ('ya', 'tidak') then
    raise exception 'Jawaban tidak valid.';
  end if;

  select * into u from public.usulan_kemiripan where id = p_id for update;
  if not found or u.status <> 'menunggu' then
    return;
  end if;

  if p_jawaban = 'tidak' then
    update public.usulan_kemiripan
       set status = 'tidak', dijawab_oleh = auth.uid(), dijawab_pada = now()
     where id = u.id;
    return;
  end if;

  select barang_id into ga from public.alias_barang where kunci = u.kunci_a;
  select barang_id into gb from public.alias_barang where kunci = u.kunci_b;

  if ga is null and gb is null then
    v_nama := coalesce(public.nama_standar(array[u.kunci_a, u.kunci_b]), u.kunci_a);
    insert into public.barang(nama) values (v_nama) returning id into keep;
    insert into public.alias_barang(kunci, barang_id, dibuat_oleh)
      values (u.kunci_a, keep, auth.uid()), (u.kunci_b, keep, auth.uid());
  elsif gb is null then
    insert into public.alias_barang(kunci, barang_id, dibuat_oleh)
      values (u.kunci_b, ga, auth.uid());
  elsif ga is null then
    insert into public.alias_barang(kunci, barang_id, dibuat_oleh)
      values (u.kunci_a, gb, auth.uid());
  elsif ga <> gb then
    select count(*) into na from public.alias_barang where barang_id = ga;
    select count(*) into nb from public.alias_barang where barang_id = gb;
    if na > nb then
      keep := ga; drop_id := gb;
    elsif nb > na then
      keep := gb; drop_id := ga;
    elsif (select created_at from public.barang where id = ga)
          <= (select created_at from public.barang where id = gb) then
      keep := ga; drop_id := gb;
    else
      keep := gb; drop_id := ga;
    end if;
    update public.alias_barang set barang_id = keep where barang_id = drop_id;
    delete from public.barang where id = drop_id;
  end if;

  update public.usulan_kemiripan
     set status = 'ya', dijawab_oleh = auth.uid(), dijawab_pada = now()
   where id = u.id;

  -- Any other open question whose two keys now share a group is answered.
  update public.usulan_kemiripan q
     set status = 'otomatis_sudah_sama', dijawab_pada = now()
    from public.alias_barang aa, public.alias_barang ab
   where q.status = 'menunggu'
     and q.id <> u.id
     and aa.kunci = q.kunci_a
     and ab.kunci = q.kunci_b
     and aa.barang_id = ab.barang_id;
end;
$function$;

create or replace function public.keluarkan_ejaan(p_kunci text)
returns void
language plpgsql
set search_path = public
as $function$
declare
  g uuid;
  n bigint;
begin
  if public.current_user_role() is distinct from 'owner' then
    raise exception 'Hanya pemilik.';
  end if;

  select barang_id into g from public.alias_barang where kunci = p_kunci for update;
  if g is null then
    return;
  end if;

  update public.usulan_kemiripan q
     set status = 'tidak', dijawab_oleh = auth.uid(), dijawab_pada = now()
   where q.status in ('ya', 'otomatis_sudah_sama')
     and ((q.kunci_a = p_kunci and q.kunci_b in
             (select kunci from public.alias_barang where barang_id = g and kunci <> p_kunci))
       or (q.kunci_b = p_kunci and q.kunci_a in
             (select kunci from public.alias_barang where barang_id = g and kunci <> p_kunci)));

  delete from public.alias_barang where kunci = p_kunci;

  select count(*) into n from public.alias_barang where barang_id = g;
  if n <= 1 then
    delete from public.barang where id = g; -- cascades the last alias
  end if;
end;
$function$;

create or replace function public.ubah_nama_barang(p_barang_id uuid, p_nama text)
returns void
language plpgsql
set search_path = public
as $function$
begin
  if public.current_user_role() is distinct from 'owner' then
    raise exception 'Hanya pemilik.';
  end if;
  if p_nama is null or btrim(p_nama) = '' then
    raise exception 'Nama tidak boleh kosong.';
  end if;
  update public.barang set nama = btrim(p_nama) where id = p_barang_id;
end;
$function$;

create or replace function public.daftar_usulan(p_limit int default 5)
returns table(
  id uuid, total_menunggu bigint,
  kunci_a text, nama_a text, ejaan_a int, terjual_a bigint,
  kunci_b text, nama_b text, ejaan_b int, terjual_b bigint
)
language plpgsql
stable
set search_path = public
as $function$
begin
  if public.current_user_role() is distinct from 'owner' then
    raise exception 'Hanya pemilik.';
  end if;

  return query
  with total as (
    select count(*) as n from public.usulan_kemiripan where status = 'menunggu'
  ), top as (
    select u.id, u.kunci_a, u.kunci_b, u.prioritas, u.created_at
      from public.usulan_kemiripan u
     where u.status = 'menunggu'
     order by u.prioritas desc, u.created_at
     limit greatest(p_limit, 0)
  )
  select t.id, (select n from total),
         t.kunci_a, sa.nama, sa.ejaan, sa.terjual,
         t.kunci_b, sb.nama, sb.ejaan, sb.terjual
    from top t
    cross join lateral (
      select coalesce(b.nama, public.nama_standar(array[t.kunci_a])) as nama,
             coalesce(g.keys, array[t.kunci_a]) as keys,
             coalesce(cardinality(g.keys), 1) as ejaan,
             (select count(*) from public.item_pesanan i
                join public.pesanan p on p.id = i.pesanan_id
               where p.status <> 'dibatalkan'
                 and public.kunci_barang(i.nama_barang)
                     = any (coalesce(g.keys, array[t.kunci_a]))) as terjual
        from (select 1) one
        left join public.alias_barang al on al.kunci = t.kunci_a
        left join public.barang b on b.id = al.barang_id
        left join lateral (
          select array_agg(x.kunci) as keys
            from public.alias_barang x where x.barang_id = al.barang_id
        ) g on true
    ) sa
    cross join lateral (
      select coalesce(b.nama, public.nama_standar(array[t.kunci_b])) as nama,
             coalesce(cardinality(g.keys), 1) as ejaan,
             (select count(*) from public.item_pesanan i
                join public.pesanan p on p.id = i.pesanan_id
               where p.status <> 'dibatalkan'
                 and public.kunci_barang(i.nama_barang)
                     = any (coalesce(g.keys, array[t.kunci_b]))) as terjual
        from (select 1) one
        left join public.alias_barang al on al.kunci = t.kunci_b
        left join public.barang b on b.id = al.barang_id
        left join lateral (
          select array_agg(x.kunci) as keys
            from public.alias_barang x where x.barang_id = al.barang_id
        ) g on true
    ) sb
   order by t.prioritas desc, t.created_at;
end;
$function$;

revoke all on function public.nama_standar(text[]) from public, anon;
revoke all on function public.jawab_usulan(uuid, text) from public, anon;
revoke all on function public.keluarkan_ejaan(text) from public, anon;
revoke all on function public.ubah_nama_barang(uuid, text) from public, anon;
revoke all on function public.daftar_usulan(int) from public, anon;
grant execute on function public.nama_standar(text[]) to authenticated;
grant execute on function public.jawab_usulan(uuid, text) to authenticated;
grant execute on function public.keluarkan_ejaan(text) to authenticated;
grant execute on function public.ubah_nama_barang(uuid, text) to authenticated;
grant execute on function public.daftar_usulan(int) to authenticated;
