-- Run with psql -v ON_ERROR_STOP=1 against an isolated local database with an
-- owner fixture. Rollback restores the original order items.
begin;

do $$
declare
  v_owner uuid;
  v_order uuid;
  v_day int := (now() at time zone 'Asia/Jakarta')::date - date '0001-01-01';
  v_windows int;
  v_rank int;
  v_a text;
  v_b text;
  v_result record;
begin
  select id into strict v_owner from public.users where role = 'owner' limit 1;
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);

  delete from public.item_pesanan;
  insert into public.pesanan(kode_pesanan, nama_pelanggan, status, dibuat_oleh)
    values ('__candidate_tail_test', 'Tail test fixture', 'diproses', v_owner)
    returning id into v_order;

  -- Pick a catalog size for which today's window starts beyond rank 3000.
  select min(windows) into v_windows
    from generate_series(2, 16) as windows
   where v_day % windows <> 0;
  v_rank := 2751 + 250 * (v_day % v_windows);
  v_a := to_char(v_rank, 'FM00000') || ' fixture rotary selector silver contacts';
  v_b := to_char(v_rank + 1, 'FM00000') || ' fixture rotary selector silver contact';

  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    select v_order,
           case rank
             when 2751 then '02751 fixture enclosed transformer primary voltage'
             when 2752 then '02752 fixture enclosed transformer primary voltages'
             when v_rank then v_a
             when v_rank + 1 then v_b
             else to_char(rank, 'FM00000') || ' ' || md5(rank::text)
           end,
           1, 0
      from generate_series(1, 2750 + 250 * v_windows) as rank;

  select * into strict v_result from public.cari_kandidat_kemiripan(2);
  assert v_result.kunci_a = v_a and v_result.kunci_b = v_b
     and v_result.prioritas = 2 and v_result.skor >= 0.45,
    'an underfilled batch must probe the selected window beyond rank 3000';
end
$$;

rollback;
