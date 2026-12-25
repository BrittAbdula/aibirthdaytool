/** Read-only, bounded production aggregates. Never outputs greeting text, emails or user IDs. */
import fs from 'node:fs';
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ path: ['.env.local', '.env'], quiet: true });
const arg = name => process.argv.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3);
const start = new Date(arg('start'));
const end = new Date(arg('end'));
if (!Number.isFinite(+start) || !Number.isFinite(+end) || end <= start || end - start > 32 * 86400000) {
  throw new Error('Supply --start=ISO --end=ISO for a window of at most 32 days.');
}
const sql = neon(process.env.DATABASE_URL);
const schema = await sql`SELECT column_name FROM information_schema.columns
  WHERE table_name = 'ApiLog' AND column_name IN ('billingSource', 'cardsCharged', 'refundedAt', 'paidAccess', 'callbackToken')`;
if (schema.length !== 5) throw new Error('Production billing schema is not ready; do not deploy.');
const rows = await sql`
  WITH logs AS (
    SELECT a.*, CASE
      WHEN a."promptVersion" LIKE 'html%' OR a."userInputs"->>'outputFormat' = 'html' OR a."userInputs"->>'modelId' = 'Free_HTML' THEN 'html'
      WHEN a."userInputs"->>'outputFormat' IN ('svg','image','video') THEN a."userInputs"->>'outputFormat'
      WHEN a."userInputs"->>'modelId' LIKE '%SVG%' OR a."promptVersion" = 'svg' THEN 'svg'
      WHEN a."userInputs"->>'modelId' LIKE '%Image%' OR a."promptVersion" = 'image' THEN 'image'
      WHEN a."userInputs"->>'modelId' LIKE '%Video%' OR a."promptVersion" = 'video' THEN 'video'
      ELSE 'unknown' END AS format
    FROM "ApiLog" a WHERE a.timestamp >= ${start.toISOString()}::timestamp AND a.timestamp < ${end.toISOString()}::timestamp
  ), actions AS (
    SELECT COALESCE(e."originalCardId", u."cardId") AS original, u.action
    FROM "UserAction" u LEFT JOIN "EditedCard" e ON e.id = u."cardId"
    WHERE u.timestamp >= ${start.toISOString()}::timestamp AND u.timestamp < ${end.toISOString()}::timestamp
  ), signals AS (
    SELECT original,
      bool_or(action = 'send') AS shared,
      bool_or(action = 'recipient_view') AS viewed,
      bool_or(action = 'interactive_ready') AS ready,
      bool_or(action = 'interactive_reveal') AS revealed,
      bool_or(action = 'interactive_replay') AS replayed,
      bool_or(action = 'interactive_contrast_repaired') AS contrast_repaired,
      bool_or(action = 'interactive_layout_repaired') AS layout_repaired,
      bool_or(action = 'recipient_create_click') AS create_clicked
    FROM actions GROUP BY original
  )
  SELECT l.format, CASE WHEN grouping(l."promptVersion") = 1 THEN 'all-models' ELSE l."promptVersion" END AS model,
    count(*)::int AS attempts,
    count(DISTINCT l."userId")::int AS creators,
    count(*) FILTER (WHERE l.status = 'completed')::int AS completed,
    count(*) FILTER (WHERE l.status IN ('failed','error') OR l."isError")::int AS failed,
    count(*) FILTER (WHERE l.status IN ('pending','processing'))::int AS in_flight,
    count(*) FILTER (WHERE l.status IN ('pending','processing') AND l.timestamp < now() - interval '15 minutes')::int AS stale_15m,
    count(*) FILTER (WHERE l."refundedAt" IS NOT NULL)::int AS refunded,
    count(*) FILTER (WHERE l.status = 'failed' AND l."billingSource" IS NOT NULL AND l."refundedAt" IS NULL)::int AS failed_without_refund,
    round((avg(l.duration) FILTER (WHERE l.format IN ('html','svg') AND l.status = 'completed' AND l.duration > 0) / 1000)::numeric, 1) AS average_seconds,
    round(((percentile_cont(.95) WITHIN GROUP (ORDER BY l.duration) FILTER (WHERE l.format IN ('html','svg') AND l.status = 'completed' AND l.duration > 0)) / 1000)::numeric, 1) AS p95_seconds,
    count(*) FILTER (WHERE EXISTS (SELECT 1 FROM "EditedCard" e WHERE e."originalCardId" = l."cardId" AND NOT e.deleted
      AND e."createdAt" >= ${start.toISOString()}::timestamp AND e."createdAt" < ${end.toISOString()}::timestamp))::int AS saved_cards,
    count(*) FILTER (WHERE s.shared)::int AS shared_cards,
    count(*) FILTER (WHERE s.viewed)::int AS viewed_cards,
    count(*) FILTER (WHERE s.ready)::int AS interactive_ready_cards,
    count(*) FILTER (WHERE s.revealed)::int AS revealed_cards,
    count(*) FILTER (WHERE s.replayed)::int AS replayed_cards,
    count(*) FILTER (WHERE s.contrast_repaired)::int AS contrast_repaired_cards,
    count(*) FILTER (WHERE s.layout_repaired)::int AS layout_repaired_cards,
    count(*) FILTER (WHERE s.create_clicked)::int AS recipient_create_clicked_cards
  FROM logs l LEFT JOIN signals s ON s.original = l."cardId"
  GROUP BY GROUPING SETS ((l.format), (l.format, l."promptVersion")) ORDER BY l.format, attempts DESC
`;
const sampleEvents = await sql`
  SELECT "eventType" AS event, source, metadata->>'sampleId' AS sample,
    count(*)::int AS events,
    count(DISTINCT metadata->>'cardId')::int AS completed_cards
  FROM "MonetizationEvent"
  WHERE "createdAt" >= ${start.toISOString()}::timestamp AND "createdAt" < ${end.toISOString()}::timestamp
    AND "eventType" IN ('interactive_sample_view','interactive_sample_try','interactive_sample_reveal',
      'interactive_sample_create','interactive_sample_generation_completed')
  GROUP BY 1,2,3 ORDER BY 2,3,1
`;
const report = {
  generatedAt: new Date().toISOString(), start: start.toISOString(), end: end.toISOString(), rows, sampleEvents,
  definitions: {
    cohort: 'Cards generated in [start,end); downstream actions and saves observed within that same window.',
    cards: 'Actions deduplicated by original card, including actions on edited versions. These are cards, not unique recipients.',
    rates: 'Completion/attempts; saves and shares/completed; reveals/interactive_ready; replays/reveals. Report counts with every rate; zero denominator is unavailable.',
    models: 'Use all-models rows for format totals and rates. Failures retain the reserved format as model; do not compare successful model rows without including those failures. Creator counts across formats may overlap.',
    duration: 'HTML and SVG only. Image/video duration currently measures provider submission, not end-to-end delivery, so their latency is unavailable.',
    quality: 'Repair signals mean the runtime corrected a design; they are not remaining contrast or layout failures. Font changes after the last interaction may be undercounted.',
    samples: 'Public-sample events are separate from recipient actions. Views/tries/reveals/creates count events, not unique visitors; returning to a sample can create another view. Completed cards are server-settled and deduplicated by cardId. Attribution follows the most recent sample Create your own click in the browser session; this is not an A/B conversion funnel.',
    limits: 'Self-selected formats, immature recent cards and sparse samples limit causal comparisons. No format-picker exposure tracking; adoption is share of generation attempts, not picker conversion.',
  },
};
if (arg('output')) fs.writeFileSync(arg('output'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
