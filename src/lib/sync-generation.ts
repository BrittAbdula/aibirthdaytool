import { settleModelCall } from './model-call-usage';
import { prisma } from './prisma';
import { updateGeneration } from './generation-billing';
import { GPT_IMAGE_2_MODEL, GPT_IMAGE_2_EDIT_MODEL, requestGptImage2Status } from './gpt-image-2';
import { WAN_VIDEO_MODEL, requestWanVideoStatus } from './wan-video';
import { SEEDANCE_VIDEO_MODEL, requestSeedanceVideoStatus } from './seedance-video';
import { uploadGeneratedImageToR2, uploadVideoToR2 } from './r2';
import { ANIMATED_DEADLINE_MS } from './generation-jobs';
import { parseInteractiveCard, interactiveCardUrl } from './interactive-card/document';
import { validateSvgContent } from './svg-validation';

export const ASYNC_GENERATION_MODELS = [GPT_IMAGE_2_MODEL, GPT_IMAGE_2_EDIT_MODEL, WAN_VIDEO_MODEL, SEEDANCE_VIDEO_MODEL];
export const TEMPORARY_IMAGE_PREFIX = 'https://tempfile.aiquickdraw.com/';
const EXPIRED_IMAGE_MESSAGE = 'The provider no longer has this generated image. Please create a new card.';

function imageHasExpired(error: unknown, createdAt: Date) {
  return error instanceof Error && /^Image download failed: (404|410)$/.test(error.message)
    && Date.now() - new Date(createdAt).getTime() > 24 * 60 * 60 * 1000;
}

/** Polling, provider callbacks and reconciliation all use the same settlement. */
export async function syncGeneration(cardId: string) {
  const card = await prisma.apiLog.findUniqueOrThrow({ where: { cardId } });
  if (['pending', 'processing'].includes(card.status) && ['html', 'svg'].includes(card.promptVersion)
    && Date.now() - new Date(card.timestamp).getTime() >= ANIMATED_DEADLINE_MS) {
    // Preserve a previously saved artifact before closing an abandoned request.
    let saved = false;
    if (card.promptVersion === 'html') saved = Boolean(parseInteractiveCard(card.responseContent));
    else if (card.r2Url) saved = true;
    else if (card.responseContent) {
      try { validateSvgContent(card.responseContent); saved = true; } catch { /* Incomplete result. */ }
    }
    await updateGeneration(cardId, saved ? {
      status: 'completed', isError: false, errorMessage: null,
      r2Url: card.promptVersion === 'html' ? interactiveCardUrl(cardId) : card.r2Url,
    } : { status: 'failed', errorMessage: 'generation_deadline_exceeded' });
    return prisma.apiLog.findUniqueOrThrow({ where: { cardId } });
  }
  if (card.status === 'completed' && card.r2Url?.startsWith(TEMPORARY_IMAGE_PREFIX)) {
    try {
      const url = await uploadGeneratedImageToR2(card.r2Url, card.taskId || card.cardId);
      await prisma.$executeRaw`UPDATE "ApiLog" SET "r2Url" = ${url}
        WHERE "cardId" = ${cardId} AND status = 'completed' AND "r2Url" = ${card.r2Url}`;
    } catch (error) {
      // Old records have no charge ledger. Correct their expired result without guessing a refund.
      if (card.billingSource || !imageHasExpired(error, card.timestamp)) throw error;
      await prisma.$executeRaw`UPDATE "ApiLog" SET status = 'failed', "isError" = true,
        "errorMessage" = ${EXPIRED_IMAGE_MESSAGE}, "r2Url" = '', "paidAccess" = false
        WHERE "cardId" = ${cardId} AND status = 'completed' AND "billingSource" IS NULL AND "r2Url" = ${card.r2Url}`;
    }
    return prisma.apiLog.findUniqueOrThrow({ where: { cardId } });
  }
  if (['completed', 'failed'].includes(card.status) || !card.taskId) return card;
  if (!ASYNC_GENERATION_MODELS.includes(card.promptVersion) && !card.promptVersion.includes('seedance')) return card;
  const image = card.promptVersion === GPT_IMAGE_2_MODEL || card.promptVersion === GPT_IMAGE_2_EDIT_MODEL;
  // Provider/network errors deliberately propagate: they are retryable, not generation failures.
  const result = image ? await requestGptImage2Status(card.taskId)
    : card.promptVersion === WAN_VIDEO_MODEL ? await requestWanVideoStatus(card.taskId)
    : await requestSeedanceVideoStatus(card.taskId);
  if (result.status === 'processing') return card;
  if (image || card.promptVersion === WAN_VIDEO_MODEL) {
    await settleModelCall(card.taskId, result.status, 'creditsConsumed' in result ? result.creditsConsumed : undefined);
  }
  if (result.status === 'failed') {
    await updateGeneration(cardId, { status: 'failed', errorMessage: result.errorMessage || 'Generation failed', tokensUsed: result.tokensUsed });
  } else {
    let url = 'imageUrl' in result ? result.imageUrl : result.videoUrl;
    if (!url) throw new Error('Provider completed without an asset URL');
    // Retain the delivered result even if our storage service is temporarily unavailable.
    try {
      url = (image ? await uploadGeneratedImageToR2(url, card.taskId) : await uploadVideoToR2(url, card.taskId)) || url;
    } catch (error) {
      if (image && imageHasExpired(error, card.timestamp)) {
        await updateGeneration(cardId, { status: 'failed', errorMessage: EXPIRED_IMAGE_MESSAGE });
        return prisma.apiLog.findUniqueOrThrow({ where: { cardId } });
      }
      console.error('Generation asset storage failed:', cardId, error);
    }
    await updateGeneration(cardId, { status: 'completed', r2Url: url, isError: false, errorMessage: null, tokensUsed: result.tokensUsed });
  }
  // Another worker may have settled the same task while the provider call was running.
  return prisma.apiLog.findUniqueOrThrow({ where: { cardId } });
}
