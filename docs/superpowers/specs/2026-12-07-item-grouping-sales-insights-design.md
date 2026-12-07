# Item grouping, default prices & item sales insights — design

Date: 2026-12-07 · Status: draft, awaiting owner approval

## Intent and why

AU Electronic has ~5 months of order history (902 orders, 16,299 item lines, July 11 to December 7, 2026). Customers are repair shops: wholesale (grosir) and B2B. The shop **does not count stock**. Restocking is the owner's estimate, and some items are bought from another shop on demand, like dropshipping. The owner wants:

1. **To know which items sell, and whether demand is rising or falling**, to support that estimate.
2. **Prices filled in automatically**, using what that customer paid last time for the same item, so the owner doesn't retype them.

Both depend on recognising that two hand-typed names are the same item. The live data shows:

- There are 9,342 distinct raw names. After lowercasing and collapsing spaces there are still 8,113, and 6,090 of those appear once. Capitalisation is not the main problem.
- The real duplicates come from abbreviations (`kbl`/`kabel`, `ktk`/`kotak`, `uf`/`mikro`, `kap`/`kapasitor`), word order (`ktk kbl` vs `kbl ktk`) and spacing (`1,5uf`). Names that look alike can still be **different products**: `kapasitor 1,5 uf kabel` vs `kapasitor 1,5 uf soket`, or `1,5 uf` vs `15+1,5 uf ac`.
- Prices really are per customer. 964 items were sold at different prices to different customers. Prices also change over time for the same customer: 441 of the 1,430 repeated item-and-customer pairs have at least two different prices.

So **a wrong merge costs more than a missed one**: it would corrupt the stats and fill in wrong prices. Every merge is confirmed by the owner.

## Goals

- G1. **Grouping:** standard items (`barang`), each with one or more spellings, built **only from owner "Ya" answers**.
- G2. **Suggestions:** a nightly job proposes "same item?" pairs. The database finds candidates by text similarity, and Claude Sonnet 5.5 judges them. Results go into a queue in the database.
- G3. **Yes/No section** at the bottom of the owner dashboard, for answering queued pairs quickly. Every answer is stored, and a pair is never asked twice.
- G4. **Default price on new item lines**, filled in by the database at insert time, including lines a helper creates. The helper never sees it. It fills only when **this customer** previously bought **the same item**: the same cleaned name, or a spelling in the same owner-confirmed group.
- G5. **Item sales page** (owner only), linked from the dashboard: quantity sold per standard item for a period, the change against the previous period, search, and a detail view with a weekly trend chart.

## Non-goals (this design)

- Stock or inventory counting.
- Changing the names typed on orders or invoices. Grouping is used only for analysis and the default price.
- Filling prices retroactively on existing orders when a new "Ya" arrives. Only lines inserted after that point benefit.
- Other insights discussed, built later as separate designs: customers going quiet (a per-customer median order gap, flagged at more than 2×, only for customers with 4+ orders), unpaid bills by age, price-jump alerts, items bought together, busy hours, and a "bought from another shop" checkbox.
- Fixing `pelanggan.tipe`: all 150 rows are `grosir`, although some customers are B2B.
- Revenue per item on the items page (see "Calls made" below).

## Anti-goals (failure even if it "works")

- A helper can read a price through any path: the REST API, the RSC payload, a database function's return value, or the Realtime channel.
- A price is filled from an **unconfirmed** AI or fuzzy match, or for an item-and-customer pair with no history.
- The AI merges items without the owner saying "Ya".
- The owner is asked the same pair twice, or is buried in low-value questions.
- A price the owner typed is overwritten.

## Constraints from the existing system

- Supabase is used remote-only. Migrations are applied through MCP and recorded in `supabase/migrations/`. `database.types.ts` is regenerated after every migration.
- Prices (`harga_satuan`, `subtotal`, `jumlah`) are masked at column level from `anon` and `authenticated`. Owners read them through `SECURITY DEFINER` views that re-check `current_user_role() = 'owner'`. Any new owner view or function touching a masked column must re-check the owner role and be added to `security_posture()`'s list so `npm run test:db` asserts it.
- **`guard_item_pesanan_write` (a BEFORE INSERT/UPDATE trigger named `item_pesanan_write_guard`) sets `new.harga_satuan := 0` on every helper INSERT**, and reverts `harga_satuan` on helper UPDATE. Postgres fires BEFORE triggers of the same timing **in name order**. So the price-default trigger must be named to sort **after** `item_pesanan_write_guard`, or the guard will reset the price it filled.
- Items are inserted on two paths: `create_pesanan_atomic` (one RPC creates the order and all its lines) and `addItemToPesanan` in `src/app/(app)/pesanan/actions.ts`. A trigger covers both.
- The Realtime publication must never include `item_pesanan` or `pembayaran`. No new table holding prices may be added to it.
- PostgREST caps result sets at 1,000 rows, so aggregates must be computed in SQL rather than by fetching rows into JS.
- Every UI change must work at mobile width: card layout plus table, as in `OrderList`.
- `pg_trgm` is available but not installed yet.

