# Detail Penjualan Barang opened on the error page (statement timeout)

- **Date found:** 2026-12-21
- **Status:** Fixed. Migration `20261221021827_barang_insights_security_definer` is applied to production.
- **Affected:** `/dashboard/barang/detail` (owner only). The `/dashboard/barang` list had the same weakness but was not failing yet.

## Symptom

On **Penjualan Barang**, clicking some items opened "Terjadi kesalahan — Data gagal dimuat" with a digest code instead of the detail page. Items with little sales history opened fine; busy items failed every time.

The browser showed the page request as `200`, which was misleading. That is the RSC response, which carries the error. The failure was one layer down: Supabase's edge logs showed `POST /rest/v1/rpc/detail_barang` returning **500**, and the Postgres logs showed `canceling statement due to statement timeout` at the same moments. The page throws on an RPC error (`detail_barang: …`), so the `(app)/error.tsx` boundary rendered.

The data itself was fine. Running `detail_barang` for all 8,095 items and spellings returned output that matched the page's zod schema every time.

## Cause

`detail_barang` was `SECURITY INVOKER`, so it ran as the signed-in owner, with RLS on `item_pesanan` applied.

It finds an item's sales with `kunci_barang(i.nama_barang) = any(v_kunci)`. There is an expression index for exactly that (`item_pesanan_kunci_idx`), but Postgres will only use an index on a function under RLS if the function is `LEAKPROOF`. `kunci_barang` is not, so the planner fell back to scanning all of `item_pesanan`, calling `kunci_barang` and the RLS policy on every row. For busy items that went past the `authenticated` role's 8 s `statement_timeout`.

This is the same bug fixed for `daftar_usulan` on 2026-12-08 (`20261208021155`). The fix was not carried over to the other functions with the same shape.

## Fix

`SECURITY DEFINER` runs the function as its owner (`postgres`), so RLS is not applied inside it and the planner can use the index. When the same change was made to `daftar_usulan`, it went from 6.2 s to 12 ms.

| | `SECURITY INVOKER` (default) | `SECURITY DEFINER` |
|---|---|---|
| Runs as | the caller | the function's owner |
| RLS inside the function | applied | not applied |
| Access control | RLS policies | **only** the checks written in the function |

Changed functions:

| Function | Used by | Why |
|---|---|---|
| `detail_barang(uuid, text)` | `/dashboard/barang/detail` | Was timing out. |
| `penjualan_barang(timestamptz, timestamptz, text, int, int)` | `/dashboard/barang` | Same shape (invoker + `kunci_barang` lookups). Fixed before it grows into the same timeout. |

Both also got `search_path = public, pg_temp`, so a definer function cannot be pointed at a same-named object in another schema.

### Why this is still safe

Skipping RLS makes the function's own guard the only access check. Both functions start with:

```sql
if public.current_user_role() is distinct from 'owner' then
  raise exception 'Hanya pemilik.';
end if;
```

`security_posture()` now reports both functions under `definer_functions`, and `npm run test:db` asserts for each one that it:

1. runs as definer,
2. still contains that owner check,
3. is executable only by `authenticated` (not `anon` or `public`).

## Functions reviewed and left alone

| Function | Why unchanged |
|---|---|
| `nama_standar` | Invoker and uses `kunci_barang`, but has **no owner check**, so making it definer would let helpers read item names. The app never calls it directly; when called from inside a definer function it already runs with that function's privileges, so it gets the fast path anyway. |
| `keluarkan_ejaan`, `jawab_usulan` | Invoker, but they do not look items up by `kunci_barang` over `item_pesanan`. |
| `daftar_usulan`, `cari_kandidat_kemiripan`, `isi_harga_default`, `dashboard_summary` | Already definer. |

## Rule for next time

An owner-only RPC that filters `item_pesanan` by `kunci_barang(...)` must be `SECURITY DEFINER`, must keep its `current_user_role() is distinct from 'owner'` guard, and must be added to `security_posture()`'s `definer_functions` list and `DEFINER_FUNCTIONS` in `scripts/db-security.test.ts`. If it is left as invoker, it works in testing and only times out once the table is big.

**Don't** mark `kunci_barang` as `LEAKPROOF` to get the index under RLS instead. Only superusers can set that flag, and it is a promise the function can never leak information through errors. A text-normalising function can't make that promise.
