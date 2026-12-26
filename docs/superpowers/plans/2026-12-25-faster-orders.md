# Faster Orders (Steps 1-4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show Diproses orders at once, load older ones in the background, load the order page once per save, and show edits instantly.

**Architecture:** The owner's `/pesanan` page renders only Diproses rows. A client wrapper, `OwnerOrderList`, loads the rest from an owner-only GET route and uses realtime events to decide when that copy is out of date. On the order page, `useOptimistic` overlays unsaved edits on the server's items.

**Tech Stack:** Next.js 16.2 App Router, React 19.2, Supabase, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-25-faster-orders-design.md`

## Global Constraints

- Helpers never receive prices or payments. The new route runs `requireOwner` before any query.
- No new table in the realtime publication. Event data only decides whether to refetch.
- UI copy is Indonesian, with the exact strings from the spec. Use token utilities only.
- Limit is 500 orders; the route fetches 501 to detect more.
- The dashboard's `OrderList` keeps its current behaviour.
- Done means `typecheck`, `lint`, `test:run` and `build` all pass.

## Review Focus

1. No Diproses orders: filters stay visible (Task 3).
2. Deleting an order while older orders load: it must not return (Task 2).
3. Expired login: the route redirects to an HTML page; show the retry message, do not crash (Task 2).
4. Lost connection during a save: undo and show an error, not the error screen (Task 5).
5. Tick on then off quickly: the box must not flicker back (Task 5).

---

### Task 1: Realtime signals and version skip

**Files:** `src/hooks/use-realtime-refresh.ts`, `src/components/realtime/RealtimeRefresh.tsx`, their tests, `src/app/(app)/pesanan/[id]/page.tsx`

**Produces:**
- `interface RealtimeSignal { type: 'INSERT' | 'UPDATE' | 'DELETE'; id: string | null; status: string | null; updatedAt: string | null }`
- `useRealtimeRefresh(table, filter?, options?: { shownVersion?: string; onSignal?: (s: RealtimeSignal) => void })`
- `<RealtimeRefresh shownVersion?: string />`

- [x] Tests: equal version skips; different or missing version refreshes; DELETE always refreshes; the version is read when the 300 ms timer fires; changing options does not resubscribe; `onSignal` gets each event.
- [x] Implement, pass `pesanan.updated_at` from the order page, run tests, commit.

### Task 2: Older-orders route and `useOrderHistory`

**Files:** create `src/lib/pesanan-list.ts` (`PESANAN_LIST_LIMIT = 500`), `src/app/api/pesanan/riwayat/route.ts`, `src/hooks/use-order-history.ts`, and tests.

**Produces:**
- `GET(): Promise<Response>` with `{ rows: OrderRow[]; capped: boolean }`
- `useOrderHistory(): OrderHistory`, where `OrderHistory = { rows; capped; state: 'loading' | 'ready' | 'error'; retry(); remove(id); setNeeded(needed: boolean); handleSignal(s: RealtimeSignal) }`

- [x] Route tests: 403 with no query for non-owners; status filter, 501 limit and `capped`; 500 with a generic message; `private, no-store`.
- [x] Hook tests: first load; redirected or failed response gives `error`, retry recovers; each row of the spec's event table; out of date and not needed waits for `setNeeded(true)`; a delete during a load discards that response and reloads; events within 300 ms cause one reload; unmount aborts.
- [x] Implement, run tests, commit.

### Task 3: Order list and page

**Files:** create `src/components/pesanan/OwnerOrderList.tsx` and test; modify `OrderList.tsx`, `OrderListRow.tsx`, `DeletePesananButton.tsx`, `src/app/(app)/pesanan/page.tsx`

**Consumes:** Tasks 1 and 2. **Produces:** `OrderList` prop `history?: OrderHistory`; `<OwnerOrderList rows truncated totalCount: number | null />`

- [x] Tests: each row of the spec's "what the owner sees" table; Diproses copy wins over an older copy; deleted row leaves at once; no fetch without `history`; full search offered only when the selected filter's rows are incomplete.
- [x] Implement, run tests, commit.

### Task 4: Remove the explicit refreshes

**Files:** `ItemsSection.tsx`, `ItemsSection.crud.test.tsx`, `ItemsSection.price.test.tsx`

- [x] Change the three `refresh` expectations to "not called", see them fail, remove `useRouter` and all four calls, run tests, commit.

### Task 5: Instant edits

**Files:** `ItemsSection.tsx`, `ItemRow.tsx`, `AddItemForm.tsx`, `itemsSectionShared.ts`, `ItemChecklistCheckbox.tsx`, `HelperItemChecklist.tsx`; create `src/hooks/use-leave-warning.ts` and tests

**Produces:**
- `SectionItem.pending?: boolean`
- `type ItemPatch = { type: 'edit'; id: string; nama_barang: string; qty: number } | { type: 'delete'; id: string } | { type: 'add'; item: SectionItem }` and `applyItemPatch(items: SectionItem[], patch: ItemPatch): SectionItem[]`
- `trackSave<T>(save: () => Promise<T>): Promise<T>`: warns before the tab closes while any save is pending

- [x] Tests, holding the save open: edit, delete and add show at once; each is undone on failure, with an error naming the item; add restores typed text only if the form is empty; a rejected promise is handled; two overlapping saves keep both; tick on then off sends both and never flickers; a pending row has no controls and is left out of the total.
- [x] Implement, run tests, commit.

### Task 6: Verify and document

- [x] Update `CLAUDE.md` (RealtimeRefresh, order list limit, checklist resync).
- [x] Run all four checks.
- [ ] Browser check at phone and desktop width, and with two devices (not done: needs a real login).