## Approaches considered (for producing suggestions)

| | Approach | Trade-off | Decision |
|---|---|---|---|
| A | Owner taps "Cari kemiripan baru" on the dashboard | Simplest. Depends on someone remembering to tap it, and the first run is slow. | Rejected |
| **B** | **A nightly Vercel Schedule calls a protected route** | The queue stays fresh without anyone's effort. Needs one scheduled job and a secret. | **Chosen by the owner** |
| C | Supabase Edge Function + pg_cron | Code would run in a second place, with a second place to store the key. The project uses neither today. | Rejected |
| – | Send all 8,000 names to Claude to cluster in one go | Expensive, hard to verify, and still needs confirmation pair by pair. | Rejected |

**Model:** `claude-sonnet-5-5`, chosen by the owner.

## Design

### 1. Name key

`public.kunci_barang(text) returns text`: an `IMMUTABLE` SQL function that lowercases, trims, and collapses whitespace runs to one space. It does **not** expand abbreviations or reorder words. That stays the owner's job via groups, so the automatic behaviour is never wrong. It is used everywhere a name is compared: the trigger, the analytics, the job. Add an expression index on `item_pesanan (kunci_barang(nama_barang))`.

### 2. Tables (all owner-only: RLS select/insert/update for owner, nothing for helpers; not in the Realtime publication)

- **`barang`**: `id uuid pk`, `nama text not null` (the display name), `created_at`.
- **`alias_barang`**: `kunci text pk` (a `kunci_barang` value), `barang_id uuid not null → barang on delete cascade`, `dibuat_oleh`, `created_at`. A key belongs to at most one group. A key with no alias row is an ungrouped item on its own.
- **`usulan_kemiripan`** (the queue and its history): `id`, `kunci_a`, `kunci_b` (stored with `kunci_a < kunci_b`, `unique(kunci_a, kunci_b)`), `skor_trigram real`, `ai_putusan text check in ('sama','ragu','beda')`, `ai_alasan text`, `prioritas int` (total lines sold across both sides at creation), `status text check in ('menunggu','ya','tidak','otomatis_beda','otomatis_sudah_sama')`, `dijawab_oleh uuid null`, `dijawab_pada timestamptz null`, `created_at`.
  - `ai_putusan = 'beda'` is stored with status `otomatis_beda`. It is never shown, but it stops the pair being sent to the AI again.
  - `sama` and `ragu` are stored as `menunggu` and are shown to the owner.

### 3. Standard name

When a group is first created, `barang.nama` is set to **the most frequent original spelling** across its keys, with the shop's own capitalisation from the most recent use. The owner can rename it on the item detail page. The AI never names items.

### 4. Answering (dashboard section "Barang yang mungkin sama")

- Placed at the bottom of `/dashboard`. Shows the count of pending questions, then the top 5 by `prioritas` desc. Each row shows both sides **as groups**: the display name, how many spellings it has, and lines sold, so the owner sees what is actually being merged. There are big **Ya** / **Tidak** buttons and a **Lewati** button that hides the row for this session only and stores nothing. After an answer the next question slides in.
- On a phone, each question is a stacked card with full-width buttons.
- **Ya** runs one owner-gated RPC, `jawab_usulan(id, 'ya')`, in a single transaction:
  - If neither key is grouped: create a `barang` with the standard-name rule and add both keys as aliases.
  - If one side is grouped: add the other key to that group.
  - If both are in different groups: merge the smaller group into the larger one (move aliases, delete the empty `barang`).
  - Then mark every other `menunggu` row whose two keys are now in the same group as `otomatis_sudah_sama`.
