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
  v_dn uuid; v_w uuid; v_gn uuid; v_jh uuid; v_new uuid; v_item uuid;
  v_harga numeric; v_oto boolean;
begin
  -- The default-price trigger is disabled on live by design; the Task 2
  -- cases need it. Rolled back by ROLLBACK_OK.
  alter table public.item_pesanan enable trigger item_pesanan_zz_isi_harga_default;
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

  -- C: a finished order at 3500, and an open order owned by the helper.
  insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh, created_at)
    values ('__T2_H1', v_c, 'selesai', v_owner, now() - interval '10 days') returning id into v_h1;
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_h1, 'Kapasitor 1,5 uf ktk kbl', 1, 3500);
  insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh)
    values ('__T2_N', v_c, 'diproses', v_helper) returning id into v_n;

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
    values ('__T2_DN', v_d, 'diproses', v_helper) returning id into v_dn;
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
  insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh, created_at)
    values ('__T2_JH', v_g, 'selesai', v_owner, now() - interval '10 days') returning id into v_jh;
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_jh, '__t2 rpc', 1, 3500);
  set local role authenticated;
  v_new := public.create_pesanan_atomic(v_g, null, null, null,
    '[{"nama_barang":"__t2 rpc","qty":"1","harga_satuan":null},
      {"nama_barang":"__t2 rpc","qty":"2","harga_satuan":""}]'::jsonb);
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

  ---------------------------------------------------------------------------
  -- Task 4: grouping RPCs. Fixtures as DB owner with owner claims; RPCs run as
  -- the authenticated owner / helper.
  ---------------------------------------------------------------------------
  declare
    p4 uuid; p4x uuid;
    u1 uuid; u2 uuid; u3 uuid; u5 uuid; u5b uuid; u6 uuid; u7 uuid; u8 uuid;
    u9 uuid; u10 uuid; u11 uuid;
    b_a uuid; b_b uuid; b_g uuid; b_x uuid;
    r record; n bigint; st text; msg text; who uuid;
    dp timestamptz;
  begin
    reset role;
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);

    insert into public.pesanan(kode_pesanan, nama_pelanggan, status, dibuat_oleh)
      values ('__T4_P', '__t4 walk-in', 'diproses', v_owner) returning id into p4;
    insert into public.pesanan(kode_pesanan, nama_pelanggan, status, dibuat_oleh)
      values ('__T4_X', '__t4 walk-in', 'dibatalkan', v_owner) returning id into p4x;
    -- a1 is typed '__T4 A1' twice and '__t4 a1' once -> standard name '__T4 A1'
    insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan) values
      (p4, '__T4 A1', 1, 0), (p4, '__T4 A1', 1, 0), (p4, '__t4 a1', 1, 0),
      (p4, '__t4 a2', 1, 0), (p4, '__t4 b1', 1, 0), (p4, '__t4 b2', 1, 0),
      (p4, '__t4 c1', 1, 0), (p4, '__t4 d1', 1, 0), (p4, '__t4 e1', 1, 0),
      (p4, '__t4 f1', 1, 0), (p4, '__t4 f1', 1, 0), (p4x, '__t4 f1', 1, 0),
      (p4, '__t4 f2', 1, 0), (p4, '__t4 g1', 1, 0), (p4, '__t4 g1', 1, 0),
      (p4, '__t4 g2', 1, 0), (p4, '__t4 h1', 1, 0),
      (p4, '__t4 i1', 1, 0), (p4, '__t4 i2', 1, 0);

    insert into public.usulan_kemiripan(kunci_a, kunci_b, status) values ('__t4 a1','__t4 a2','menunggu') returning id into u1;
    insert into public.usulan_kemiripan(kunci_a, kunci_b, status) values ('__t4 a1','__t4 c1','menunggu') returning id into u2;
    insert into public.usulan_kemiripan(kunci_a, kunci_b, status) values ('__t4 b1','__t4 b2','menunggu') returning id into u3;
    insert into public.usulan_kemiripan(kunci_a, kunci_b, status) values ('__t4 b1','__t4 d1','menunggu') returning id into u5;
    insert into public.usulan_kemiripan(kunci_a, kunci_b, status) values ('__t4 b2','__t4 e1','menunggu') returning id into u5b;
    insert into public.usulan_kemiripan(kunci_a, kunci_b, status) values ('__t4 a2','__t4 b2','menunggu') returning id into u6;
    insert into public.usulan_kemiripan(kunci_a, kunci_b, status) values ('__t4 a1','__t4 b1','menunggu') returning id into u7;
    insert into public.usulan_kemiripan(kunci_a, kunci_b, status, prioritas) values ('__t4 f1','__t4 f2','menunggu', 2000000) returning id into u8;
    insert into public.usulan_kemiripan(kunci_a, kunci_b, status, prioritas) values ('__t4 g1','__t4 h1','menunggu', 1900000) returning id into u9;
    insert into public.usulan_kemiripan(kunci_a, kunci_b, status) values ('__t4 g1','__t4 g2','menunggu') returning id into u10;
    insert into public.usulan_kemiripan(kunci_a, kunci_b, status) values ('__t4 i1','__t4 i2','menunggu') returning id into u11;

    -- helpers are refused by all four RPCs
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_helper, 'role', 'authenticated')::text, true);
    set local role authenticated;
    msg := null;
    begin perform public.jawab_usulan(u1, 'ya'); exception when others then msg := sqlerrm; end;
    assert msg = 'Hanya pemilik.', format('helper jawab_usulan: %s', msg);
    msg := null;
    begin perform public.keluarkan_ejaan('__t4 a1'); exception when others then msg := sqlerrm; end;
    assert msg = 'Hanya pemilik.', format('helper keluarkan_ejaan: %s', msg);
    msg := null;
    begin perform public.ubah_nama_barang(gen_random_uuid(), 'x'); exception when others then msg := sqlerrm; end;
    assert msg = 'Hanya pemilik.', format('helper ubah_nama_barang: %s', msg);
    msg := null;
    begin perform * from public.daftar_usulan(5); exception when others then msg := sqlerrm; end;
    assert msg = 'Hanya pemilik.', format('helper daftar_usulan: %s', msg);

    reset role;
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
    set local role authenticated;

    -- daftar_usulan: ungrouped sides, cancelled lines excluded, ordered by prioritas
    select * into r from public.daftar_usulan(5) limit 1;
    assert r.id = u8, 'daftar_usulan: highest prioritas first';
    assert r.kunci_a = '__t4 f1' and r.kunci_b = '__t4 f2', 'daftar_usulan keys';
    assert r.ejaan_a = 1 and r.ejaan_b = 1, 'daftar_usulan: ungrouped ejaan = 1';
    assert r.terjual_a = 2 and r.terjual_b = 1, format('daftar_usulan terjual (cancelled excluded): %s/%s', r.terjual_a, r.terjual_b);
    assert r.nama_a = '__t4 f1', 'daftar_usulan: ungrouped name is the spelling';
    select count(*) into n from public.usulan_kemiripan where status = 'menunggu';
    assert r.total_menunggu = n, 'daftar_usulan total_menunggu';
    assert (select count(*) from public.daftar_usulan(2)) = 2, 'daftar_usulan honours limit';

    -- ya, neither grouped
    perform public.jawab_usulan(u1, 'ya');
    select barang_id into b_a from public.alias_barang where kunci = '__t4 a1';
    assert b_a is not null, 'ya: a1 grouped';
    assert (select barang_id from public.alias_barang where kunci = '__t4 a2') = b_a, 'ya: a2 in same group';
    assert (select nama from public.barang where id = b_a) = '__T4 A1', 'ya: name = most frequent spelling';
    select status, dijawab_oleh into st, who from public.usulan_kemiripan where id = u1;
    assert st = 'ya' and who = v_owner, 'ya: status and dijawab_oleh';
    assert (select dijawab_pada from public.usulan_kemiripan where id = u1) is not null, 'ya: dijawab_pada';

    -- second call is a no-op
    perform public.jawab_usulan(u1, 'tidak');
    assert (select status from public.usulan_kemiripan where id = u1) = 'ya', 'double answer must not change status';
    perform public.jawab_usulan(u1, 'ya');
    assert (select count(*) from public.barang where id = b_a) = 1
       and (select count(*) from public.alias_barang where barang_id = b_a) = 2, 'double ya changes nothing';

    -- ya, one side grouped
    perform public.jawab_usulan(u2, 'ya');
    assert (select barang_id from public.alias_barang where kunci = '__t4 c1') = b_a, 'ya one side grouped: c1 joins group A';
    assert (select nama from public.barang where id = b_a) = '__T4 A1', 'ya one side grouped: name kept';

    -- build group B with 4 keys
    perform public.jawab_usulan(u3, 'ya');
    perform public.jawab_usulan(u5, 'ya');
    perform public.jawab_usulan(u5b, 'ya');
    select barang_id into b_b from public.alias_barang where kunci = '__t4 b1';
    assert b_b <> b_a and (select count(*) from public.alias_barang where barang_id = b_b) = 4, 'group B has 4 keys';
    assert (select status from public.usulan_kemiripan where id = u7) = 'menunggu', 'u7 still pending across groups';

    -- ya across groups: A (3 keys) merges into B (4 keys)
    perform public.jawab_usulan(u6, 'ya');
    assert (select count(*) from public.barang where id = b_a) = 0, 'merge: smaller barang deleted';
    assert (select count(*) from public.alias_barang where barang_id = b_b) = 7, 'merge: all 7 keys in larger group';
    select status, dijawab_oleh, dijawab_pada into st, who, dp from public.usulan_kemiripan where id = u7;
    assert st = 'otomatis_sudah_sama' and who is null and dp is not null,
      format('merge: pending row now in one group auto-closed (%s)', st);

    -- ubah_nama_barang
    perform public.ubah_nama_barang(b_b, '  Nama Baru  ');
    assert (select nama from public.barang where id = b_b) = 'Nama Baru', 'rename trims';
    msg := null;
    begin perform public.ubah_nama_barang(b_b, '   '); exception when others then msg := sqlerrm; end;
    assert msg = 'Nama tidak boleh kosong.', format('blank rename: %s', msg);
    assert (select nama from public.barang where id = b_b) = 'Nama Baru', 'blank rename leaves name';

    -- keluarkan_ejaan: b1 leaves; its ya/otomatis rows with group members -> tidak
    perform public.keluarkan_ejaan('__t4 b1');
    assert not exists (select 1 from public.alias_barang where kunci = '__t4 b1'), 'keluarkan: alias deleted';
    assert (select status from public.usulan_kemiripan where id = u3) = 'tidak', 'keluarkan: u3 -> tidak';
    assert (select status from public.usulan_kemiripan where id = u5) = 'tidak', 'keluarkan: u5 -> tidak';
    assert (select status from public.usulan_kemiripan where id = u7) = 'tidak', 'keluarkan: u7 (otomatis_sudah_sama) -> tidak';
    assert (select status from public.usulan_kemiripan where id = u6) = 'ya', 'keluarkan: unrelated row untouched';
    assert (select count(*) from public.alias_barang where barang_id = b_b) = 6, 'keluarkan: group keeps others';
    -- not grouped: no-op
    perform public.keluarkan_ejaan('__t4 nope');

    -- dissolve a 2-key group
    perform public.jawab_usulan(u10, 'ya');
    select barang_id into b_g from public.alias_barang where kunci = '__t4 g1';
    -- daftar_usulan on a grouped side: u9 (g1 grouped, h1 not)
    select * into r from public.daftar_usulan(5) where id = u9;
    assert r.ejaan_a = 2 and r.ejaan_b = 1, format('daftar grouped ejaan: %s/%s', r.ejaan_a, r.ejaan_b);
    assert r.terjual_a = 3 and r.terjual_b = 1, format('daftar grouped terjual: %s/%s', r.terjual_a, r.terjual_b);
    assert r.nama_a = '__t4 g1', 'daftar grouped name = barang.nama';
    perform public.keluarkan_ejaan('__t4 g1');
    assert (select count(*) from public.barang where id = b_g) = 0, 'dissolve: barang deleted';
    assert not exists (select 1 from public.alias_barang where kunci in ('__t4 g1','__t4 g2')), 'dissolve: both aliases gone';
    assert (select status from public.usulan_kemiripan where id = u10) = 'tidak', 'dissolve: u10 -> tidak';

    -- tidak
    perform public.jawab_usulan(u11, 'tidak');
    select status, dijawab_oleh into st, who from public.usulan_kemiripan where id = u11;
    assert st = 'tidak' and who = v_owner and (select dijawab_pada from public.usulan_kemiripan where id = u11) is not null,
      'tidak: status, dijawab_oleh, dijawab_pada';
    assert not exists (select 1 from public.alias_barang where kunci in ('__t4 i1','__t4 i2')), 'tidak creates no group';
    perform public.jawab_usulan(u11, 'ya');
    assert (select status from public.usulan_kemiripan where id = u11) = 'tidak'
       and not exists (select 1 from public.alias_barang where kunci = '__t4 i1'), 'answered row cannot be re-answered';

    reset role;
  end;


  ---------------------------------------------------------------------------
  -- Task 8: penjualan_barang
  ---------------------------------------------------------------------------
  declare
    t8_x uuid; t8_y uuid; t8_o1 uuid; t8_o2 uuid; t8_o3 uuid; t8_o4 uuid; t8_o5 uuid;
    t8_b uuid; r record; n bigint; tb bigint;
  begin
    reset role;
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
    insert into public.pelanggan(nama) values ('__t8_X') returning id into t8_x;
    insert into public.pelanggan(nama) values ('__t8_Y') returning id into t8_y;

    -- current period 2020-01-01..2020-01-31; previous 2019-12-01..2019-12-31
    insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh, created_at)
      values ('__T8_1', t8_x, 'selesai', v_owner, '2020-01-10') returning id into t8_o1;
    insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh, created_at)
      values ('__T8_2', t8_y, 'selesai', v_owner, '2020-01-12') returning id into t8_o2;
    insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh, created_at)
      values ('__T8_3', t8_x, 'dibatalkan', v_owner, '2020-01-14') returning id into t8_o3;
    insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh, created_at)
      values ('__T8_4', t8_x, 'selesai', v_owner, '2019-12-15') returning id into t8_o4;
    insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh, created_at)
      values ('__T8_5', t8_y, 'selesai', v_owner, '2020-01-20') returning id into t8_o5;

    insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan) values
      (t8_o1, '__t8 kabel a', 2, 0),
      (t8_o2, '__T8  Kabel B', 3, 0),
      (t8_o3, '__t8 kabel a', 100, 0),   -- cancelled: must not count
      (t8_o4, '__t8 kabel a', 1, 0),     -- previous period
      (t8_o5, '__t8 resistor 50% abc', 1, 0),
      (t8_o5, '__t8 resistor 500 abc', 1, 0),
      (t8_o5, '__t8 solo', 4, 0),
      (t8_o4, 'zz8 dropped', 6, 0);      -- sold only in the previous period

    with batas_pesanan as (
      insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh, created_at)
        values
          ('__T8_B1', t8_x, 'selesai', v_owner, '2020-01-01 23:59:59.999999+07'),
          ('__T8_B2', t8_x, 'selesai', v_owner, '2020-01-02 00:00:00+07'),
          ('__T8_B3', t8_y, 'selesai', v_owner, '2020-01-02 23:59:59.999999+07'),
          ('__T8_B4', t8_y, 'selesai', v_owner, '2020-01-03 00:00:00+07'),
          ('__T8_B5', t8_y, 'selesai', v_owner, '2020-01-03 23:59:59.999999+07'),
          ('__T8_B6', t8_y, 'selesai', v_owner, '2020-01-04 00:00:00+07')
      returning id
    )
    insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
      select id, 'zz8 batas', 1, 0 from batas_pesanan;

    insert into public.barang(nama) values ('__t8 Kabel') returning id into t8_b;
    insert into public.alias_barang(kunci, barang_id, dibuat_oleh) values
      ('__t8 kabel a', t8_b, v_owner), ('__t8 kabel b', t8_b, v_owner);

    set local role authenticated;
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);

    -- grouped keys are summed into one row; cancelled excluded; previous period
    select * into r from public.penjualan_barang('2020-01-01', '2020-01-31', '__t8 kabel') ;
    assert r.barang_id = t8_b and r.kunci is null and r.nama = '__t8 Kabel', 'penjualan: grouped row identity';
    assert r.qty = 5, format('penjualan: grouped qty %s (want 2+3, cancelled excluded)', r.qty);
    assert r.qty_sebelumnya = 1, format('penjualan: previous qty %s', r.qty_sebelumnya);
    assert r.jumlah_pesanan = 2 and r.jumlah_pelanggan = 2,
      format('penjualan: orders/customers %s/%s', r.jumlah_pesanan, r.jumlah_pelanggan);
    select count(*) into n from public.penjualan_barang('2020-01-01', '2020-01-31', '__t8 kabel');
    assert n = 1, 'penjualan: one row per group';

    -- search matches any key in the group, not only the display name
    select count(*) into n from public.penjualan_barang('2020-01-01', '2020-01-31', 'kabel b');
    assert n = 1, 'penjualan: search matches a non-display key of the group';

    -- ungrouped key row
    select * into r from public.penjualan_barang('2020-01-01', '2020-01-31', '__t8 solo');
    assert r.barang_id is null and r.kunci = '__t8 solo' and r.qty = 4, 'penjualan: ungrouped row';

    -- sold only in the previous period: listed with qty 0 (restocking)
    select * into r from public.penjualan_barang('2020-01-01', '2020-01-31', 'zz8 dropped');
    assert r.kunci = 'zz8 dropped' and r.qty = 0 and r.qty_sebelumnya = 6
       and r.jumlah_pesanan = 0, 'penjualan: previous-only item appears with qty 0';

    select * into r from public.penjualan_barang(
      '2020-01-03 00:00:00+07', '2020-01-03 23:59:59.999999+07', 'zz8 batas'
    );
    assert r.qty = 2 and r.qty_sebelumnya = 2,
      format('penjualan: Jakarta whole-day boundaries, got %s/%s', r.qty, r.qty_sebelumnya);

    select * into r from public.penjualan_barang(
      '0001-01-01 00:00:00+07', '9999-12-31 23:59:59.999999+07', 'zz8 batas'
    );
    assert r.qty > 0 and r.qty_sebelumnya = 0, 'penjualan: full four-digit date range';

    -- literal % in the search
    select count(*), max(total_baris) into n, tb
      from public.penjualan_barang('2020-01-01', '2020-01-31', '50%');
    assert n = 1 and tb = 1, format('penjualan: 50%% matched %s rows', n);
    assert (select nama from public.penjualan_barang('2020-01-01', '2020-01-31', '50%')) like '%50% abc',
      'penjualan: 50% matches only the literal';
    -- literal _ is not a wildcard
    select count(*) into n from public.penjualan_barang('2020-01-01', '2020-01-31', '__t8_kabel');
    assert n = 0, 'penjualan: underscore must be literal';

    -- pagination
    select count(*), max(total_baris) into n, tb
      from public.penjualan_barang('2020-01-01', '2020-01-31', '__t8', 2, 0);
    assert n = 2 and tb = 4, format('penjualan: page size %s total %s', n, tb);

    -- helper is refused
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_helper, 'role', 'authenticated')::text, true);
    begin
      perform * from public.penjualan_barang('2020-01-01', '2020-01-31', null);
      assert false, 'penjualan: helper call must raise';
    exception when raise_exception then
      assert sqlerrm = 'Hanya pemilik.', format('penjualan: helper error was %s', sqlerrm);
    end;

    reset role;
  end;

  ---------------------------------------------------------------------------
  -- Task 9: detail_barang
  ---------------------------------------------------------------------------
  declare
    t9_barang uuid;
    t9_low uuid; t9_high uuid; t9_cancelled uuid;
    t9_detail jsonb;
  begin
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
    insert into public.barang(nama) values ('__t9 Barang') returning id into t9_barang;
    insert into public.alias_barang(kunci, barang_id, dibuat_oleh) values
      ('__t9 a', t9_barang, v_owner), ('__t9 b', t9_barang, v_owner),
      ('__t9 tanpa penjualan', t9_barang, v_owner);

    -- Sunday UTC falls on the following Monday in Jakarta.
    insert into public.pesanan(kode_pesanan, nama_pelanggan, status, dibuat_oleh, created_at)
      values ('__T9_L', '__t9 A', 'selesai', v_owner, '2020-01-05 19:00+00') returning id into t9_low;
    insert into public.pesanan(kode_pesanan, nama_pelanggan, status, dibuat_oleh, created_at)
      values ('__T9_H', '__t9 Z', 'selesai', v_owner, '2020-01-20 04:00+00') returning id into t9_high;
    insert into public.pesanan(kode_pesanan, nama_pelanggan, status, dibuat_oleh, created_at)
      values ('__T9_C', '__t9 B', 'dibatalkan', v_owner, '2020-01-13 04:00+00') returning id into t9_cancelled;

    insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan) values
      (t9_low, '__T9 A', 2, 0),
      (t9_high, '__T9 A', 3, 0),
      (t9_high, '__T9 B', 4, 0),
      (t9_high, '__T9 Solo', 6, 0),
      (t9_cancelled, '__T9 A', 100, 0);

    set local role authenticated;
    t9_detail := public.detail_barang(t9_barang, null);
    assert t9_detail->>'nama' = '__t9 Barang', 'detail: canonical group name';
    assert t9_detail->'mingguan' = '[
      {"minggu":"2020-01-06","qty":2},
      {"minggu":"2020-01-13","qty":0},
      {"minggu":"2020-01-20","qty":7}
    ]'::jsonb, 'detail: Monday weeks in Jakarta, zero-filled and cancelled orders excluded';
    assert t9_detail->'pelanggan_teratas' = '[
      {"nama":"__t9 Z","qty":7}, {"nama":"__t9 A","qty":2}
    ]'::jsonb, 'detail: customers ordered by quantity';
    assert t9_detail->'ejaan' = '[
      {"kunci":"__t9 a","contoh_nama":"__T9 A","terjual":5},
      {"kunci":"__t9 b","contoh_nama":"__T9 B","terjual":4},
      {"kunci":"__t9 tanpa penjualan","contoh_nama":"__t9 tanpa penjualan","terjual":0}
    ]'::jsonb, 'detail: quantities per spelling, including aliases with no sales';

    t9_detail := public.detail_barang(null, '__t9 solo');
    assert t9_detail->>'nama' = '__T9 Solo' and jsonb_array_length(t9_detail->'ejaan') = 1,
      'detail: ungrouped key';
    assert public.detail_barang(null, '__t9 tidak ada') is null, 'detail: unknown key';
    assert public.detail_barang(gen_random_uuid(), null) is null, 'detail: unknown group';

    begin
      perform public.detail_barang(null, null);
      assert false, 'detail: two null arguments must raise';
    exception when raise_exception then
      assert sqlerrm = 'Pilih salah satu barang atau kunci.', format('detail: invalid argument error was %s', sqlerrm);
    end;
    begin
      perform public.detail_barang(t9_barang, '__t9 solo');
      assert false, 'detail: two non-null arguments must raise';
    exception when raise_exception then
      assert sqlerrm = 'Pilih salah satu barang atau kunci.', format('detail: invalid argument error was %s', sqlerrm);
    end;

    perform set_config('request.jwt.claims',
      json_build_object('sub', v_helper, 'role', 'authenticated')::text, true);
    begin
      perform public.detail_barang(t9_barang, null);
      assert false, 'detail: helper call must raise';
    exception when raise_exception then
      assert sqlerrm = 'Hanya pemilik.', format('detail: helper error was %s', sqlerrm);
    end;

    reset role;
  end;

  raise exception 'ROLLBACK_OK';
end
$$;
