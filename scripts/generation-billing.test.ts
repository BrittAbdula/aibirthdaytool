import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import type { PrismaClient } from '@prisma/client';

async function main() {
  // Interpret PostgreSQL's timestamps without a time zone as UTC, as Prisma does.
  process.env.TZ = 'UTC';
  const db = new PGlite();
  // Existing columns, before the production migration. SQL writes under test are the real application queries.
  await db.exec(`
    SET TIME ZONE 'UTC';
    CREATE TABLE "User" (id text PRIMARY KEY, "packCredits" int NOT NULL DEFAULT 0, "updatedAt" timestamp DEFAULT now());
    CREATE TABLE "ApiUsage" (id serial PRIMARY KEY, "userId" text REFERENCES "User", date date,
      cards int DEFAULT 0, "adCards" int DEFAULT 0, count int DEFAULT 0, "updatedAt" timestamp DEFAULT now(), UNIQUE("userId",date));
    CREATE TABLE "ApiLog" (id serial PRIMARY KEY, "cardId" text UNIQUE, "userId" text REFERENCES "User", "cardType" text NOT NULL,
      "userInputs" jsonb, "promptVersion" text, "responseContent" text, "tokensUsed" int, duration int,
      status text DEFAULT 'pending', "isError" boolean DEFAULT false, "isPublic" boolean DEFAULT false,
      "taskId" text UNIQUE, "errorMessage" text, "r2Url" text, timestamp timestamp DEFAULT now());
    CREATE TABLE "Purchase" ("userId" text, status text, "stripeLivemode" boolean, "createdAt" timestamp);
    CREATE TABLE "Subscription" ("userId" text, status text, "stripePriceId" text, "createdAt" timestamp);
    CREATE TABLE "EditedCard" (id text, "userId" text, "originalCardId" text);
    INSERT INTO "User" (id) VALUES ('existing'), ('failed-only'), ('new'), ('pack'), ('ad'), ('rollback'), ('sub');
    INSERT INTO "ApiLog" ("cardId", "userId", "cardType", status) VALUES
      ('historical', 'existing', 'birthday', 'processing'), ('failure', 'failed-only', 'birthday', 'failed');
  `);
  await db.exec(readFileSync('prisma/migrations/20260928000000_generation_billing/migration.sql', 'utf8'));
  await db.exec(readFileSync('prisma/migrations/20261118000000_model_call_usage/migration.sql', 'utf8'));
  await db.exec(readFileSync('prisma/migrations/20261118010000_free_model_experiment/migration.sql', 'utf8'));
  await db.exec(readFileSync('prisma/migrations/20261129000000_free_model_experiment_v2/migration.sql', 'utf8'));
  async function one(sql: string, values: unknown[] = []) { return (await db.query<any>(sql, values)).rows[0] || null; }
  assert.equal((await one(`SELECT "freeTrialUsed" FROM "User" WHERE id='existing'`)).freeTrialUsed, 1);
  assert.equal((await one(`SELECT "freeTrialUsed" FROM "User" WHERE id='failed-only'`)).freeTrialUsed, 0);
  function queryArgs(first: any, values: unknown[]) {
    return Array.isArray(first) ? { text: first.map((part, index) => part + (index < values.length ? `$${index + 1}` : '')).join(''), values }
      : { text: first.text, values: first.values };
  }
  const calls: import('@prisma/client').Prisma.ModelCallUsageCreateInput[] = [];
  const fake = {
    modelCallUsage: {
      create: async ({ data }: any) => { calls.push(data); },
      updateMany: async ({ where, data }: any) => {
        const call = calls.find(row => row.taskId === where.taskId);
        if (call) Object.assign(call, data);
      },
    },
    $queryRaw: async (first: any, ...values: unknown[]) => { const q = queryArgs(first, values); return (await db.query(q.text, q.values.map((value: unknown) => value instanceof Date ? value.toISOString() : value))).rows; },
    $executeRaw: async (first: any, ...values: unknown[]) => { const q = queryArgs(first, values); return (await db.query(q.text, q.values.map((value: unknown) => value instanceof Date ? value.toISOString() : value))).affectedRows || 0; },
    user: { findUnique: async ({ where }: any) => {
      const user = await one('SELECT * FROM "User" WHERE id=$1', [where.id]);
      if (user) user.subscription = await one('SELECT * FROM "Subscription" WHERE "userId"=$1', [where.id]);
      return user;
    } },
    apiUsage: { findUnique: async ({ where }: any) => one('SELECT * FROM "ApiUsage" WHERE "userId"=$1 AND date=$2::date', [where.userId_date.userId, where.userId_date.date]) },
    apiLog: {
      findUnique: async ({ where }: any) => one('SELECT * FROM "ApiLog" WHERE "cardId"=$1', [where.cardId]),
      findUniqueOrThrow: async ({ where }: any) => { const row = await one('SELECT * FROM "ApiLog" WHERE "cardId"=$1', [where.cardId]); if (!row) throw Error('Not found'); return row; },
    },
    editedCard: { findUnique: async ({ where }: any) => {
      const edited = await one('SELECT * FROM "EditedCard" WHERE id=$1', [where.id]);
      if (edited) edited.originalCard = await one('SELECT * FROM "ApiLog" WHERE "cardId"=$1', [edited.originalCardId]);
      return edited;
    } },
  };
  // No updateMany/transaction implementation: billing must work with a single-statement HTTP adapter.
  (global as unknown as { prisma: PrismaClient }).prisma = fake as unknown as PrismaClient;
  const { reserveGeneration, updateGeneration } = await import('../src/lib/generation-billing');
  const { startAdReward, finishAdReward } = await import('../src/lib/ad-reward');
  const { getEntitlements } = await import('../src/lib/pricing/entitlements');
  const { hasPaidCardAccess } = await import('../src/lib/card-entitlements');
  const input = (userId: string, cardId: string, cost = 1) => ({ userId, cardId, cost, cardType: 'birthday', format: 'image', inputs: {}, legacyCredits: 6, callbackToken: 'test-token' });

  const { meteredModelFetch } = await import('../src/lib/model-call-usage');
  const { requestKieStructured } = await import('../src/lib/kie-svg');
  let attempted = 0;
  const fetchImpl = meteredModelFetch('metered', 'html', async () => {
    const rejected = ++attempted === 1;
    return Response.json({
      usage: { input_tokens: 11, output_tokens: 3 }, credits_consumed: 0.2,
      output: [{ type: 'message', content: [{ type: 'output_text', text: rejected ? 'invalid' : 'valid' }] }],
    });
  });
  await requestKieStructured({ model: 'gpt-6-luna', systemPrompt: 'test', userPrompt: 'test', apiKey: 'test' }, text => {
    if (text === 'invalid') throw Error('Rejected output');
    return text;
  }, fetchImpl);
  assert.deepEqual(calls.map(row => [row.attempt, row.model, row.totalTokens, row.credits]), [
    [1, 'gpt-6-luna', 14, 0.2], [2, 'grok-4-7', 14, 0.2],
  ]);
  const limited = meteredModelFetch('limited', 'svg', async () => Response.json({
    error: { message: 'group capacity exhausted' },
  }, { status: 429, headers: { 'Retry-After': '20' } }));
  await limited('https://example.test', { body: JSON.stringify({ model: 'gpt-6-luna' }) });
  assert.equal(calls[2].credits, undefined);
  assert.equal(calls[2].retryAfter, '20');
  assert.equal(calls[2].providerMessage, 'group capacity exhausted');

  // Simultaneous requests can reserve only one lifetime trial.
  const trials = await Promise.all([reserveGeneration({ ...input('new', 'trial1'), inputs: { isPublic: true } }), reserveGeneration(input('new', 'trial2'))]);
  assert.equal(trials.filter(Boolean).length, 1);
  assert.equal((await getEntitlements('new')).quota.totalRemaining, 0);
  const trial = await db.query(`SELECT "isPublic", "userInputs"->>'isPublic' AS setting FROM "ApiLog" WHERE "cardId" = 'trial1'`);
  assert.deepEqual(trial.rows[0], { isPublic: false, setting: 'false' });
  assert.equal(await reserveGeneration(input('new', 'trial3')), null);
  const trialId = trials[0] ? 'trial1' : 'trial2';
  await Promise.all([updateGeneration(trialId, { status: 'failed', isError: true, errorMessage: 'provider failure' }), updateGeneration(trialId, { status: 'failed', isError: true, errorMessage: 'provider failure' })]);
  assert.deepEqual(await one('SELECT "isError", "errorMessage" FROM "ApiLog" WHERE "cardId"=$1', [trialId]),
    { isError: true, errorMessage: 'provider failure' });
  assert.equal((await getEntitlements('new')).quota.trialRemaining, 1, 'Exactly one refund');
  assert.ok(await reserveGeneration(input('new', 'trial-retry')));
  await updateGeneration('trial-retry', { status: 'completed', r2Url: 'https://example.test/card.png' });
  await updateGeneration('trial-retry', { status: 'failed' });
  assert.equal((await getEntitlements('new')).quota.trialRemaining, 0, 'A late failure cannot refund a completed card');

  await db.exec(`UPDATE "User" SET "packCredits"=1 WHERE id='pack';`);
  const pack = await reserveGeneration(input('pack', 'paid-last'));
  assert.equal(pack?.source, 'pack', 'Purchased credits are consumed before the trial');
  assert.equal((await getEntitlements('pack')).quota.packRemaining, 0);
  assert.equal(await hasPaidCardAccess('pack', 'paid-last'), true, 'Paid download survives empty pack');
  assert.equal(await hasPaidCardAccess('new', 'paid-last'), false, 'Another user cannot inherit paid status');
  await db.exec(`INSERT INTO "EditedCard" VALUES ('edited-paid', 'pack', 'paid-last');`);
  assert.equal(await hasPaidCardAccess('pack', 'edited-paid'), true);
  await db.exec(`UPDATE "ApiLog" SET "usageDate" = "usageDate" - 1 WHERE "cardId"='paid-last'; UPDATE "ApiUsage" SET date=date-1 WHERE "userId"='pack';`);
  await Promise.all([updateGeneration('paid-last', { status: 'failed' }), updateGeneration('paid-last', { status: 'failed' })]);
  assert.equal((await getEntitlements('pack')).quota.packRemaining, 1);
  assert.equal((await one(`SELECT count FROM "ApiUsage" WHERE "userId"='pack'`)).count, 0, 'Refund uses original UTC usage date');

  await db.exec(`UPDATE "User" SET "packCredits"=1 WHERE id='rollback'`);
  await assert.rejects(reserveGeneration(input('rollback', 'historical')), /unique|duplicate/i);
  assert.equal((await getEntitlements('rollback')).quota.packRemaining, 1, 'Log insert failure rolls back debit');
  await db.exec(`UPDATE "User" SET "freeTrialUsed"=1 WHERE id='ad'`);
  assert.equal(await finishAdReward('ad', 'forged'), false);
  const nonce = await startAdReward('ad');
  assert.ok(nonce);
  assert.equal(await finishAdReward('ad', nonce!), false, 'Cannot claim immediately after starting');
  assert.equal((await getEntitlements('ad')).quota.adCardsEarnedToday, 0);
  // Advance this session's age without a wall-clock sleep. The real application SQL is still under test.
  await db.exec(`UPDATE "ApiUsage" SET "rewardExpiresAt"=now()+interval '10 minutes'-interval '2 seconds' WHERE "userId"='ad'`);
  assert.equal(await finishAdReward('ad', nonce!), false, 'Two seconds is not enough');
  await db.exec(`UPDATE "ApiUsage" SET "rewardExpiresAt"=now()+interval '10 minutes'-interval '3 seconds' WHERE "userId"='ad'`);
  assert.deepEqual(await Promise.all([finishAdReward('ad', nonce!), finishAdReward('ad', nonce!)]), ['granted', 'already_claimed']);
  assert.equal((await getEntitlements('ad')).quota.adCardsEarnedToday, 1, 'Duplicate completion grants only once');
  assert.equal(await finishAdReward('new', nonce!), false, 'Reward is bound to account');
  const ads = await Promise.all([reserveGeneration(input('ad', 'ad1')), reserveGeneration(input('ad', 'ad2'))]);
  assert.equal(ads.filter(Boolean).length, 1);
  const adId = ads[0] ? 'ad1' : 'ad2';
  await db.exec(`UPDATE "ApiLog" SET "usageDate"="usageDate"-1 WHERE "cardId"='${adId}'; UPDATE "ApiUsage" SET date=date-1 WHERE "userId"='ad'`);
  await updateGeneration(adId, { status: 'failed' });
  assert.equal((await one(`SELECT "adCardsSpent" FROM "ApiUsage" WHERE "userId"='ad'`)).adCardsSpent, 0);
  assert.equal((await getEntitlements('ad')).quota.adRemaining, 0, 'Yesterday reward does not renew at midnight');
  const expired = await startAdReward('ad');
  await db.exec(`UPDATE "ApiUsage" SET "rewardExpiresAt"=now()-interval '1 second' WHERE "userId"='ad'`);
  assert.equal(await finishAdReward('ad', expired!), false);
  await db.exec(`UPDATE "ApiUsage" SET "adCards"=5,"adCardsSpent"=5 WHERE "userId"='ad'`);
  assert.equal(await startAdReward('ad'), null, 'Daily cap enforced on the server');
  await db.exec(`INSERT INTO "Subscription" VALUES ('sub', 'active', 'legacy', now());`);
  assert.equal((await reserveGeneration(input('sub', 'subvideo', 5)))?.source, 'subscription');
  assert.equal(await hasPaidCardAccess('sub', 'subvideo'), true);
  await db.exec(`UPDATE "Subscription" SET status='canceled' WHERE "userId"='sub'`);
  assert.equal(await hasPaidCardAccess('sub', 'subvideo'), true, 'Existing paid card stays clean after subscription ends');
  // Provider completion -> durable DB result; storage outage and duplicate callbacks stay safe.
  const storagePath = require.resolve('../src/lib/r2');
  let storageAvailable = false;
  let storageError = 'Simulated storage outage';
  require.cache[storagePath] = { exports: {
    uploadGeneratedImageToR2: async () => {
      if (!storageAvailable) throw new Error(storageError);
      return 'https://store.celeprime.com/images/generated/task-success.jpg';
    },
    uploadVideoToR2: async () => { throw new Error('Simulated storage outage'); },
  } } as NodeModule;
  const { syncGeneration } = await import('../src/lib/sync-generation');
  const { GPT_IMAGE_2_MODEL } = await import('../src/lib/gpt-image-2');
  process.env.KIE_API_KEY = 'test-only';
  const originalFetch = global.fetch;
  let state = 'success';
  global.fetch = async () => new Response(JSON.stringify({ code: 200, data: {
    state, resultJson: JSON.stringify({ resultUrls: ['https://example.test/delivered.png'] }), creditsConsumed: 3,
  } }));
  await db.exec(`UPDATE "User" SET "packCredits"=2 WHERE id='rollback'`);
  await reserveGeneration(input('rollback', 'provider-success'));
  const submitJob = meteredModelFetch('provider-success', 'image', async () => Response.json({
    code: 200, data: { taskId: 'task-success' },
  }));
  await submitJob('https://example.test', { body: JSON.stringify({ model: GPT_IMAGE_2_MODEL }) });
  await updateGeneration('provider-success', { status: 'processing', taskId: 'task-success', promptVersion: GPT_IMAGE_2_MODEL });
  const delivered = await Promise.all([syncGeneration('provider-success'), syncGeneration('provider-success')]);
  assert.equal(delivered[0].status, 'completed');
  assert.deepEqual(calls.filter(row => row.taskId === 'task-success').map(row => [row.outcome, row.credits]), [['completed', 3]]);
  assert.equal(delivered[1].r2Url, 'https://example.test/delivered.png');
  assert.equal((await getEntitlements('rollback')).quota.packRemaining, 1);
  await db.exec(`UPDATE "ApiLog" SET "r2Url"='https://tempfile.aiquickdraw.com/delivered.jpg' WHERE "cardId"='provider-success'`);
  await assert.rejects(syncGeneration('provider-success'), /Simulated storage outage/);
  assert.equal((await one(`SELECT status FROM "ApiLog" WHERE "cardId"='provider-success'`)).status, 'completed');
  storageAvailable = true;
  global.fetch = async () => { throw new Error('Completed image must not query the provider again'); };
  const rehosted = await syncGeneration('provider-success');
  assert.equal(rehosted.r2Url, 'https://store.celeprime.com/images/generated/task-success.jpg');
  assert.equal(rehosted.paidAccess, true);
  assert.equal((await getEntitlements('rollback')).quota.packRemaining, 1, 'Storage repair does not bill again');
  await reserveGeneration(input('rollback', 'provider-failure'));
  await updateGeneration('provider-failure', { status: 'processing', taskId: 'task-failure', promptVersion: GPT_IMAGE_2_MODEL });
  global.fetch = async () => { throw new Error('Temporary provider outage'); };
  await assert.rejects(syncGeneration('provider-failure'), /Temporary provider outage/);
  assert.equal((await one(`SELECT status FROM "ApiLog" WHERE "cardId"='provider-failure'`)).status, 'processing');
  global.fetch = async () => new Response(JSON.stringify({ code: 200, data: { state: 'fail', failMsg: 'Generation failed' } }));
  const failed = await Promise.all([syncGeneration('provider-failure'), syncGeneration('provider-failure')]);
  assert.equal(failed[0].status, 'failed');
  assert.equal((await getEntitlements('rollback')).quota.packRemaining, 1);
  storageAvailable = false;
  storageError = 'Image download failed: 404';
  await db.exec(`INSERT INTO "ApiLog" ("cardId", "userId", "cardType", status, "r2Url", timestamp)
    VALUES ('expired-legacy', 'existing', 'birthday', 'completed', 'https://tempfile.aiquickdraw.com/expired.jpg', now()-interval '2 days')`);
  assert.equal((await syncGeneration('expired-legacy')).status, 'failed');
  assert.equal((await getEntitlements('existing')).quota.trialRemaining, 0, 'Unknown historical charges are not refunded');
  await reserveGeneration(input('rollback', 'expired-paid'));
  await updateGeneration('expired-paid', { status: 'processing', taskId: 'task-expired', promptVersion: GPT_IMAGE_2_MODEL });
  await db.exec(`UPDATE "ApiLog" SET timestamp=now()-interval '2 days' WHERE "cardId"='expired-paid'`);
  global.fetch = async () => new Response(JSON.stringify({ code: 200, data: {
    state: 'success', resultJson: JSON.stringify({ resultUrls: ['https://tempfile.aiquickdraw.com/expired.jpg'] }),
  } }));
  assert.equal((await syncGeneration('expired-paid')).status, 'failed');
  assert.equal((await getEntitlements('rollback')).quota.packRemaining, 1, 'Known expired charge is refunded once');
  await db.exec(`
    UPDATE "User" SET "freeTrialUsed"=1 WHERE id IN ('failed-only', 'rollback');
    UPDATE "ApiLog" SET "errorMessage"='The provider no longer has this generated image. Please create a new card.' WHERE "cardId"='failure';
    INSERT INTO "ApiLog" ("cardId", "userId", "cardType", status, "errorMessage") VALUES
      ('pack-expired-legacy', 'rollback', 'birthday', 'failed', 'The provider no longer has this generated image. Please create a new card.');
  `);
  await db.exec(readFileSync('docs/audits/2026-09-28/restore-failed-trials.sql', 'utf8'));
  assert.equal((await getEntitlements('failed-only')).quota.trialRemaining, 1, 'Failed-only free account regains its undelivered trial');
  assert.equal((await getEntitlements('existing')).quota.trialRemaining, 0, 'An in-flight card prevents trial restoration');
  assert.equal((await getEntitlements('new')).quota.trialRemaining, 0, 'A delivered card prevents trial restoration');
  assert.equal((await getEntitlements('rollback')).quota.trialRemaining, 0, 'Pack account is not changed by free-trial repair');
  await db.exec(`
    INSERT INTO "User" (id,"freeTrialUsed") VALUES ('abandoned',1);
    INSERT INTO "ApiLog" ("cardId","userId","cardType","promptVersion",status,timestamp) VALUES
      ('abandoned-svg','abandoned','birthday','svg','pending','2026-02-01'),
      ('saved-svg','existing','birthday','svg','pending','2026-02-01'),
      ('live-svg','existing','birthday','svg','pending',now());
    UPDATE "ApiLog" SET "r2Url"='https://example.test/saved.svg' WHERE "cardId"='saved-svg';
  `);
  await db.exec(readFileSync('docs/audits/2026-09-28/close-abandoned-svg.sql', 'utf8'));
  assert.equal((await one(`SELECT status FROM "ApiLog" WHERE "cardId"='abandoned-svg'`)).status, 'failed');
  assert.equal((await one(`SELECT status FROM "ApiLog" WHERE "cardId"='saved-svg'`)).status, 'pending', 'Saved results are preserved');
  assert.equal((await one(`SELECT status FROM "ApiLog" WHERE "cardId"='live-svg'`)).status, 'pending', 'Recent requests are preserved');
  await db.exec(readFileSync('docs/audits/2026-09-28/restore-failed-trials.sql', 'utf8'));
  assert.equal((await getEntitlements('abandoned')).quota.trialRemaining, 1);
  // HTML shares SVG's standard reservation, settlement, and exactly-once refund.
  await db.exec(`INSERT INTO "User" (id, "packCredits") VALUES ('interactive', 2);`);
  const htmlInput = { ...input('interactive', 'html-failed'), format: 'html', legacyCredits: 2 };
  assert.ok(await reserveGeneration(htmlInput));
  assert.equal((await getEntitlements('interactive')).quota.packRemaining, 1);
  await Promise.all([updateGeneration('html-failed', { status: 'failed' }), updateGeneration('html-failed', { status: 'failed' })]);
  assert.equal((await getEntitlements('interactive')).quota.packRemaining, 2);
  assert.ok(await reserveGeneration({ ...htmlInput, cardId: 'html-delivered' }));
  await updateGeneration('html-delivered', { status: 'completed', r2Url: '/api/interactive-cards/html-delivered', responseContent: '{"kind":"mewtru-interactive-v1"}', promptVersion: 'html-v1:gpt-6-luna' });
  await updateGeneration('html-delivered', { status: 'failed' });
  assert.equal((await getEntitlements('interactive')).quota.packRemaining, 1);
  const deliveredHtml = await one(`SELECT * FROM "ApiLog" WHERE "cardId"='html-delivered'`);
  assert.equal(deliveredHtml.cardsCharged, 1);
  assert.equal(deliveredHtml.legacyCharged, 2);
  assert.equal(deliveredHtml.responseContent, '{"kind":"mewtru-interactive-v1"}');
  const { claimGeneration } = await import('../src/lib/generation-jobs');
  await db.exec(`INSERT INTO "User" (id, "packCredits") VALUES ('jobs', 3)`);
  await reserveGeneration({ ...input('jobs', 'queue-job'), format: 'html' });
  assert.deepEqual(await Promise.all([claimGeneration('queue-job'), claimGeneration('queue-job')]), [true, false]);
  await db.exec(`UPDATE "ApiLog" SET timestamp=now()-interval '11 minutes' WHERE "cardId"='queue-job'`);
  assert.equal((await updateGeneration('queue-job', { status: 'completed', responseContent: 'late result' })).length, 0);
  await Promise.all([syncGeneration('queue-job'), syncGeneration('queue-job')]);
  assert.equal((await getEntitlements('jobs')).quota.packRemaining, 3);
  assert.equal((await updateGeneration('queue-job', { status: 'completed' })).length, 0, 'Late success cannot revive refunded card');
  await reserveGeneration({ ...input('jobs', 'saved-job'), format: 'svg' });
  await db.exec(`UPDATE "ApiLog" SET timestamp=now()-interval '1 day', "r2Url"='https://example.test/saved.svg' WHERE "cardId"='saved-job'`);
  await syncGeneration('saved-job');
  assert.equal((await one(`SELECT status FROM "ApiLog" WHERE "cardId"='saved-job'`)).status, 'completed');
  assert.equal((await getEntitlements('jobs')).quota.packRemaining, 2, 'Recovery preserves delivered cards');
  await db.exec(`INSERT INTO "User" (id) VALUES ('free-assignment')`);
  const freeInput = { ...input('free-assignment', 'free-assignment-1'), format: 'html' };
  await reserveGeneration(freeInput);
  const assigned = await one('SELECT "freeModelV1", "freeModelV2" FROM "ApiLog" WHERE "cardId"=$1', [freeInput.cardId]);
  const { freeExperimentModel } = await import('../src/lib/svg-models');
  assert.equal(assigned.freeModelV1, null);
  assert.equal(assigned.freeModelV2, await freeExperimentModel(freeInput.userId));
  assert.equal((await one('SELECT "freeModelV2" FROM "ApiLog" WHERE "cardId"=$1', ['html-delivered'])).freeModelV2, null);
  // Transition queued V1 jobs atomically with claiming; completed V1 rows remain historical.
  for (const oldModel of ['deepseek-v4-1-flash', 'gpt-6-2-sol', 'gemini-4-hydrogen-openai']) {
    await db.query(`INSERT INTO "ApiLog" ("cardId","userId","cardType","freeModelV1",status,"promptVersion")
      VALUES ($1,'free-assignment','birthday',$1,'pending','html')`, [oldModel]);
    assert.equal(await claimGeneration(oldModel), true);
    const row = await one('SELECT "freeModelV1", "freeModelV2" FROM "ApiLog" WHERE "cardId"=$1', [oldModel]);
    assert.equal(row.freeModelV1, oldModel);
    assert.equal(row.freeModelV2, oldModel === 'deepseek-v4-1-flash' ? 'gpt-6-2-sol' : oldModel);
  }
  // Payments and outcomes are attributed to the original assignment, including failed and fallback cards.
  await db.exec(`
    ALTER TABLE "Purchase" ADD COLUMN "amountCents" int;
    ALTER TABLE "EditedCard" ADD COLUMN deleted boolean DEFAULT false, ADD COLUMN "isPublic" boolean DEFAULT true, ADD COLUMN "createdAt" timestamp DEFAULT now();
    ALTER TABLE "Subscription" ADD COLUMN "stripeSubscriptionId" text;
    CREATE TABLE "StripeLog" ("stripeSubscriptionId" text, "userId" text, "createdAt" timestamp, "rawData" jsonb, "stripeLivemode" boolean, "eventType" text, amount int);
    INSERT INTO "User" (id) VALUES ('a1'), ('a2'), ('a3'), ('a4');
    INSERT INTO "ApiLog" ("cardId","userId","cardType","freeModelV1",timestamp,status,"promptVersion") VALUES
      ('a1-original','a1','birthday','test-arm','2025-01-01','completed','html-v2:test-arm'),
      ('a1-repeat','a1','birthday','test-arm','2025-01-02','completed','grok-4-7'),
      ('a2-original','a2','birthday','test-arm','2025-01-01','failed','svg'),
      ('a3-original','a3','birthday','test-arm','2025-01-01','completed','test-arm'),
      ('a4-original','a4','birthday','test-arm','2025-01-02','failed','html');
    INSERT INTO "Purchase" ("userId",status,"stripeLivemode","amountCents","createdAt") VALUES
      ('a1','completed',true,100,'2025-01-05'), ('a2','completed',false,100,'2025-01-03'),
      ('a3','completed',true,100,'2024-12-29'), ('a4','completed',true,100,'2025-01-10');
    INSERT INTO "StripeLog" ("userId","createdAt","rawData","stripeLivemode","eventType",amount) VALUES ('a1','2025-01-06','{}',true,'invoice.payment_succeeded',100),
      ('a2','2025-01-03','{}',true,'invoice.payment_succeeded',200);
  `);
  const { getFreeModelStats } = await import('../src/lib/free-model-stats');
  const [arm] = await getFreeModelStats('2025-01-01', '2025-01-02');
  assert.deepEqual([arm.users, arm.cards, arm.settled, arm.primaryDelivered, arm.delivered, arm.eligible, arm.paid],
    [4, 5, 5, 2, 3, 3, 2]);
  const [later] = await getFreeModelStats('2025-01-02', '2025-01-02');
  assert.equal(later.users, 1, 'A repeat card cannot re-enrol its creator');
  await db.exec(`INSERT INTO "ApiLog" ("cardId","userId","cardType","freeModelV1","freeModelV2",timestamp,status,"promptVersion")
    VALUES ('a1-carryover','a1','birthday','test-arm','gpt-6-2-sol','2025-01-02','completed','gpt-6-2-sol'),
           ('a1-phase2','a1','birthday',null,'gpt-6-2-sol','2025-01-02','completed','grok-4-7')`);
  const phases = await getFreeModelStats('2025-01-01', '2025-01-02');
  const firstPhase = phases.find(row => row.phase === 'v1')!;
  const secondPhase = phases.find(row => row.phase === 'v2')!;
  assert.equal(firstPhase.cards, 5, 'A carried-over queued job counts only towards its execution phase');
  assert.deepEqual([secondPhase.users, secondPhase.cards, secondPhase.primaryDelivered, secondPhase.delivered], [1, 2, 1, 2]);
  global.fetch = originalFetch;
  await db.close();
  console.log('PostgreSQL billing integration passed: migration, concurrent reservation, rollback, cross-day refunds, paid cards, ad replay/expiry/cap');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
