import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { nanoid } from 'nanoid';
import { getModelConfig } from '@/lib/model-config';
import { stylePresets } from '@/lib/style-presets';
import { getEntitlements } from '@/lib/pricing/entitlements';
import { reserveGeneration, updateGeneration } from '@/lib/generation-billing';
import { getCardCost, type CardFormat } from '@/lib/pricing/quota';
import { prisma } from '@/lib/prisma';
import { claimGeneration, enqueueGeneration, generationRequestId } from '@/lib/generation-jobs';
import { runGeneration } from '@/lib/run-generation';

// 增加超时限制到最大值
export const maxDuration = 300; // Allow the primary SVG request and fallback to finish.

// 使用边缘运行时，提高性能
// export const runtime = 'edge';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = session.user.id;

    // const userId = 'cm56ic66y000110jijyw2ir8r';
    const requestData = await request.json();
    const {
      requestId,
      modificationFeedback,
      previousCardId,
      modelId = 'Free_SVG', // Default to Free_SVG if not specified
      referenceImageUrls,
      styleId,
      outputFormat,
      ...defaultFields
    } = requestData;

    if (!defaultFields.cardType) {
      return NextResponse.json({ error: 'Missing required field: cardType' }, { status: 400 });
    }

    if (modelId === 'gpt-image-2') {
      return NextResponse.json({
        error: 'legacy_model_disabled',
        message: 'The legacy gpt-image-2 path is disabled. Please use the current Image model or Animated SVG.'
      }, { status: 410 });
    }

    // 检查是否是修改请求
    const isModification = modificationFeedback && previousCardId;

    // 从modelId解析模型配置
    const modelConfig = getModelConfig(modelId);
    if (!modelConfig) {
      return NextResponse.json({ error: 'Invalid model ID' }, { status: 400 });
    }

    if (outputFormat && !['svg', 'html', 'image', 'video'].includes(outputFormat)) {
      return NextResponse.json({ error: 'Invalid output format' }, { status: 400 });
    }
    const format = (outputFormat as CardFormat) || modelConfig.format;
    if (['exact', 'polish'].includes(requestData.writingMode) && (format !== 'html' ||
        typeof requestData.message !== 'string' || !requestData.message.trim() || requestData.message.length > 3000)) {
      return NextResponse.json({ error: 'Choose Interactive and provide up to 3,000 characters.' }, { status: 400 });
    }
    const svgBillingModelConfig = getModelConfig('Free_SVG') || modelConfig;
    const billingModelConfig = format === 'svg' || format === 'html' ? svgBillingModelConfig : modelConfig;
    const modelTier = format === 'svg' || format === 'html' ? 'Free' : modelConfig.tier;

    if (format === 'video' && modelConfig.format !== 'video') {
      return NextResponse.json({ error: 'Invalid video model' }, { status: 400 });
    }

    if (requestId !== undefined && (typeof requestId !== 'string' || !/^[a-zA-Z0-9-]{16,80}$/.test(requestId))) {
      return NextResponse.json({ error: 'Invalid request ID' }, { status: 400 });
    }
    const cardId = requestId ? await generationRequestId(userId, requestId) : nanoid(10);
    const existing = await prisma.apiLog.findUnique({ where: { cardId }, select: { cardId: true } });
    if (existing) return NextResponse.json(existing);

    const entitlements = await getEntitlements(userId);

    if (format === 'video' && !entitlements.canUseVideo) {
      return NextResponse.json({
        error: 'premium_required',
        intent: 'video',
        message: 'Video cards need a card pack or a subscription.'
      }, { status: 403 });
    }

    const stylePreset = styleId ? stylePresets.find(p => p.id === styleId) : undefined;
    const styleCost = format === 'image' ? (stylePreset?.cost ?? 0) : 0;

    if (styleCost > 0 && !entitlements.canUsePremiumStyles) {
      return NextResponse.json({
        error: 'premium_required',
        intent: 'premium_style',
        message: 'This style needs a card pack or a subscription.'
      }, { status: 403 });
    }

    // One generation costs one card; a video costs five, because it costs us an
    // order of magnitude more to produce.
    const cardCost = getCardCost(format);

    // The pre-refactor credit value, recorded for the admin usage chart only.
    const legacyCredits = format === 'image' && Array.isArray(referenceImageUrls) && referenceImageUrls.length > 0
      ? 6
      : (format === 'image' ? 6 : billingModelConfig.credits) + styleCost;

    const callbackToken = crypto.randomUUID();
    let consumption;
    try { consumption = await reserveGeneration({
      userId, cardId, cardType: defaultFields.cardType, format, inputs: requestData,
      cost: cardCost, legacyCredits, callbackToken,
    }); } catch (error) {
      const duplicate = await prisma.apiLog.findUnique({ where: { cardId }, select: { cardId: true } });
      if (duplicate) return NextResponse.json(duplicate);
      throw error;
    }

    if (!consumption) {
      const duplicate = await prisma.apiLog.findUnique({ where: { cardId }, select: { cardId: true } });
      if (duplicate) return NextResponse.json(duplicate);
      const { quota } = entitlements;
      return NextResponse.json({
        error: 'rate_limit',
        intent: 'daily_limit',
        cardsRequired: cardCost,
        cardsRemaining: quota.totalRemaining,
        canEarnAdReward: quota.adCardsAvailableToEarn > 0,
        // The cost comes out of one balance, so quoting the combined total here
        // would read as "you have 6, this costs 5" right after a refusal.
        message: cardCost > 1
          ? `A video takes ${cardCost} cards from a single balance, and your pack has ${quota.packRemaining}. Add a pack to continue.`
          : "Your free trial is used. Watch an ad for one more card, or buy a card pack."
      }, { status: 429 });
    }


    if ((format === 'video' || styleCost > 0) && !consumption.paidAccess) {
      await updateGeneration(cardId, { status: 'failed', errorMessage: 'Paid credits are no longer available' });
      return NextResponse.json({ error: 'premium_required', intent: format === 'video' ? 'video' : 'premium_style' }, { status: 403 });
    }
    // Animated jobs outlive the browser request. Only the queue consumer claims them.
    if (format === 'html' || format === 'svg') {
      try {
        await enqueueGeneration(cardId);
      } catch {
        // A send can succeed before its acknowledgement is lost. Repeated delivery
        // is safe; the deadline reconciler refunds any job that was not delivered.
        return NextResponse.json({ cardId });
      }
    } else if (await claimGeneration(cardId)) {
      await runGeneration(cardId);
    }

    // Return immediately with cardId
    return NextResponse.json({ cardId });
  } catch (error) {
    console.error('Error in card generation request:', error);
    return NextResponse.json({
      error: 'Failed to initiate card generation',
      message: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}
