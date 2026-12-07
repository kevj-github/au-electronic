-- The owner views run as their owner, so a write through an auto-updatable one
-- skips RLS on the base table. Nothing writes through them: grant SELECT only.
revoke all on public.item_pesanan_owner, public.pembayaran_owner, public.pesanan_unpaid_owner from anon, authenticated, public;
grant select on public.item_pesanan_owner, public.pembayaran_owner, public.pesanan_unpaid_owner to authenticated;
