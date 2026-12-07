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

  raise exception 'ROLLBACK_OK';
end
$$;
