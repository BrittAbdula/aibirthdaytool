-- Read-only. Seven days of links, each observed for 48 hours from creation.
-- A copy or WhatsApp click signals intent only. Anonymous viewers are distinguished by tab session.
WITH events AS (
  SELECT "eventType" AS event, "createdAt" AS at_time, "userId" AS actor,
         metadata->>'shareId' AS share_id, metadata->>'fromShareId' AS parent_id,
         metadata->>'entry' AS entry, metadata->>'sessionId' AS sid
  FROM "MonetizationEvent"
  WHERE "createdAt" >= (now() AT TIME ZONE 'UTC') - interval '9 days'
    AND "eventType" IN ('link_created','share_link_copied','whatsapp_clicked',
                        'recipient_opened','surprise_revealed','reply_completed')
), links AS (
  SELECT DISTINCT ON (share_id) share_id, at_time, entry, sid, parent_id, actor
  FROM events WHERE event = 'link_created' AND share_id IS NOT NULL
  ORDER BY share_id, at_time
), cohort AS (
  SELECT * FROM links WHERE at_time < (now() AT TIME ZONE 'UTC') - interval '48 hours'
), actions AS (
  SELECT c.share_id, c.entry, e.event, e.sid, e.at_time
  FROM cohort c JOIN events e USING (share_id)
  -- Saving precedes both requests, but the copy/WhatsApp event can reach the database first.
  WHERE e.at_time >= c.at_time - interval '1 minute' AND e.at_time < c.at_time + interval '48 hours'
    AND (e.event IN ('share_link_copied','whatsapp_clicked')
      OR (e.sid <> c.sid AND (c.actor IS NULL OR c.actor IS DISTINCT FROM e.actor)))
), followups AS (
  SELECT DISTINCT a.share_id, child.share_id AS child_id
  FROM actions a JOIN cohort c USING (share_id)
  JOIN links child ON child.parent_id = a.share_id AND child.sid = a.sid
  JOIN events opened ON opened.share_id = child.share_id AND opened.event = 'recipient_opened'
  WHERE a.event = 'recipient_opened' AND child.entry IN ('reply','remix')
    AND child.at_time >= a.at_time AND opened.at_time >= child.at_time
    AND opened.at_time < c.at_time + interval '48 hours'
    AND opened.sid <> child.sid AND (child.actor IS NULL OR child.actor IS DISTINCT FROM opened.actor)
)
SELECT c.entry, count(DISTINCT c.share_id) AS links_created,
       count(DISTINCT c.share_id) FILTER (WHERE a.event = 'share_link_copied') AS copied,
       count(DISTINCT c.share_id) FILTER (WHERE a.event = 'whatsapp_clicked') AS whatsapp_clicked,
       count(DISTINCT c.share_id) FILTER (WHERE a.event = 'recipient_opened') AS opened,
       count(DISTINCT c.share_id) FILTER (WHERE a.event = 'surprise_revealed') AS revealed,
       count(DISTINCT c.share_id) FILTER (WHERE a.event = 'reply_completed') AS preset_replies,
       count(DISTINCT f.child_id) AS followup_cards_opened,
       round(100.0 * count(DISTINCT f.child_id) /
         nullif(count(DISTINCT c.share_id) FILTER (WHERE a.event = 'recipient_opened'), 0), 1)
         AS followups_per_100_opened
FROM cohort c LEFT JOIN actions a USING (share_id) LEFT JOIN followups f USING (share_id)
GROUP BY c.entry ORDER BY links_created DESC;
