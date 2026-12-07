# Item Grouping, Default Prices & Item Sales Insights — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Owner-confirmed item groups that power three things: a default price on new item lines, a Yes/No queue of suggested "same item" pairs that Claude refines nightly, and an owner page showing quantities sold per item with trends.

**Architecture:**
- All price logic lives in Postgres. A `SECURITY DEFINER` BEFORE INSERT trigger on `item_pesanan` fills the price after the existing guard has run.
- Groups (`barang`, `alias_barang`) and the queue (`usulan_kemiripan`) are owner-only tables, changed only through owner-checked RPCs.
- A private Vercel Schedule function runs a TS job each night: pg_trgm finds candidate pairs, Claude Sonnet 5.5 judges them, and the results are written to the queue.
- Analytics are SQL functions read by Server Components.

**Tech Stack:** Next.js 16.2 App Router · Supabase Postgres (remote-only, migrations via MCP `apply_migration`) · `@anthropic-ai/sdk` · `@vercel/schedules` · shadcn `chart` (Recharts, Base UI flavour) · Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-07-item-grouping-sales-insights-design.md`. Read it first. Section numbers (§) below refer to it.

## Global Constraints

- Project ref `pjkddahrjjqblexxhaef`. Every schema change is applied with MCP `apply_migration` **and** saved as `supabase/migrations/<timestamp>_<name>.sql` with identical SQL. After each migration, regenerate `src/lib/database.types.ts` with MCP `generate_typescript_types`.
- Every export in a `'use server'` file is `async`. Owner-gated actions use `requireOwner(supabase)`. Actions return `{ error?: string }`.
- Price columns `harga_satuan`, `subtotal` and the new `harga_otomatis` must never be SELECT-able by `anon` or `authenticated`. Owners read them only via `item_pesanan_owner`.
- `item_pesanan`, `pembayaran` and the new tables must **not** be added to the Realtime publication.
- Name key: `kunci_barang(t) = lower(btrim(regexp_replace(t, '[[:space:] ]+', ' ', 'g')))`. No other normalisation.
- Model `claude-sonnet-5-5`, `output_config: { effort: 'low' }`, beta `server-side-fallback-2026-07-01` with `fallbacks: 'default'`. Only item names are sent: no prices, customers or quantities.
- Candidate threshold `similarity >= 0.45`. Nightly cap `USULAN_PAIRS_PER_RUN` defaults to 300. Chunk size 50 pairs per request.
- Schedule name `usulan-kemiripan`, cron `0 2 * * *`, timezone `Asia/Jakarta`, private `function` target. **Never rename it** (renaming resets its history).
- UI copy is Indonesian, as given in the tasks. Every UI has a mobile layout (`sm:hidden` cards plus a `hidden sm:block` table) and is checked at mobile width.
- Done means `npm run build`, `npm run lint`, `npm run test:run` and `npm run test:db` all pass.

## Review Focus

1. **Names typed on phones contain non-breaking spaces or double spaces** (`"timer  3 kabel"`). They must produce the same key as `"Timer 3 kabel"`. Test in Task 1.
2. **Double-tapping "Ya"/"Tidak", or answering on two devices.** The second answer must be a no-op, not an error and not a second merge. Test in Task 4.
3. **Claude's reply omits pairs, invents `pair_id`s, or the request is refused or errors.** Unknown ids are ignored, missing pairs stay unrecorded (retried the next night), and the run still finishes. Test in Task 6.
4. **Owner deliberately types Rp 0 for a bonus item.** It stays 0, the badge does not appear, and a later order still defaults to the last *paid* price. Test in Task 2.
5. **Search text containing `%` or `_`** on the items page is matched literally, not as a wildcard. Test in Task 8.

---

### Task 1: DB foundation — key function, group/queue tables, `harga_otomatis` column

**Files:**
- Create: `supabase/migrations/<ts>_item_grouping_foundation.sql`
- Create: `supabase/tests/item_grouping_test.sql` (SQL assertion script; later tasks append to it)
- Modify: `scripts/db-security.test.ts`, `src/lib/database.types.ts` (regenerated)

**Interfaces:**
- Produces:
  - `public.kunci_barang(text) returns text`: immutable, parallel safe.
  - Tables `barang(id uuid pk default gen_random_uuid(), nama text not null, created_at timestamptz default now())`.
  - `alias_barang(kunci text pk, barang_id uuid not null references barang on delete cascade, dibuat_oleh uuid references users, created_at)`.
  - `usulan_kemiripan`: columns exactly as spec §2, plus `check (kunci_a < kunci_b)`.
  - Column `item_pesanan.harga_otomatis boolean not null default false`.
  - `item_pesanan_owner` view gains `harga_otomatis`.
  - Indexes:
    - `item_pesanan_kunci_idx` on `(kunci_barang(nama_barang))`,
    - a GIN `gin_trgm_ops` index on that same expression,
    - `alias_barang(barang_id)`,
    - `usulan_kemiripan(status, prioritas desc)`.

**SQL test convention:** `supabase/tests/item_grouping_test.sql` is one `do $$ … $$` block.
- It runs as the owner or a helper by doing `set local role authenticated` and `perform set_config('request.jwt.claims', json_build_object('sub', <user id>, 'role','authenticated')::text, true)`.
- The user ids come from `select id from users where role = 'owner'/'helper' limit 1`.
- It checks results with `assert <cond>, '<message>'`.
- It ends with `raise exception 'ROLLBACK_OK';` so nothing persists.
- Run it with MCP `execute_sql`. **Pass** = the error text is exactly `ROLLBACK_OK`. Any other error message is a failure.

- [ ] **Step 1: Write failing assertions** in `item_grouping_test.sql`:
  - `kunci_barang('  Timer  3' || chr(160) || 'Kabel ') = 'timer 3 kabel'`.
  - As a helper, `select count(*) from barang` raises `42501` or returns 0 rows (RLS); same for `alias_barang` and `usulan_kemiripan`.
  - As an owner, `insert into barang(nama) values ('x')` succeeds.
  - A helper reading `harga_otomatis` from `item_pesanan` raises `42501`.
- [ ] **Step 2: Run the script, expect failure** (the function doesn't exist yet).
- [ ] **Step 3: Write and apply the migration.**
  - `create extension if not exists pg_trgm with schema extensions`. Reference it as `extensions.similarity` / `extensions.gin_trgm_ops`.
  - Create the function, tables and indexes.
  - RLS on all three new tables: one policy each for select, insert, update and delete, `using/with check (current_user_role() = 'owner')`.
  - Add the column.
  - `create or replace view item_pesanan_owner` with `harga_otomatis` appended as the last column, so the owner-check predicate is unchanged.
  - Extend `guard_item_pesanan_write`'s helper UPDATE branch with `new.harga_otomatis := old.harga_otomatis;`.
  - Extend `security_posture()`'s `priced_column_grants` filter to `att.attname in ('harga_satuan','subtotal','harga_otomatis')`.
  - Verify with `select attacl from pg_attribute where attrelid='item_pesanan'::regclass and attname='harga_otomatis'` that neither `anon` nor `authenticated` holds SELECT. Column grants are not inherited, but confirm it anyway.
- [ ] **Step 4: Run the script.** Expected: `ROLLBACK_OK`.
- [ ] **Step 5: Extend `scripts/db-security.test.ts`.**
  - Add an anon REST probe of `/rest/v1/item_pesanan?select=harga_otomatis` that expects `42501`.
  - Add `it('keeps the item-grouping tables out of realtime')`: `realtime_tables` contains none of `barang`, `alias_barang`, `usulan_kemiripan`.
  - Run `npm run test:db`. Expected: all pass.
- [ ] **Step 6:** Regenerate the types and run `npm run typecheck`.
- [ ] **Step 7: Commit** with `feat(db): item grouping foundation and harga_otomatis column`.

### Task 2: Default-price trigger + "no price given" in `create_pesanan_atomic`

**Files:**
- Create: `supabase/migrations/<ts>_default_harga_trigger.sql`
- Modify: `supabase/tests/item_grouping_test.sql`

**Interfaces:**
- Consumes: `kunci_barang`, `alias_barang` (Task 1).
- Produces:
  - Trigger `item_pesanan_zz_isi_harga_default`, `BEFORE INSERT … FOR EACH ROW EXECUTE FUNCTION isi_harga_default()`. The `zz` prefix makes it sort after `item_pesanan_write_guard`; put that reason in a comment.
  - `create_pesanan_atomic` now passes `harga_satuan` through as NULL when the JSON value is null or `''`.

- [ ] **Step 1: Append failing assertions.** Each case builds its own pelanggan and pesanan rows inside the block.
  - (a) **Owner, blank price.** A previous `selesai` order for customer C has line `"Kapasitor 1,5 uf ktk kbl"` at 3500. The owner inserts `"kapasitor  1,5 uf ktk kbl"` with `harga_satuan` null. Expect 3500 and `harga_otomatis = true`.
  - (b) **Helper insert.** Same setup, inserted as a helper. Expect 3500 and `true`.
  - (c) **Owner types 4000.** Expect 4000 and `false`.
  - (d) **Owner types 0.** Expect 0 and `false`.
  - (e) **Paid price behind a later free one.** History is 3500, then a later order at 0. A new blank line gets 3500.
  - (f) **Different customer D** with no history: expect 0 and `false`.
  - (g) **Confirmed group.** With `alias_barang` grouping `kap 1,5uf` and `kapasitor 1,5 uf ktk kbl`, inserting `"KAP 1,5uf"` for C gets 3500.
  - (h) **Cancelled orders.** Only a `dibatalkan` order has a price: expect 0.
  - (i) **Walk-in.** An order with `pelanggan_id` null: expect 0.
  - (j) **RPC null price.** `create_pesanan_atomic` as the owner with `p_items = '[{"nama_barang":"kapasitor 1,5 uf ktk kbl","qty":"1","harga_satuan":null}]'` and C gets 3500.
- [ ] **Step 2: Run, expect failure.**
- [ ] **Step 3: Write and apply the migration.**
  - `isi_harga_default()`: `SECURITY DEFINER`, `set search_path = public`, implementing spec §6.
    - Eligible when `new.harga_satuan is null or current_user_role() is distinct from 'owner'`.
    - The lookup orders by `p.created_at desc, i.id desc`, filters `i.harga_satuan > 0 and p.status <> 'dibatalkan' and p.pelanggan_id = v_pelanggan`, and excludes `new.pesanan_id`'s own lines.
    - Set `new.harga_otomatis := found`. Coalesce the price to 0 when nothing is found.
  - `create_pesanan_atomic`: replace `coalesce(nullif(it->>'harga_satuan', '')::numeric, 0)` with `nullif(it->>'harga_satuan', '')::numeric`. Keep everything else byte-identical.
- [ ] **Step 4: Run.** Expected: `ROLLBACK_OK`.
- [ ] **Step 5: Commit** with `feat(db): default harga from customer's last paid price`.

