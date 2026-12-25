# Faster orders: design

Status: approved 2026-12-25. Steps 1-4 are being built; steps 5 and 6 wait for their conditions.

## Goal

Opening `/pesanan` and editing an order should feel faster, for owner and helpers, without changing who can see what.

- **In scope:** the owner's order list, the order page, login checks, and two database read rules.
- **Must stay true:** helpers never receive prices or payments; edits from other devices still appear by themselves; a closed or locked order still rejects changes.
- **Out of scope:** the dashboard, customer and settings pages (except where step 5 touches their login check); detecting two people saving the same field (the last save still wins); refreshing after a phone wakes from sleep.

## What we measured (live database, 2026-12-25)

| Fact | Value |
|---|---|
| Orders | 1,023: 2 Diproses, 1,004 Selesai, 17 Dibatalkan |
| Query similar to today's list (newest 500) | ~75 ms |
| Same query, Diproses only | ~1 ms |
| The app's real list query | 109 ms average over ~31,000 runs |
| Role check while scanning all orders | up to ~15 ms |

These are database times. Full page load time has not been measured; see "Checking it worked".

## Order of work

| # | Step | Delivery | Decision |
|---|---|---|---|
| 1 | Diproses first, older orders in the background | PR 1 | Do |
| 2 | Stop reloading the whole list on small changes | PR 1 | Do |
| 3 | Remove duplicate refreshes on the order page | PR 1 | Do |
| 4 | Show edits instantly | PR 2 | Do |
| 5 | Fewer login checks | PR 3 | Only if still slow, and the key type allows it |
| 6 | Faster database access rules | PR 4 | Last; only if the background load is still slow |

## Approaches considered for the list

- **A. Background load, kept in the browser (chosen).** Diproses renders first, then older orders load once. Refreshes only touch Diproses. Needs rules to keep the two lists in sync.
- **B. Stream both from the server.** Less code, but every refresh would refetch all older orders, so step 2 stays unsolved.
- **C. Load other statuses only when selected.** Least data, but the first switch to Selesai or Semua waits.

---

## Step 1: Diproses first

```
Open /pesanan
  server:  Diproses orders + total count  ->  list appears
  browser: GET older orders               ->  Selesai / Dibatalkan / Semua ready
```

### Server page (`src/app/(app)/pesanan/page.tsx`)

For owners, run two queries in parallel:

1. Diproses orders, newest first, limit 500, with an exact count, using the existing `ownerOrderListSelect('pelanggan')`.
2. A count of all orders, for the "1.023 pesanan" heading. The "menampilkan 500 terbaru" suffix moves into the list (below).

A failed Diproses query must show the error screen, not an empty list. Helpers already load only Diproses, so their query does not change.

This also fixes a bug: today a Diproses order older than the newest 500 is missing from the list.

### Older orders (`GET /api/pesanan/riwayat`, new)

- Returns Selesai and Dibatalkan orders, newest first. It fetches 501, returns at most 500, and sets `capped` if there were more.
- Response: `{ rows: OrderRow[], capped: boolean }`, built with `toOrderRows` so raw items and payments stay on the server.
- **Owner only.** `requireOwner` runs before the query. Not logged in or not owner: 403. Query failure: 500 with a generic message. `Cache-Control: private, no-store`.
- `src/proxy.ts` redirects logged-out requests to `/login`, so the browser treats a redirected or non-JSON response as a failure.

It is a Route Handler, not a Server Action, because Next.js runs a browser's Server Actions one at a time. As an action, this load would make a save wait behind it.

### Browser

A new hook, `useOrderHistory`, starts the load after the list first appears and cancels it when the page is left. `OrderList` gets a `loadHistory` prop, set only by the owner's `/pesanan`. The dashboard also uses `OrderList` and must keep its current behaviour.

The older orders are kept while the list page is open. Returning to it shows Diproses at once and loads the older ones again in the background. We do not keep them across pages, so no order data stays in memory after logout.

