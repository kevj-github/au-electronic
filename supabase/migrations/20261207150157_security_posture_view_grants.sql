-- owner_views now reports each view's grants to client roles, and detects
-- security_invoker in any spelling Postgres accepts (the dashboard writes "on").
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

    'realtime_tables', (
      select coalesce(jsonb_agg(tablename order by tablename), '[]'::jsonb)
        from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public'
    )
  );
$function$;