### Task 3: App wiring — send "no price", show the "otomatis" badge

**Files:**
- Modify:
  - `src/app/(app)/pesanan/actions.ts` (`CreatePesananInput`, `addItemToPesanan`, `updateItemHarga`)
  - `src/components/pesanan/OrderForm.tsx`
  - `src/lib/types.ts`
  - `src/lib/pesanan-select.ts` (`PRICED_COLUMNS`, `DETAIL_ITEM_COLUMNS.owner`)
  - `src/components/pesanan/ItemRowDesktop.tsx`, `ItemRowMobile.tsx`, `ItemsSection.tsx`
- Test:
  - `src/app/(app)/pesanan/actions.test.ts`
  - `src/components/pesanan/ItemsSection.price.test.tsx`
  - `src/lib/pesanan-select.types.test.ts`
  - `src/components/pesanan/OrderForm.render.test.tsx`

**Interfaces:**
- Consumes: the Task 2 trigger behaviour. Null means fill, and the trigger sets `harga_otomatis`.
- Produces:
  - `CreatePesananInput.items[].harga_satuan: number | null`.
  - `ItemPesananOwner.harga_otomatis: boolean`.
  - `PRICED_COLUMNS = ['harga_satuan','subtotal','jumlah','harga_otomatis']`.

- [ ] **Step 1: Write the failing tests.**
  - `createPesanan` passes `harga_satuan: null` for a line whose input was `null`.
  - `addItemToPesanan` sends an insert payload whose `harga_satuan` is `null`.
  - `updateItemHarga(id, 5000)` updates only `{ harga_satuan: 5000 }`. The app never writes `harga_otomatis`; the DB trigger clears it when the price changes (Task 2).
  - `OrderForm` submits `harga_satuan: null` for an empty price field and `0` for a typed `"0"`.
  - `ItemsSection` shows a non-interactive badge with the text `otomatis` (`title="Harga diisi otomatis dari pesanan sebelumnya"`) when `harga_otomatis` is true, in both layouts. It is not a button. No badge when false.
  - Add a `@ts-expect-error` case: `itemsEmbed(false, 'id, harga_otomatis')`.
