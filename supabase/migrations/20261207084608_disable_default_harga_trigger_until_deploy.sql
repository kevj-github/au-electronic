-- Paused until the app release that shows the "otomatis" badge is deployed.
-- Re-enable with: alter table public.item_pesanan enable trigger item_pesanan_zz_isi_harga_default;
alter table public.item_pesanan disable trigger item_pesanan_zz_isi_harga_default;
