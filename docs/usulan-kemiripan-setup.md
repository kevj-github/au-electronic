# Setting up the nightly "similar items" suggestions

The nightly schedule is set for 02:00 Jakarta time. The app looks for item names that might be the same product, asks Claude to judge each pair, and adds the results to the suggestions list on the dashboard. Vercel can start the run a few minutes after the scheduled time. [Vercel schedule timing](https://vercel.com/docs/schedules/concepts#jitter)

## 1. Set the production environment variables

1. In Vercel, open the project, then Settings, then Environment Variables.
2. Add `ANTHROPIC_API_KEY` with your key. Select Production and mark it Sensitive.
3. Add `CRON_SECRET` for Production and mark it Sensitive. Generate a random value with `openssl rand -hex 32` and save it in your secret manager. Vercel sends the value as a bearer token when it calls the job. A missing or incorrect token receives HTTP 401. [Vercel path-target authentication](https://vercel.com/docs/schedules/handle-runs#path-targets)
4. If needed, set `USULAN_PAIRS_PER_RUN` to process more than the default 300 pairs per run. Monitor run duration and Claude usage before raising it again. Remove the override to restore the default.

## 2. Verify Preview

Deploy to Preview from the linked Vercel project. Open Project → Schedules, switch to the Preview deployment's environment, and confirm `usulan-kemiripan` is inactive. Keep it inactive unless you have isolated test credentials and a test database. Leave production credentials scoped to Production. [Vercel schedule environments](https://vercel.com/docs/schedules/concepts#environments)

With authorized access to the Preview deployment, send a POST to `/api/jobs/usulan-kemiripan` without an application bearer token and confirm the app returns HTTP 401. If Deployment Protection is active, first authenticate to Vercel or use your project's protection bypass header to reach the app.

## 3. Apply migrations and deploy

1. Before deploying the app to Production, apply all pending database migrations in order. The release needs the item sales list and detail RPCs and the blank-price fallback:
   - `20261207090828_penjualan_barang.sql`
   - `20261207091848_penjualan_barang_include_dropped.sql`
   - `20261207092500_detail_barang.sql`
   - `20261207093000_penjualan_barang_precise_period.sql`
   - `20261207093500_preserve_blank_prices_during_rollout.sql`
   - `20261207094000_rotate_candidate_tail.sql`
   - `20261207094500_serialize_group_membership.sql`
2. Deploy the app to Production. The fallback lets owners save blank prices while automatic pricing is paused.
3. Once the order page with the `otomatis` badge is live, apply the following as a new migration named `enable_default_harga_trigger`. Migration `20261207084608` paused the trigger to prevent automatic prices before the badge was available.

   ```sql
   alter table public.item_pesanan enable trigger item_pesanan_zz_isi_harga_default;
   ```

4. Open Project → Schedules and confirm `usulan-kemiripan` has a next run time. Keep the schedule name stable to preserve its execution history. [Vercel schedule configuration](https://vercel.com/docs/schedules/configuration)

## 4. First run

Open Project, then Schedules, then `usulan-kemiripan`, then Run Schedule. This processes the first batch of the backlog right away instead of waiting for 02:00.

## 5. Check the result

In the same Schedules page open the execution history.

- A run with status 200 succeeded. Open its logs to see how many candidates were found and how many suggestions were added.
- A run with status 401 means the route rejected scheduler authentication. Confirm `CRON_SECRET` is configured on the current Production deployment. Redeploy after changing it.
- A run with status 500 failed. Open its logs and look at the error:
  - `N chunk(s) failed`: some batches could not be judged (for example Claude was temporarily unavailable). The other batches were saved. Run the schedule again; already-saved pairs are skipped.
  - An authentication error: `ANTHROPIC_API_KEY` is missing or wrong. Fix it in Environment Variables and redeploy.
  - `cari_kandidat_kemiripan: ...`: a database problem; the message says what.
- Failed runs are not retried automatically. The next night's run simply continues.