- [ ] **Step 2:** Run `npm run test:run -- actions ItemsSection OrderForm pesanan-select`. Expect the new tests to fail.
- [ ] **Step 3: Implement.**
  - OrderForm: `harga_satuan: i.harga_satuan === '' ? null : parseIntOrZero(i.harga_satuan)`.
  - `addItemToPesanan`: send `harga_satuan: null`. The column is NOT NULL with no default, so the generated Insert type requires a number. Cast as `null as unknown as number`, with a comment pointing at the trigger.
  - The badge is the existing `Badge` component (variant `secondary`), next to the price input.
- [ ] **Step 4:** Run the same tests, then `npm run typecheck`. Expected: pass.
- [ ] **Step 5: Mobile check.** Reason through or view `ItemRowMobile` at 375px: the badge must not push the price input off the card.
- [ ] **Step 6: Commit** with `feat(pesanan): no-price input and otomatis price badge`.

### Task 4: Grouping RPCs — answer, remove spelling, rename, list queue

**Files:**
- Create: `supabase/migrations/<ts>_item_grouping_rpcs.sql`
- Modify: `supabase/tests/item_grouping_test.sql`

**Interfaces:**
- Consumes: Task 1 tables.
- Produces (all `SECURITY INVOKER`, plpgsql; each raises `'Hanya pemilik.'` unless `current_user_role() = 'owner'`):
  - `jawab_usulan(p_id uuid, p_jawaban text) returns void`. `p_jawaban` is `'ya'|'tidak'`. A no-op if the row's status is not `menunggu`.
  - `keluarkan_ejaan(p_kunci text) returns void`. Spec §4 removal rules.
  - `ubah_nama_barang(p_barang_id uuid, p_nama text) returns void`. Raises `'Nama tidak boleh kosong.'` on a blank name.
  - `daftar_usulan(p_limit int default 5) returns table(id uuid, total_menunggu bigint, kunci_a text, nama_a text, ejaan_a int, terjual_a bigint, kunci_b text, nama_b text, ejaan_b int, terjual_b bigint)`.
    - `nama_*` is the group display name, or the most frequent original spelling for an ungrouped key.
    - `ejaan_*` is the number of keys in the group (1 if ungrouped).
    - `terjual_*` is the line count across the group, on non-cancelled orders.
    - Ordered by `prioritas desc, created_at`.