**Combining the lists:** join by order id, sort by newest, and let the Diproses copy win if an order is in both.

| Situation | What the owner sees |
|---|---|
| Diproses selected | Works immediately, whatever the background load is doing |
| No Diproses orders, but older ones exist | "Tidak ada pesanan diproses." The filters stay visible |
| Selesai/Dibatalkan selected while loading | "Memuat pesanan lama…", never "tidak ada yang cocok" |
| Semua selected while loading | Diproses rows, plus the loading line |
| Load failed | Message and a "Coba lagi" button on non-Diproses filters |
| Older orders capped | "Menampilkan 500 pesanan lama terbaru." on non-Diproses filters |

The existing "Cari di semua pesanan" search stays. It is offered only when the selected filter's loaded rows are incomplete, so never for Diproses unless Diproses itself exceeds 500.

## Step 2: Stop reloading the whole list

Realtime events still refresh the server page, which now fetches only Diproses. Older orders reload only when an event can affect them:

| Event | Older orders |
|---|---|
| Order added or changed, is Diproses, and is not in the older list (ticks, prices) | Nothing |
| Order changed and is now Selesai or Dibatalkan | Mark out of date |
| An order in the older list becomes Diproses again | Mark out of date |
| Order deleted | Remove by id, mark out of date |

"Out of date" means: reload now if a non-Diproses filter is showing, otherwise when one is next opened. Existing rows stay visible during the reload.

- An event that arrives before the first load finishes counts as possibly affecting it unless the order is Diproses.
- If the list becomes out of date **during** a load, discard that response and load again. Otherwise a slow response could bring back a deleted order.
- Deleting from this list removes the row as soon as the delete succeeds, without waiting for the event.

The June realtime design says never to use event data as page content. That remains true: we read only `id`, `status` and `updated_at` to decide **whether** to refetch. No table is added to the realtime publication.

## Step 3: One load per change on the order page

| Load after a save | Now | After |
|---|---|---|
| Fresh page returned by the save (`revalidatePath`) | Yes | Keep |
| `router.refresh()` in `ItemsSection` (4 places) | Yes | Remove |
| Realtime event, on the device that saved | Yes | Skip if already showing that version |
| Realtime event, on other devices | Yes | Keep |

The page passes the order's `updated_at` to `RealtimeRefresh` as the version on screen. When the existing 300 ms delay ends, compare the latest event's `updated_at` with the version **then** on screen, and skip the refresh only if they are exactly equal.

- Compare the original text, not a parsed date, because JavaScript dates drop microseconds.
- Use "equal", not "older than". Any difference or missing value refreshes, so a mistake costs one extra load rather than hiding someone's edit.
- Deletions always refresh.
- Both timestamps must have the same text format for the skip to work. Confirm this on live events; if they differ, normalise without losing microseconds.

---

## Step 4: Show edits instantly

Use React's `useOptimistic`, with each save inside `startTransition`. The temporary value lasts until the save and its fresh page are done, then the server's value takes over. A failed save therefore undoes itself.

| Action | Immediately | If it fails |
|---|---|---|
| Edit name or qty | Editor closes, new values and subtotal show | Old values return |
| Delete | Row disappears after "Hapus" is confirmed | Row returns |
| Add | Row appears as "Menyimpan…", form clears for the next item | Row is removed; text returns to the form if the form is still empty |
| Tick "Dicek" or set "Diambil" | Changes, and stays usable | Previous value returns |

Every failure also shows an error naming the item. A lost connection must be caught and shown the same way rather than opening the error screen.

