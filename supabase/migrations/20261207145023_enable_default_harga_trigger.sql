-- The order page with the "otomatis" badge is live (PR #10), so automatic default prices can run.
alter table public.item_pesanan enable trigger item_pesanan_zz_isi_harga_default;