- Shared helper: `nama_standar(p_kuncis text[]) returns text`. It returns the most frequent original `nama_barang` among those keys, tie-broken by most recent use. It is used by `jawab_usulan` and `daftar_usulan`.

- [ ] **Step 1: Append failing assertions.**
  - "Ya" with neither key grouped creates one `barang`, whose name is the most frequent spelling, and two aliases.
  - "Ya" with one side grouped adds the other key to that group.
  - "Ya" across two groups merges the smaller group into the larger and deletes the empty `barang`.
  - After a merge, another `menunggu` row whose keys are now in one group becomes `otomatis_sudah_sama`.
  - "Tidak" sets `tidak`, `dijawab_oleh` and `dijawab_pada`.
  - Calling `jawab_usulan` twice: the second call changes nothing and doesn't raise (Review Focus 2).
  - `keluarkan_ejaan` deletes the alias and sets the affected `ya`/`otomatis_sudah_sama` rows to `tidak`. A 2-key group dissolves.
  - A helper calling any of the four gets `'Hanya pemilik.'`.
- [ ] **Step 2: Run, expect failure.**
- [ ] **Step 3: Write and apply.** Lock the usulan row with `select … for update` at the start of `jawab_usulan`.
- [ ] **Step 4: Run.** Expected: `ROLLBACK_OK`. Then regenerate the types.
- [ ] **Step 5: Commit** with `feat(db): owner RPCs to answer and edit item groups`.

