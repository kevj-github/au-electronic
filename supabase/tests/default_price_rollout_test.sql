-- Run against a local migrated database with an owner fixture.
begin;

do $test$
declare
  v_owner uuid;
  v_customer uuid;
  v_previous_order uuid;
  v_order uuid;
  v_item uuid;
  v_inserted integer;
  v_price numeric;
  v_automatic boolean;
begin
  select id into v_owner from public.users where role = 'owner' limit 1;
  assert v_owner is not null, 'owner fixture is required';
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);

  alter table public.item_pesanan disable trigger item_pesanan_zz_isi_harga_default;

  insert into public.pelanggan(nama)
    values ('__price_rollout_customer') returning id into v_customer;
  insert into public.pesanan(kode_pesanan, pelanggan_id, status, dibuat_oleh, created_at)
    values ('__PRICE_ROLLOUT_OLD', v_customer, 'selesai', v_owner, now() - interval '1 day')
    returning id into v_previous_order;
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_previous_order, '__price_rollout_item', 1, 3500);

  set local role authenticated;
  v_order := public.create_pesanan_atomic(v_customer, null, null, null,
    '[{"nama_barang":"__price_rollout_item","qty":1,"harga_satuan":null}]'::jsonb);
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_order, '__price_rollout_item', 1, null);
  reset role;

  select count(*) into v_inserted from public.item_pesanan
    where pesanan_id = v_order and harga_satuan = 0 and not harga_otomatis;
  assert v_inserted = 2, 'both owner paths should accept blank prices while defaults are paused';

  alter table public.item_pesanan enable trigger item_pesanan_zz_isi_harga_default;

  set local role authenticated;
  insert into public.item_pesanan(pesanan_id, nama_barang, qty, harga_satuan)
    values (v_order, '__price_rollout_item', 1, null) returning id into v_item;
  reset role;

  select harga_satuan, harga_otomatis into v_price, v_automatic
    from public.item_pesanan where id = v_item;
  assert (v_price = 3500 and v_automatic) is true, 'normal trigger should fill the historical price';
end;
$test$;

rollback;
