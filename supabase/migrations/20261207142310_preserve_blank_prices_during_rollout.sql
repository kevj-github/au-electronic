-- Blank owner prices must remain writable while automatic pricing is paused.
-- PostgreSQL runs BEFORE INSERT triggers in name order, so this fallback
-- runs after item_pesanan_zz_isi_harga_default and only handles remaining NULLs.
create function public.preserve_blank_item_price()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  new.harga_satuan := 0;
  new.harga_otomatis := false;
  return new;
end;
$function$;

revoke execute on function public.preserve_blank_item_price() from public, anon, authenticated;

create trigger item_pesanan_zzz_preserve_blank_price
  before insert on public.item_pesanan
  for each row when (new.harga_satuan is null)
  execute function public.preserve_blank_item_price();