### Task 5: Dashboard "Barang yang mungkin sama" section

**Files:**
- Create:
  - `src/app/(app)/dashboard/usulan-actions.ts` (`'use server'`)
  - `src/components/dashboard/UsulanKemiripanSection.tsx` (client)
  - `src/components/dashboard/UsulanKemiripanSection.test.tsx`
- Modify: `src/app/(app)/dashboard/page.tsx` (add `daftar_usulan` to the existing `Promise.all`; render the section last)

**Interfaces:**
- Consumes: `daftar_usulan`, `jawab_usulan` (Task 4).
- Produces:
  - `export async function jawabUsulan(id: string, jawaban: 'ya' | 'tidak'): Promise<{ error?: string }>`: calls `requireOwner`, then the RPC, then `revalidatePath('/dashboard')`.
  - `UsulanKemiripanSection({ usulan, total }: { usulan: UsulanRow[]; total: number })`, where `UsulanRow` is the `daftar_usulan` row type from `database.types.ts`.

- [ ] **Step 1: Write the failing component tests.**
  - It renders the heading `Barang yang mungkin sama`, the text `{total} pertanyaan menunggu`, and for each row both names plus `{ejaan} ejaan · {terjual}× terjual`.
  - Clicking `Ya` calls `jawabUsulan(id, 'ya')` and removes the row optimistically. On `{ error }` the row is restored and a toast shows the error.
  - `Tidak` likewise.
  - `Lewati` hides the row and makes no action call.
  - When `total === 0`, the section renders nothing.
- [ ] **Step 2: Run, expect failure.**
- [ ] **Step 3: Implement.**
  - Desktop: a two-column card per question.
  - Mobile: stacked cards with full-width buttons (`w-full sm:w-auto`).
  - Buttons are disabled while a request for that row is in flight, which is the other half of the double-tap guard.
- [ ] **Step 4:** Run the tests and `npm run build`. Expected: pass.
- [ ] **Step 5: Commit** with `feat(dashboard): yes/no queue for similar item names`.

### Task 6: Candidate SQL + nightly job core (Claude judging) + manual runner

**Files:**
- Create:
  - `supabase/migrations/<ts>_cari_kandidat_kemiripan.sql`
  - `src/lib/usulan/judge.ts`
  - `src/lib/usulan/run-job.ts`
  - `src/lib/usulan/judge.test.ts`
  - `src/lib/usulan/run-job.test.ts`
  - `scripts/run-usulan-job.ts`
- Modify:
  - `package.json`: add the deps `@anthropic-ai/sdk` and devDep `tsx`, and the script `"job:usulan": "tsx --env-file=.env.local scripts/run-usulan-job.ts"`
  - `.env.example`: add `ANTHROPIC_API_KEY=` and `USULAN_PAIRS_PER_RUN=300`

