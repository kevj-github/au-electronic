-- daftar_usulan hit the 8s statement timeout for the owner. As invoker, RLS on
-- item_pesanan stops Postgres using the kunci_barang(nama_barang) indexes
-- (kunci_barang is not leakproof), so every lookup scanned the whole table.
-- Running as definer took it from 6.2s to 12ms with identical output. The
-- function already rejects non-owners, which is now its only access check, so
-- security_posture() reports it and test:db asserts it.
alter function public.daftar_usulan(int) security definer;
alter function public.daftar_usulan(int) set search_path = public, pg_temp;

create or replace function public.security_posture()
returns jsonb
language sql
stable security definer
set search_path to 'public', 'pg_catalog'
as $function$
  select jsonb_build_object(

    'priced_column_grants', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'table', c.relname, 'column', att.attname,
               'grantee', a.grantee::regrole::text)
             order by c.relname, att.attname, a.grantee::regrole::text), '[]'::jsonb)
        from pg_class c
        join pg_namespace n   on n.oid = c.relnamespace
        join pg_attribute att on att.attrelid = c.oid
        cross join lateral aclexplode(att.attacl) a
       where n.nspname = 'public'
         and ((c.relname = 'item_pesanan' and att.attname in ('harga_satuan','subtotal','harga_otomatis'))
           or (c.relname = 'pembayaran'   and att.attname = 'jumlah'))
         and a.privilege_type = 'SELECT'
         and a.grantee::regrole::text in ('anon','authenticated')
    ),

    'table_select_grants', (
      select coalesce(jsonb_agg(distinct jsonb_build_object(
               'table', c.relname, 'grantee', a.grantee::regrole::text)), '[]'::jsonb)
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        cross join lateral aclexplode(c.relacl) a
       where n.nspname = 'public'
         and c.relname in ('item_pesanan','pembayaran')
         and a.privilege_type = 'SELECT'
         and a.grantee::regrole::text in ('anon','authenticated')
    ),

    'owner_views', (
      select coalesce(jsonb_object_agg(c.relname, jsonb_build_object(
               'rechecks_owner',
                 pg_get_viewdef(c.oid, true) like '%current_user_role() = ''owner''%',
               'security_invoker',
                 exists (
                   select 1 from pg_options_to_table(c.reloptions) o
                    where o.option_name = 'security_invoker'
                      and lower(o.option_value) in ('true','on','yes','1','t','y')
                 ),
               'client_grants', (
                 select coalesce(jsonb_agg(
                          case when a.grantee = 0 then 'public' else a.grantee::regrole::text end
                          || ':' || a.privilege_type
                          order by 1), '[]'::jsonb)
                   from aclexplode(c.relacl) a
                  where a.grantee = 0
                     or a.grantee::regrole::text in ('anon','authenticated')
               )
             )), '{}'::jsonb)
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public'
         and c.relname in ('item_pesanan_owner','pembayaran_owner','pesanan_unpaid_owner')
    ),

    'definer_functions', (
      select coalesce(jsonb_object_agg(p.proname, jsonb_build_object(
               'security_definer', p.prosecdef,
               'rechecks_owner',
                 p.prosrc like '%current_user_role() is distinct from ''owner''%',
               'client_grants', (
                 select coalesce(jsonb_agg(
                          case when a.grantee = 0 then 'public' else a.grantee::regrole::text end
                          || ':' || a.privilege_type
                          order by 1), '[]'::jsonb)
                   from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                  where a.grantee = 0
                     or a.grantee::regrole::text in ('anon','authenticated')
               )
             )), '{}'::jsonb)
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'
         and p.proname = 'daftar_usulan'
    ),

    'realtime_tables', (
      select coalesce(jsonb_agg(tablename order by tablename), '[]'::jsonb)
        from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public'
    )
  );
$function$;
