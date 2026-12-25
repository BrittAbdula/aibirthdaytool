/** Query existing provider tasks and persist their results; never purchases new generations. */
import process from 'node:process';

async function main() {
  if (!process.argv.includes('--apply')) {
    console.log('Set GENERATION_RECONCILE_ORIGIN and GENERATION_RECONCILE_SECRET, then run with --apply to settle existing tasks. No changes made.');
    return;
  }
  const origin = process.env.GENERATION_RECONCILE_ORIGIN;
  const secret = process.env.GENERATION_RECONCILE_SECRET;
  if (!origin || !secret) throw new Error('Missing reconciliation origin or secret');
  let cursor = 0;
  const totals: Record<string, number> = {};
  do {
    const url = new URL('/api/reconcile-generations/', origin);
    url.searchParams.set('after', String(cursor));
    const response = await fetch(url, {
      method: 'POST', headers: { authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(240000),
    });
    if (!response.ok) throw new Error(`Reconciliation HTTP ${response.status}; last cursor ${cursor}`);
    const data = await response.json() as { results: { status: string }[]; nextCursor: number | null };
    for (const result of data.results) totals[result.status] = (totals[result.status] || 0) + 1;
    console.log({ after: cursor, totals });
    if (data.nextCursor === null) break;
    if (!Number.isSafeInteger(data.nextCursor) || data.nextCursor <= cursor) throw new Error('Invalid reconciliation cursor');
    cursor = data.nextCursor;
  } while (true);
  console.log('Finished status recovery. Processing and retry_needed tasks remain eligible for the next run.', totals);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