**Interfaces:**
- Produces:
  - SQL `cari_kandidat_kemiripan(p_limit int) returns table(kunci_a text, kunci_b text, skor real, prioritas bigint)`.
    - `SECURITY DEFINER`, with `revoke execute … from public, anon, authenticated` and `grant … to service_role`.
    - The pair rules are in spec §5 step 1. It uses only `item_pesanan.nama_barang`, `pesanan.status`, `alias_barang` and `usulan_kemiripan`.
  - `judgePairs(client: Anthropic, pairs: KandidatPair[]): Promise<Verdict[]>`.
    - `type KandidatPair = { pair_id: string; a: string; b: string }`.
    - `type Verdict = { pair_id: string; putusan: 'sama'|'ragu'|'beda'; alasan: string }`.
    - It returns only verdicts whose `pair_id` is in the input.
  - `runUsulanJob(deps: { supabase: SupabaseClient<Database>; anthropic: Anthropic; limit: number; log?: (msg: string) => void }): Promise<{ candidates: number; judged: number; inserted: number; failedChunks: number }>`.
    - It chunks by 50. For each chunk it calls `judgePairs` and inserts rows with status `otomatis_beda` for `beda` and `menunggu` otherwise.
    - It uses `on conflict (kunci_a, kunci_b) do nothing` and logs `response.usage` per chunk.
    - A thrown chunk increments `failedChunks` and the run continues.
- Read the `claude-api` skill's TypeScript docs before writing `judge.ts`: use `client.beta.messages.create` with `betas: ['server-side-fallback-2026-07-01']`, `fallbacks: 'default'`, `output_config: { effort: 'low', format: <json schema> }`, and `max_tokens: 16000`. Check `stop_reason === 'refusal'` before reading the content.
- The system prompt states the domain rules from spec §5 step 2 verbatim in intent:
  - abbreviation equivalences,
  - "different numbers/specs/brands/sizes/connector types ⇒ different",
  - "unsure ⇒ ragu".

- [ ] **Step 1: Write the failing tests** with a mocked Anthropic client and a mocked Supabase client.
  - `judgePairs` drops a verdict with an unknown `pair_id`, and returns `[]` on `stop_reason: 'refusal'` (Review Focus 3).
  - `runUsulanJob` with 120 candidates makes 3 judge calls (50/50/20).
  - It inserts `beda` as `otomatis_beda` and `sama`/`ragu` as `menunggu`.
  - It leaves pairs missing from a reply uninserted.
  - With one chunk throwing, it returns `failedChunks: 1` and still inserts the other chunks.
  - The request body sent to the SDK contains no digits-only price-like fields, only `pair_id`/`a`/`b` (assert on the serialized user message keys).
- [ ] **Step 2: Run, expect failure.**
- [ ] **Step 3: Apply the migration and implement both modules.**
  - `scripts/run-usulan-job.ts` builds the clients from env with `createClient(url, serviceRoleKey)` and `new Anthropic()`, calls `runUsulanJob` with `limit = Number(process.env.USULAN_PAIRS_PER_RUN ?? 300)`, and prints the result.
