-- Undo the dashboard's security_definer_view "fix" (2026-12-07 14:55 UTC).
-- These views must run as their owner: authenticated has no SELECT on the priced
-- columns, and each view re-checks current_user_role() = 'owner' itself.
alter view public.item_pesanan_owner set (security_invoker = off);
alter view public.pembayaran_owner set (security_invoker = off);
alter view public.pesanan_unpaid_owner set (security_invoker = off);
