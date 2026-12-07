-- Serialize group membership edits until the caller commits or rolls back.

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

  -- Both membership RPCs must take this lock before reading or locking any rows.
  perform pg_catalog.pg_advisory_xact_lock(1648513787, 1);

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

  -- Both membership RPCs must take this lock before reading or locking any rows.
  perform pg_catalog.pg_advisory_xact_lock(1648513787, 1);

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