- [ ] **Step 4:** Run the tests. Expected: pass.
- [ ] **Step 5: Live smoke run** (needs `ANTHROPIC_API_KEY` in `.env.local`; ask the owner if it's missing).
  - Run `USULAN_PAIRS_PER_RUN=20 npm run job:usulan`. Expected: `inserted > 0`, `failedChunks: 0`.
  - Spot-check the rows with `execute_sql`: are `ai_putusan` values sensible on obvious pairs (`ktk kbl` vs `kbl ktk` ⇒ sama; `kabel` vs `soket` ⇒ beda)? If not, tune the prompt, or raise effort to `medium`.
- [ ] **Step 6: Commit** with `feat(usulan): nightly candidate + Claude judging job`.

### Task 7: Schedule wiring

**Files:**
- Create: `src/app/api/jobs/usulan-kemiripan/route.ts`, `vercel.json`, `docs/usulan-kemiripan-setup.md`
- Modify: `package.json` (add `@vercel/schedules`)

**Interfaces:**
- Consumes: `runUsulanJob` (Task 6), `createAdminClient()` from `src/lib/supabase/admin.ts`.
- Produces: `export const POST = handleSchedule(async (metadata) => { … })`.
  - It doesn't persist `metadata.executionId` (`settings` has no insert policy). Duplicate deliveries are harmless because the inserts are idempotent; just log the id.

- [ ] **Step 1: Write `vercel.json`.** Add `functions.<route function>.experimentalTriggers: [{ "type": "schedule/v1beta" }]` and `schedules["usulan-kemiripan"] = { "schedule": "0 2 * * *", "timezone": "Asia/Jakarta", "function": "<build output path>" }`.
  - The output path for a Next.js App Router route is not known in advance. The owner confirms it by running `npx vercel build` and listing `.vercel/output/functions`.
  - **If a Next route cannot be a `function` target**, switch to the spec §5 fallback: a `path` target `/api/jobs/usulan-kemiripan` with a `CRON_SECRET` bearer check, plus a test that a request without the header gets 401. Tell the owner, who then also sets `CRON_SECRET`.
- [ ] **Step 2: Write `docs/usulan-kemiripan-setup.md`** for the owner, in English:
  - Add `ANTHROPIC_API_KEY` in Vercel → Settings → Environment Variables (Production, Sensitive).
  - Deploy.
  - Open Project → Schedules → `usulan-kemiripan` → Run Schedule for the first backlog run.
  - Check the execution history.
  - Optionally raise `USULAN_PAIRS_PER_RUN` for the backlog weeks.
  - **Right after the deploy that ships the badge:** re-enable the default-price trigger. It was paused on live by migration `20261207084608` so helpers' orders don't get unmarked prices before then. Run `alter table public.item_pesanan enable trigger item_pesanan_zz_isi_harga_default;` as a new migration (`enable_default_harga_trigger`).
- [ ] **Step 3:** Run `npm run build`. Expected: pass, and the route compiles.
- [ ] **Step 4: Commit** with `feat(usulan): nightly Vercel schedule`.

### Task 8: Item sales SQL + `/dashboard/barang` list page

**Files:**
- Create:
  - `supabase/migrations/<ts>_penjualan_barang.sql`
  - `src/app/(app)/dashboard/barang/page.tsx`, `loading.tsx`
  - `src/components/barang/PenjualanBarangList.tsx` and its `.test.tsx`
- Modify:
  - `src/app/(app)/dashboard/page.tsx`: add the `Lihat Penjualan Barang →` link under the stat tiles
  - `supabase/tests/item_grouping_test.sql`

**Interfaces:**
- Produces:
  - `penjualan_barang(p_from timestamptz, p_to timestamptz, p_cari text, p_limit int, p_offset int) returns table(barang_id uuid, kunci text, nama text, qty bigint, qty_sebelumnya bigint, jumlah_pesanan bigint, jumlah_pelanggan bigint, total_baris bigint)`.
    - `SECURITY INVOKER`, owner check as in Task 4. **No priced column.**
    - It returns one row per group (`barang_id` set, `kunci` null) or per ungrouped key (`barang_id` null).
    - The previous period is `[p_from - (p_to - p_from), p_from)`.
    - Search matches `nama` or any key in the group with `ilike '%' || <escaped> || '%'`, escaping `\`, `%` and `_`.
    - `total_baris` is the full match count, for pagination.
  - The page reads `searchParams { from?, to?, q?, page? }`. It defaults to this month, with a page size of 50.
  - `PenjualanBarangList({ rows, page, totalPages })`. Its trend cell is `▲ n%` / `▼ n%` / `baru` (previous 0, current > 0) / `–` (both 0). Each row links to `/dashboard/barang/detail?barang=<id>` or `?kunci=<encodeURIComponent(kunci)>`.

- [ ] **Step 1: Write the failing tests.**
  - SQL: grouped keys are summed into one row; cancelled orders are excluded; `p_cari = '50%'` matches only names containing the literal `50%` (Review Focus 5); a helper call raises `'Hanya pemilik.'`.
  - Component: the trend labels for 0→5 (`baru`), 10→12 (`▲ 20%`) and 10→8 (`▼ 20%`); the mobile card list and the desktop table both render.
- [ ] **Step 2: Run, expect failure.**
- [ ] **Step 3: Implement.**
  - The page redirects non-owners exactly as `/dashboard` does.
  - Reuse the `DashboardDateFilter` pattern (local state, push on blur) and add a search input that pushes `q` on submit.
- [ ] **Step 4:** Run the tests and `npm run build`. Expected: pass.
- [ ] **Step 5: Commit** with `feat(barang): item sales list page`.

### Task 9: Item detail page — weekly chart, top customers, group editing

**Files:**
- Create:
  - `supabase/migrations/<ts>_detail_barang.sql`
  - `src/app/(app)/dashboard/barang/detail/page.tsx`
  - `src/app/(app)/dashboard/barang/actions.ts` (`'use server'`)
  - `src/components/barang/PenjualanMingguanChart.tsx` and `src/components/barang/GrupEjaanEditor.tsx`, each with a `.test.tsx`
  - `src/components/ui/chart.tsx` via `npx shadcn@latest add chart`
- Modify: `supabase/tests/item_grouping_test.sql`

**Interfaces:**
- Consumes: `keluarkan_ejaan`, `ubah_nama_barang`, `nama_standar` (Task 4).
- Produces:
  - `detail_barang(p_barang_id uuid, p_kunci text) returns jsonb`: `{ nama, ejaan: [{kunci, contoh_nama, terjual}], mingguan: [{minggu date, qty bigint}], pelanggan_teratas: [{nama, qty}] }` with the top 10.
    - Exactly one argument is non-null, and it raises otherwise.
    - It uses the owner check and touches no priced column.
    - `mingguan` covers all history in ISO weeks, with zero weeks filled (`generate_series`).
  - `export async function ubahNamaBarang(barangId: string, nama: string): Promise<{ error?: string }>`
  - `export async function keluarkanEjaan(kunci: string): Promise<{ error?: string }>`
  - Both call `requireOwner` and revalidate `/dashboard/barang`.

- [ ] **Step 1: Write the failing tests.**
  - SQL: zero-filled weeks; top customers ordered by qty; a raise when both args are null.
  - Chart component: renders one bar per week from props.
  - `GrupEjaanEditor`:
    - lists the spellings,
    - `Keluarkan` uses `ConfirmDeleteButton` and calls `keluarkanEjaan`,
    - the rename field saves on blur, but only when changed, following the `prevInitialValue` pattern for server-value sync,
    - an ungrouped item shows no rename or remove controls.
- [ ] **Step 2: Run, expect failure.**
- [ ] **Step 3: Implement.**
  - After `shadcn add chart`, inspect the generated file: it must be Base UI-compatible, and you must not hand-write Radix patterns.
  - The chart is `ResponsiveContainer`, full width, 200px tall on mobile.
  - **Import Recharts only in this client component.** Afterwards, measure `/dashboard/barang/detail` eager JS from `page_client-reference-manifest.js` and confirm the other routes didn't grow.
- [ ] **Step 4:** Run the tests and `npm run build`. Expected: pass.
- [ ] **Step 5: Commit** with `feat(barang): item detail with weekly trend and group editing`.

### Task 10: Final verification & project notes

**Files:**
- Modify: `CLAUDE.md`. Add the bullets below. Keep each one short, in the style of the existing entries.
  - The `zz` trigger-ordering rule.
  - `harga_otomatis` is a masked column.
  - The new owner-only tables, kept out of realtime.
  - The schedule name must never change.
  - `kunci_barang` is the single normalisation point.

- [ ] **Step 1:** Run `npm run lint && npm run typecheck && npm run test:run && npm run build && npm run test:db`. Expected: all green.
- [ ] **Step 2:** Run `supabase/tests/item_grouping_test.sql` once more. Expected: `ROLLBACK_OK`.
- [ ] **Step 3: View the pages at 375px and 1280px:** dashboard queue, items list, item detail, order detail with the badge.
- [ ] **Step 4: Commit** with `docs: record item-grouping invariants in CLAUDE.md`.