- **Tidak** sets the status to `tidak`. Answers are recorded with `dijawab_oleh` and `dijawab_pada`.
- **Undo:** v1 has none in the UI. A wrong "Ya" is fixed by removing a spelling from a group on the item detail page, which deletes its alias row. That is the only edit offered there besides renaming.
  - Removing a spelling counts as the owner saying "not the same". It sets every `usulan_kemiripan` row pairing that key with a key still in the group (status `ya` or `otomatis_sudah_sama`) to `tidak`, in the same transaction. So "never ask twice" still holds and the stored history matches the groups.
  - If the removed key was the last but one, the group dissolves: delete the `barang` and its last alias.
  - *(Builder's call, recorded.)* Re-adding a removed key in v1 is not possible; that can come later.

### 5. Nightly suggestion job (Approach B)

- **Trigger:** a static Vercel Schedule (`schedules` in `vercel.json`, cron `0 2 * * *`, `timezone: "Asia/Jakarta"`) with a **private `function` target**.
  - The handler is wrapped in `handleSchedule` from `@vercel/schedules`, and its function declares the `schedule/v1beta` trigger as its only trigger.
  - It has no public URL, so it needs **no `CRON_SECRET`**.
  - The exact function output path for a Next.js route must be confirmed with `vercel build` (look in `.vercel/output/functions`).
  - **Fallback**, only if a Next.js route can't be a function target: a `path` target that checks `Authorization: Bearer ${CRON_SECRET}` on every request.
  - It runs with the service-role admin client on the Node runtime. It must be idempotent: skip a repeat `executionId`, and a duplicate pair is already prevented by `unique(kunci_a, kunci_b)`.
  - Function targets are not retried. A failed night is simply picked up the next night.
- **Step 1, candidates (SQL, `cari_kandidat_kemiripan(p_limit)`):** among keys of non-cancelled orders, find pairs with `similarity(kunci_a, kunci_b) >= 0.45` (pg_trgm, GIN trigram index) that:
  - are not already in `usulan_kemiripan`,
  - are not already in the same group.

  Order the pairs by the combined line count of both keys, descending, so the best-selling names come first. Return at most `p_limit` (default 300 per night). It reads names only, no price columns, and is executable by `service_role` only.
- **Step 2, judging:** send the pairs in chunks of about 50 to `claude-sonnet-5-5` with structured output (`output_config.format`, a JSON schema: an array of `{pair_id, putusan: sama|ragu|beda, alasan}`). The system prompt explains the domain:
  - Indonesian electronics spare parts; known abbreviations such as kbl=kabel, ktk=kotak, uf=mikro, kap=kapasitor, as=shaft.
  - **Different numbers, specs, brands, sizes or connector types mean different items.**
  - Answer `ragu` when unsure.

  Only names are sent: no prices, customers or quantities. Use the server-side `fallbacks: "default"` refusal fallback with the matching beta header. Set effort explicitly (start at `low`, raise to `medium` if quality is poor on a spot check). Rely on the SDK's typed errors and built-in retries. If a chunk fails, skip it, and it will be picked up again the next night.
- **Step 3:** insert the results into `usulan_kemiripan` (the status follows the verdict, as in §2).
- **Backlog:** the first nights work through the historical backlog at 300 pairs per night, best-sellers first. The limit is an env/config constant and can be raised temporarily. The route must finish well within the 300s function limit.
- **Cost guard:** the per-night pair cap bounds spend. Log the token usage per run.
- **Key:** `ANTHROPIC_API_KEY`, set in Vercel project env (server-only) and in `.env.local` for local runs (or `ant auth login` locally). Add it to `.env.example` as a placeholder.
- **Setup:** the owner sets `ANTHROPIC_API_KEY` in Vercel. The schedule ships in code and becomes active when it is deployed to production; it is inactive on Preview by default. The plan must give the owner exact steps.
- **Manual run:** a manual entry point (e.g. `npm run job:usulan`, calling the same code) lets the backlog be processed and tested without the scheduler.

### 6. Default price trigger

- `BEFORE INSERT ON item_pesanan`, `FOR EACH ROW`, `SECURITY DEFINER`, `search_path = public`. It is named so it sorts after `item_pesanan_write_guard` (e.g. `item_pesanan_zz_isi_harga_default`), and a comment explains why the name matters.
- **When it fires ("no price given"):** a deliberate Rp 0 is a real price. 13 finished orders each carry exactly one Rp 0 line (free or bonus items), so "0" cannot mean "blank".
  - **Owner inserts:** the app sends `null` for an empty price field. That applies to `create_pesanan_atomic`'s payload (today `coalesce(nullif(...), 0)` turns blank into 0, which must change) and to `addItemToPesanan`. The trigger fills only when `new.harga_satuan is null`. A typed 0, or any typed price, is kept as is.
  - **Helper inserts:** helpers never enter prices, and the guard has already forced `harga_satuan := 0` before this trigger runs. So for a non-owner the line is always eligible.
  - If no default is found, the trigger sets `harga_satuan := 0` so the existing `NOT NULL` holds. Postgres checks `NOT NULL` after BEFORE triggers.
- **Only positive past prices are copied** (`harga_satuan > 0` in the lookup). A one-off free item never turns into a free default. The trigger skips past it to the most recent paid price, and if the pair was never paid for, the line stays empty.
- **Marker:** a new column `item_pesanan.harga_otomatis boolean not null default false`, set to `true` when the trigger fills a price.
  - It is owner-only, like the priced columns: revoke column SELECT from `anon`/`authenticated`, expose it through `item_pesanan_owner`, and add the assertion to `test:db`.
  - It is fully controlled by the database: the trigger sets it on every insert and, on update, clears it whenever `harga_satuan` changes. Client-supplied values are ignored, and the app never writes it. The owner does **not** need to confirm a default price: the badge is a notice, not a task.
  - The owner UI (`ItemsSection` price editor, desktop and mobile) shows a small, non-interactive "otomatis" badge while it is true. Invoices, PDFs and the Epson print never show it.
- Logic:
  1. `k := kunci_barang(new.nama_barang)`.
  2. Read the order's `pelanggan_id`. If it is null (walk-in), stop. Only 9 of 902 orders have no linked customer, so there is no fallback to the typed `nama_pelanggan`.
  3. Candidate keys: if `k` has an alias, use all keys of its `barang`, otherwise `{k}`.
  4. Find the most recent earlier `item_pesanan` line where:
     - its order has the same `pelanggan_id`,
     - its order's status is not `dibatalkan`,
     - its `harga_satuan > 0`,
     - its `kunci_barang(nama_barang)` is in the candidate keys,
     - ordered by `pesanan.created_at desc, ` then line id as a tie-break.

     If found, set `new.harga_satuan` to its price. Otherwise leave 0.
- It returns nothing to the caller beyond the normal insert. `create_pesanan_atomic` and `addItemToPesanan` must not select priced columns back after inserting, which column masking already enforces for helpers. Verify this.
- **Out of scope:** an item renamed by UPDATE does not re-trigger the default (the helper-UPDATE guard reverts price anyway).
- The owner's order form shows no preview of defaults before saving in v1. Defaults appear once the order is saved (see "Calls made").

### 7. Item sales page `/dashboard/barang` (owner only, redirect otherwise, same as `/dashboard`)

- A "Lihat Penjualan Barang →" link sits near the dashboard stat tiles.
- **List:** a period filter (same pattern as `DashboardDateFilter`, default this month) and a search box.
  - One row per standard item (grouped keys summed) or per ungrouped key, showing quantity sold (sum of `qty` on non-cancelled orders in the period), number of orders, number of customers, and % change versus the previous period of the same length (▲/▼; "baru" when the previous period is 0).
  - Sorted by quantity desc. A table on desktop, cards on mobile. Paginated or limited in SQL, never row-capped silently.
  - The aggregation runs in one SQL function, `penjualan_barang(p_from, p_to, p_cari, p_limit, p_offset)`, which re-checks the owner role. It reads **no** masked column.
- **Detail** `/dashboard/barang/[kunci or barang id]`:
  - The name (renamable if it is a group) and the list of spellings in the group (each removable).
  - A weekly quantity bar chart across all history.
  - Top 10 customers by quantity.
  - Chart via shadcn `chart` (Recharts), added with `npx shadcn@latest add chart`. Inspect the generated Base UI code; don't hand-write Radix patterns.

## Calls made (not discussed with the owner; flagged for review)

1. Key normalisation is deliberately minimal: lowercase, trim, whitespace. Everything else goes through owner-confirmed groups.
2. Pairs the AI judges "beda" are hidden from the owner (stored, never shown). The AI only filters suggestions; it never merges anything on its own.
3. Questions show whole groups, not bare names, to make transitive merges visible.
4. Trigram threshold 0.45, 300 pairs per night, about 50 pairs per request, effort `low`. These are starting values for the builder to tune.
5. v1 has no in-form price preview when the owner creates an order. Defaults appear after saving.
6. The items page shows quantities, not revenue. This keeps it off the masked-column path; revenue can be added later through an owner-gated function registered in `security_posture()`.
7. Lines from cancelled orders are excluded from both stats and the default price.
8. The "otomatis" badge is informational only (the owner's decision). It clears when the owner edits the price. It is separate from the existing `dicek_oleh_owner` checklist, which means something else.
9. Removing a spelling from a group records "Tidak" against the rest of that group (§4).

## Left to the builder

- Exact SQL, migration split, and index choices (expression index, GIN trigram index).
- Prompt wording within the rules in §5, and tuning the thresholds and batch sizes.
- Confirming the function output path. Local testing (`vercel dev` plus `vercel schedules invoke <name> --local`, or the manual run).
- Tests:
  - Unit tests for the trigger behaviour, via a DB test or scripted SQL against the live DB with cleanup, following project practice.
  - Assertions in `test:db` that a helper still gets `42501` on priced columns and that new tables are not in the Realtime publication.
  - Component tests for the Yes/No section.
- Regenerating `database.types.ts`. Running `npm run build` before calling it done.