- **New rows** have a temporary id, so edit, delete, price and checklist controls are off until the real row arrives. The price shows "…" and is left out of the total, because the database fills in the customer's last price.
- **Fast ticks:** Next.js sends saves in order, so the last tick wins. An earlier reply must not make the box flicker back while a later tick is waiting.
- **Other devices:** the price editor's existing resync must keep reading the server's items, not the temporary ones, so it still picks up someone else's price.
- **Leaving early:** saves already queued continue when moving to another page in the app. Closing or reloading the tab could lose them, so show the browser's leave warning while any save is pending.
- Price saving is unchanged: it already shows the typed price at once, and only that field is disabled during the save.

Server checks (role, lock, order status) are unchanged and remain the authority.

---

## Step 5: Fewer login checks (conditional)

**Start only if** pages or saves still feel slow after step 4, **and** Supabase > JWT signing keys shows an ECC or RSA key. With a legacy HS256 key, the library still calls Supabase each time and nothing gets faster. Changing keys would be a separate decision.

Replace `auth.getUser()` with `auth.getClaims()`, which checks the token's signature and expiry on our server, in:

- `src/proxy.ts` (it must still renew expiring sessions and pass on their cookies)
- `getAuthUser` in `request-cache.ts`
- `getRole` in `pesanan-guards.ts`
- `requireOwner`, plus the direct calls in `createPesanan` and the add-payment action

The role is still read from the database every time. A missing or failed check still means "not logged in".

**Trade-off:** forged and expired tokens are still blocked, and so is a deleted helper, because their role record is deleted with them. A session ended remotely, while the account still exists, could work until its token expires (one hour by default; confirm the project's setting).

**Exception:** every action in `pengaturan/actions.ts` keeps the live Supabase check, through an explicit option on `requireOwner`. These manage accounts, clear all data and change the lock, and are too rare for speed to matter.

---

## Step 6: Faster database access rules (last)

**Start only if** loading older orders is still noticeably slow.

Change two read rules, `pesanan_select` and `item_pesanan_select`:

```sql
-- now: checked for each row
current_user_role() is not null
-- after: checked once per query
(select public.current_user_role()) is not null
```

- The meaning is the same: any user with a role can read these rows.
- **Do not touch** the owner-only price views, the blocked price columns, `current_user_role()` itself, or any write rule. Those are what hide prices from helpers.
- Apply with `ALTER POLICY` in one migration, record it in `supabase/migrations/`, and keep the reverse statement ready.
- This goes straight to the live database, so it needs separate approval at that time.

---

## Checking it worked

**Automated tests**

- Step 1: a non-owner and a logged-out user get no older orders, and the query never runs for them; a Diproses order is included however old it is; every row of the "what the owner sees" table; the dashboard list makes no background request.
- Step 2: a tick on a Diproses order does not reload older orders; a status change does; hold a load open, delete an order, then finish the load, and the order must not return.
- Step 3: `ItemsSection` no longer calls `refresh` (three existing tests expect it and need updating); same version skips; a different or missing version, or a deletion, refreshes; an own edit followed by another device's edit refreshes.
- Step 4: hold a save open and check the immediate result, then both success and failure; two saves at once keep both changes; tick on, then off, before the first reply; a lost connection.
- Step 5: forged, expired and missing tokens are rejected; settings actions still call Supabase.
- Step 6: `npm run test:db`, plus owner and helper reads before and after.

**Every PR:** `npm run typecheck`, `npm run lint`, `npm run test:run` and `npm run build`.

**In a real browser, at phone and desktop width**

- Record `/pesanan` load time and transferred size before and after PR 1.
- One item save makes one request on the saving device, with no extra page loads.
- With an owner and a helper on two devices, each sees the other's edit, and no price appears in anything sent to the helper.

The app has no separate test database, so saves in this check are real. Use one agreed test order and delete it afterwards.

## Undoing it

PRs 1 to 3 change only app code and can be reverted separately. PR 4 is undone with its reverse statement.

## Left to the builder

File layout inside these components, exact wording of loading text, and how tests are split. After PR 1 and PR 2, update `CLAUDE.md` where it describes `RealtimeRefresh`, the order list limit and the checklist resync pattern.
