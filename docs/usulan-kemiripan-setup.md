# Setting up the nightly "similar items" suggestions

Every night at 02:00 (Jakarta time) the app looks for item names that might be the same product, asks Claude to judge each pair, and adds the results to the suggestions list on the dashboard. This guide covers the one-time setup.

## 1. Add the Anthropic key

1. In Vercel, open the project, then Settings, then Environment Variables.
2. Add `ANTHROPIC_API_KEY` with your key. Tick Production and mark it Sensitive.
3. Optional: add `USULAN_PAIRS_PER_RUN` (default 300). Raise it (for example 600) for the first weeks to work through the backlog faster, then remove it again.

## 2. Deploy

Deploy as usual. Vercel reads `vercel.json` and registers a schedule named `usulan-kemiripan`.

### Confirm the schedule path (first deploy only)

`vercel.json` points the schedule at the function `api/jobs/usulan-kemiripan`. This is the expected Vercel output path for the route `src/app/api/jobs/usulan-kemiripan/route.ts`, but it could not be checked before deploying.

- Open Project, then Schedules. You should see `usulan-kemiripan` with a next run time. If so, nothing more to do.
- If the deploy fails with an error about the schedule's function path, run `npx vercel build` locally, then list `.vercel/output/functions`. Find the folder for this route (it ends in `.func`) and put its path relative to that directory, without `.func`, in the `function` field of `vercel.json`.
- If the error is about the key under `functions`, change it between the source paths `src/app/api/jobs/usulan-kemiripan/route.ts` and `app/api/jobs/usulan-kemiripan/route.ts`, whichever the error says exists.
- Schedules is a Vercel beta feature; the deploy fails if it is not enabled for your team.

## 3. First run

Open Project, then Schedules, then `usulan-kemiripan`, then Run Schedule. This processes the first batch of the backlog right away instead of waiting for 02:00.

## 4. Check the result

In the same Schedules page open the execution history.

- A run with status 200 succeeded. Open its logs to see how many candidates were found and how many suggestions were added.
- A run with status 500 failed. Open its logs and look at the error:
  - `N chunk(s) failed`: some batches could not be judged (for example Claude was temporarily unavailable). The other batches were saved. Run the schedule again; already-saved pairs are skipped.
  - An authentication error: `ANTHROPIC_API_KEY` is missing or wrong. Fix it in Environment Variables and redeploy.
  - `cari_kandidat_kemiripan: ...`: a database problem; the message says what.
- Failed runs are not retried automatically. The next night's run simply continues.

## 5. Right after the deploy that ships the badge: re-enable the default-price trigger

The default-price trigger was paused on the live database by migration `20261207084608` so helpers' orders do not get unmarked prices before the badge exists. Once the badge deploy is live, apply this as a new migration named `enable_default_harga_trigger`:

```sql
alter table public.item_pesanan enable trigger item_pesanan_zz_isi_harga_default;
```
