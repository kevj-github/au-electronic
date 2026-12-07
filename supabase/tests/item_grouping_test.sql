-- Item grouping / default price / sales insights: SQL assertions against the
-- LIVE project. Run the whole file with the Supabase MCP `execute_sql` tool.
--
-- PASS  = the call fails with exactly `ROLLBACK_OK`.
-- FAIL  = any other error (an assert message, a missing function, ...).
--
-- The final `raise exception` rolls back everything the block did, so running
-- it never changes production data. Later tasks append their cases above that
-- final line.
do $$
declare
  v_owner  uuid;
  v_helper uuid;
  v_barang uuid;
  v_count  bigint;
  v_state  text;
  v_c uuid; v_d uuid; v_e uuid; v_f uuid; v_g uuid;
  v_h1 uuid; v_n uuid; v_e1 uuid; v_e2 uuid; v_en uuid; v_f1 uuid; v_fn uuid;
  v_dn uuid; v_w uuid; v_gn uuid; v_new uuid; v_item uuid;
  v_harga numeric; v_oto boolean;
begin
  select id into v_owner  from public.users where role = 'owner'  limit 1;
  select id into v_helper from public.users where role = 'helper' limit 1;
  assert v_owner  is not null, 'no owner user to test with';
  assert v_helper is not null, 'no helper user to test with';

  ---------------------------------------------------------------------------
  -- Task 1: kunci_barang
  ---------------------------------------------------------------------------
  assert public.kunci_barang('  Timer  3' || chr(160) || 'Kabel ') = 'timer 3 kabel',
    'kunci_barang must lowercase, trim and collapse whitespace incl. NBSP';
  assert public.kunci_barang('Timer 3 kabel') = public.kunci_barang('timer  3 kabel'),
    'kunci_barang: phone-typed double space must give the same key';

  set local role authenticated;

  ---------------------------------------------------------------------------
  -- Task 1: owner can write the new tables
  ---------------------------------------------------------------------------
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);

  insert into public.barang(nama) values ('x') returning id into v_barang;
  insert into public.alias_barang(kunci, barang_id, dibuat_oleh)
    values ('__test_kunci_x', v_barang, v_owner);
  insert into public.usulan_kemiripan(kunci_a, kunci_b, status)
    values ('__test_a', '__test_b', 'menunggu');

  select count(*) into v_count from public.barang where id = v_barang;
  assert v_count = 1, 'owner must read back the barang row it inserted';

  ---------------------------------------------------------------------------
  -- Task 1: helpers see nothing in the grouping tables
  ---------------------------------------------------------------------------
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_helper, 'role', 'authenticated')::text, true);

  begin
    select count(*) into v_count from public.barang;
    assert v_count = 0, 'helper must not see barang rows';
  exception when insufficient_privilege then null;
  end;
  begin
    select count(*) into v_count from public.alias_barang;
    assert v_count = 0, 'helper must not see alias_barang rows';
  exception when insufficient_privilege then null;
  end;
  begin
    select count(*) into v_count from public.usulan_kemiripan;
    assert v_count = 0, 'helper must not see usulan_kemiripan rows';
  exception when insufficient_privilege then null;
  end;

  ---------------------------------------------------------------------------
  -- Task 1: harga_otomatis is masked like the other priced columns
  ---------------------------------------------------------------------------
  v_state := null;
  begin
    perform harga_otomatis from public.item_pesanan limit 1;
  exception when others then
    v_state := sqlstate;
  end;
  assert v_state = '42501',
    format('helper reading item_pesanan.harga_otomatis must raise 42501, got %s',
           coalesce(v_state, 'no error'));


  ---------------------------------------------------------------------------
  -- Task 2: default price trigger. Fixtures are written as the DB owner with
  -- owner claims (so the write guard treats them as owner inserts); the cases
  -- then insert as owner / helper, and results are read back as the DB owner.
  ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);

  insert into public.pelanggan(nama) values ('__t2_C') returning id into v_c;
  insert into public.pelanggan(nama) values ('__t2_D') returning id into v_d;
  insert into public.pelanggan(nama) values ('__t2_E') returning id into v_e;
  insert into public.pelanggan(nama) values ('__t2_F') returning id into v_f;
  insert into public.pelanggan(nama) values ('__t2_G') returning id into v_g;

  -- C: a finished order at 3500, and an open order to insert into.
  insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh, created_at)
    values ('__T2_H1', v_c, 'selesai', v_owner, now() - interval '10 days') returning id into v_h1;
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_h1, 'Kapasitor 1,5 uf ktk kbl', 1, 3500);
  insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh)
    values ('__T2_N', v_c, 'diproses', v_owner) returning id into v_n;

  -- (a) owner, blank price -> filled from history
  set local role authenticated;
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_n, 'kapasitor  1,5 uf ktk kbl', 1, null) returning id into v_item;
  reset role;
  select harga_satuan, harga_otomatis into v_harga, v_oto from public.item_pesanan where id = v_item;
  assert v_harga = 3500 and v_oto, format('(a) owner blank price: got %s / %s', v_harga, v_oto);

  -- (b) helper insert -> filled
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_helper, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_n, 'kapasitor  1,5 uf ktk kbl', 1, 0) returning id into v_item;
  reset role;
  select harga_satuan, harga_otomatis into v_harga, v_oto from public.item_pesanan where id = v_item;
  assert v_harga = 3500 and v_oto, format('(b) helper insert: got %s / %s', v_harga, v_oto);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);

  -- (c) owner types 4000 -> kept
  set local role authenticated;
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_n, 'kapasitor 1,5 uf ktk kbl', 1, 4000) returning id into v_item;
  reset role;
  select harga_satuan, harga_otomatis into v_harga, v_oto from public.item_pesanan where id = v_item;
  assert v_harga = 4000 and not v_oto, format('(c) typed 4000: got %s / %s', v_harga, v_oto);

  -- (d) owner types 0 -> kept (a deliberate free line is a real price)
  set local role authenticated;
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_n, 'kapasitor 1,5 uf ktk kbl', 1, 0) returning id into v_item;
  reset role;
  select harga_satuan, harga_otomatis into v_harga, v_oto from public.item_pesanan where id = v_item;
  assert v_harga = 0 and not v_oto, format('(d) typed 0: got %s / %s', v_harga, v_oto);

  -- (e) a paid price behind a later free one
  insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh, created_at)
    values ('__T2_E1', v_e, 'selesai', v_owner, now() - interval '20 days') returning id into v_e1;
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_e1, 'Kabel NYA', 1, 3500);
  insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh, created_at)
    values ('__T2_E2', v_e, 'selesai', v_owner, now() - interval '10 days') returning id into v_e2;
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_e2, 'Kabel NYA', 1, 0);
  insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh)
    values ('__T2_EN', v_e, 'diproses', v_owner) returning id into v_en;
  set local role authenticated;
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_en, 'kabel nya', 1, null) returning id into v_item;
  reset role;
  select harga_satuan, harga_otomatis into v_harga, v_oto from public.item_pesanan where id = v_item;
  assert v_harga = 3500 and v_oto, format('(e) paid behind free: got %s / %s', v_harga, v_oto);

  -- (f) customer with no history -> 0, not automatic
  insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh)
    values ('__T2_DN', v_d, 'diproses', v_owner) returning id into v_dn;
  set local role authenticated;
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_dn, 'Kapasitor 1,5 uf ktk kbl', 1, null) returning id into v_item;
  reset role;
  select harga_satuan, harga_otomatis into v_harga, v_oto from public.item_pesanan where id = v_item;
  assert v_harga = 0 and not v_oto, format('(f) other customer: got %s / %s', v_harga, v_oto);

  -- (g) confirmed group: a different spelling of the same item
  insert into public.barang(nama) values ('__t2 kapasitor') returning id into v_item;
  insert into public.alias_barang(kunci, barang_id)
    values (public.kunci_barang('kap 1,5uf'), v_item),
           (public.kunci_barang('kapasitor 1,5 uf ktk kbl'), v_item);
  set local role authenticated;
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_n, 'KAP 1,5uf', 1, null) returning id into v_item;
  reset role;
  select harga_satuan, harga_otomatis into v_harga, v_oto from public.item_pesanan where id = v_item;
  assert v_harga = 3500 and v_oto, format('(g) group: got %s / %s', v_harga, v_oto);

  -- (h) cancelled orders never supply a price
  insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh, created_at)
    values ('__T2_F1', v_f, 'dibatalkan', v_owner, now() - interval '5 days') returning id into v_f1;
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_f1, 'Lem tembak', 1, 5000);
  insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh)
    values ('__T2_FN', v_f, 'diproses', v_owner) returning id into v_fn;
  set local role authenticated;
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_fn, 'Lem tembak', 1, null) returning id into v_item;
  reset role;
  select harga_satuan, harga_otomatis into v_harga, v_oto from public.item_pesanan where id = v_item;
  assert v_harga = 0 and not v_oto, format('(h) cancelled only: got %s / %s', v_harga, v_oto);

  -- (i) walk-in order (no pelanggan_id) -> 0
  insert into public.pesanan(kode_pesanan, pelanggan_id, nama_pelanggan, status, dibuat_oleh)
    values ('__T2_W', null, '__t2 walk-in', 'diproses', v_owner) returning id into v_w;
  set local role authenticated;
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_w, 'Kapasitor 1,5 uf ktk kbl', 1, null) returning id into v_item;
  reset role;
  select harga_satuan, harga_otomatis into v_harga, v_oto from public.item_pesanan where id = v_item;
  assert v_harga = 0 and not v_oto, format('(i) walk-in: got %s / %s', v_harga, v_oto);

  -- (j) RPC: JSON null and '' both mean "no price given"
  set local role authenticated;
  v_new := public.create_pesanan_atomic(v_c, null, null, null,
    '[{"nama_barang":"kapasitor 1,5 uf ktk kbl","qty":"1","harga_satuan":null},
      {"nama_barang":"kapasitor 1,5 uf ktk kbl","qty":"2","harga_satuan":""}]'::jsonb);
  reset role;
  select count(*) into v_count from public.item_pesanan
   where pesanan_id = v_new and harga_satuan = 3500 and harga_otomatis;
  assert v_count = 2, format('(j) RPC null/blank price: %s of 2 lines filled', v_count);

  -- (k) the pesanan being inserted into never supplies its own price
  insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh)
    values ('__T2_GN', v_g, 'diproses', v_owner) returning id into v_gn;
  set local role authenticated;
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_gn, 'Obeng', 1, 3000);
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_gn, 'obeng', 1, null) returning id into v_item;
  reset role;
  select harga_satuan, harga_otomatis into v_harga, v_oto from public.item_pesanan where id = v_item;
  assert v_harga = 0 and not v_oto, format('(k) own pesanan excluded: got %s / %s', v_harga, v_oto);

  -- (l) a helper cannot plant harga_otomatis = true when nothing was filled
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_helper, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_state := null;
  begin
    insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_otomatis)
      values (v_dn, 'Barang tanpa riwayat', 1, true) returning id into v_item;
  exception when insufficient_privilege then
    v_state := 'denied';
  end;
  reset role;
  if v_state is null then
    select harga_otomatis into v_oto from public.item_pesanan where id = v_item;
    assert not v_oto, '(l) helper-supplied harga_otomatis=true must end false';
  end if;

  -- (m) UPDATE: the flag is database-controlled, owner included
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  select id into v_item from public.item_pesanan
   where pesanan_id = v_n and nama_barang = 'KAP 1,5uf';
  set local role authenticated;
  update public.item_pesanan set qty = 5 where id = v_item;
  reset role;
  select harga_otomatis into v_oto from public.item_pesanan where id = v_item;
  assert v_oto, '(m1) editing qty must leave harga_otomatis true';
  set local role authenticated;
  update public.item_pesanan set harga_satuan = 3600 where id = v_item;
  reset role;
  select harga_otomatis into v_oto from public.item_pesanan where id = v_item;
  assert not v_oto, '(m2) owner editing the price must clear harga_otomatis';
  set local role authenticated;
  update public.item_pesanan set harga_otomatis = true where id = v_item;
  reset role;
  select harga_otomatis into v_oto from public.item_pesanan where id = v_item;
  assert not v_oto, '(m3) owner cannot set harga_otomatis to true';

  raise exception 'ROLLBACK_OK';
end
$$;
