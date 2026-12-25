import { meteredModelFetch } from './model-call-usage';
import { sampleAttribution } from '@/lib/interactive-samples';
import { recordMonetizationEvent } from '@/lib/monetization';
import { generateCardImage } from '@/lib/image';
import { generateCardVideo, generateCardImageWithGptImage2Edit } from '@/lib/image-and-video';
import { getModelConfig } from '@/lib/model-config';
import { uploadSvgToR2 } from '@/lib/r2';
import { stylePresets } from '@/lib/style-presets';
import { updateGeneration } from '@/lib/generation-billing';
import { type CardFormat } from '@/lib/pricing/quota';
import { buildReferenceEditPrompt, createNaturalPrompt } from '@/lib/personalization-prompt';
import { buildPersonalizationBrief } from '@/lib/card-brief';
import { directCard, inferDirectionHeuristically, hashSeed, type CardDirection } from '@/lib/emotion-director';
import { generateCardSvg } from '@/lib/svg-generation';
import { getSvgGenerationModel } from '@/lib/svg-models';
import { prisma } from '@/lib/prisma';
import { generateInteractiveCard } from '@/lib/interactive-card/generate';
import { interactiveCardUrl, parseInteractiveCard } from '@/lib/interactive-card/document';

export async function runGeneration(cardId: string) {
  const card = await prisma.apiLog.findUniqueOrThrow({ where: { cardId } });
  if (card.status !== 'processing') return;
  const requestData = card.userInputs as Record<string, any>;
  const { modificationFeedback, previousCardId, modelId = 'Free_SVG', referenceImageUrls, styleId, ...defaultFields } = requestData;
  const format = card.promptVersion as CardFormat;
  const userId = card.userId;
  const callbackToken = card.callbackToken;
  const consumption = { paidAccess: card.paidAccess };
  const modelTier = getModelConfig(modelId)?.tier || 'Free';
  const isModification = modificationFeedback && previousCardId;
    const modelLevel = consumption.paidAccess && (format === 'svg' || format === 'html' || modelTier === 'Premium') ? 'PREMIUM' : 'FREE';
    const animatedModel = card.freeModelV2 ?? getSvgGenerationModel(modelLevel);
    const startTime = Date.now();

    try {
      if (format === 'html') {
        const previous = isModification ? await prisma.apiLog.findUnique({
          where: { cardId: previousCardId, userId }, select: { responseContent: true },
        }) : null;
        const previousDocument = parseInteractiveCard(previous?.responseContent);
        if (isModification && !previousDocument) throw new Error('Previous interactive card not found');
        const result = await generateInteractiveCard({
          brief: buildPersonalizationBrief(requestData, defaultFields.cardType),
          model: animatedModel,
          previous: previousDocument || undefined,
          feedback: isModification ? modificationFeedback : undefined,
        }, meteredModelFetch(cardId, format));
        const settled = await updateGeneration(cardId, {
          status: 'completed', isError: false, r2Url: interactiveCardUrl(cardId),
          responseContent: JSON.stringify(result.document), promptVersion: result.model,
          tokensUsed: result.tokensUsed, duration: result.duration,
        });
        const attribution = sampleAttribution(requestData.sampleAttribution);
        if (settled.length && attribution) await recordMonetizationEvent({
          eventType: 'interactive_sample_generation_completed', userId, source: attribution.surface,
          metadata: { ...attribution, cardId },
        });
        return;
      }
      // Read the brief before designing anything: which emotional register is
      // this sender in, and what exactly should the card say and look like?
      // A modification keeps the previous card's read; the feedback is the brief.
      const variationIndex = Number(defaultFields.variationIndex) || 0;
      const seed = (hashSeed(cardId) + variationIndex * 97) % 1000;
      const direction: CardDirection | undefined = isModification
        ? undefined
        : !consumption.paidAccess
          ? inferDirectionHeuristically(buildPersonalizationBrief(requestData, defaultFields.cardType), seed)
          : await directCard({
            brief: buildPersonalizationBrief(requestData, defaultFields.cardType),
            medium: format,
            fetchImpl: meteredModelFetch(cardId, 'director'),
            seed,
          });

      // Before generating card, create the proper params object.
      const styleSegment = (() => {
        // Only apply style presets to static images; SVG/video keep backend-driven phrasing.
        // With no explicit choice the register's own style family leads — a random
        // preset would fight the read (pixel art on a pleading apology).
        if (format !== 'image' || !styleId) return '';

        const preset = stylePresets.find(p => p.id === styleId);
        if (!preset) return '';
        const promptForFmt = preset.prompts?.image;
        return promptForFmt ? ` Style preset requested by the sender (blend it into the read's palette and world): ${promptForFmt}.` : '';
      })();

      // Advanced options segment (optional)
      const advancedSegment = (() => {
        const f = defaultFields as any;
        let seg = '';
        if (format === 'svg') {
          if (f.animationSpeed) seg += ` Animation speed: ${f.animationSpeed}.`;
          if (f.loop) seg += ` Loop animation: ${String(f.loop)}.`;
        } else if (format === 'image') {
          // Keep minimal guidance; rely on style preset for rendering details
          if (f.styleStrength) seg += ` Style intensity: ${f.styleStrength}.`;
        } else if (format === 'video') {
          seg += ' Use a 3-second vertical 9:16 composition.';
        }
        return seg;
      })();

      const basePrompt = isModification
        ? modificationFeedback
        : createNaturalPrompt(requestData, defaultFields.cardType, { size: defaultFields.size || 'portrait', medium: format, direction, seed });

      const finalPrompt = `${basePrompt}${styleSegment}${advancedSegment}`.trim();

      const cardParams = {
        fetchImpl: meteredModelFetch(cardId, format),
        cardType: defaultFields.cardType,
        size: defaultFields.size || 'portrait', // Add a default size if not provided
        userPrompt: finalPrompt,
        direction,
        callBackUrl: new URL(`/api/generation-callback/?cardId=${cardId}&token=${callbackToken}`, process.env.AUTH_URL || 'https://mewtrucard.com').toString(),
        // Only include these if it's a modification request
        ...(isModification && {
          modificationFeedback,
          previousCardId
        })
      };

      // Start processing after the atomic reservation.
      // Select generation function based on format
      let result;
      // If reference images are provided, use gpt-image-2 edits API.
      if (format === 'image' && Array.isArray(referenceImageUrls) && referenceImageUrls.length > 0) {
        const likeness = isModification
          ? 'Apply the requested changes to the reference image. Preserve the subject, composition, and lettering unless the sender explicitly asks to change them.'
          : buildReferenceEditPrompt(requestData, defaultFields.cardType, { size: defaultFields.size || 'portrait', direction });
        const prompt = `${finalPrompt} ${likeness}`;
        result = await generateCardImageWithGptImage2Edit({ size: defaultFields.size || 'portrait', userPrompt: prompt, imageUrls: referenceImageUrls, fetchImpl: cardParams.fetchImpl, callBackUrl: cardParams.callBackUrl }, modelLevel);
      } else if (format === 'image') {
        result = await generateCardImage(cardParams, modelLevel);
      } else if (format === 'video') {
        result = await generateCardVideo(cardParams, modelLevel);
      } else {
        result = await generateCardSvg(cardParams, animatedModel);
      }

      // console.log('result', result);

      // Update status to completed with results
      let resolvedR2Url = result.r2Url || '';
      if (format === 'svg' && result.svgContent) {
        try { resolvedR2Url = await uploadSvgToR2(result.svgContent, cardId, new Date()); }
        catch (error) { console.error('SVG storage failed; preserving inline result:', cardId, error); }
      }

      const nextStatus = result.status || 'completed';

      await updateGeneration(cardId, {
        taskId: result.taskId || null,
        r2Url: resolvedR2Url,
        responseContent: !resolvedR2Url ? result.svgContent || '' : '',
        promptVersion: result.model,
        tokensUsed: result.tokensUsed,
        duration: result.duration,
        errorMessage: result.errorMessage,
        status: nextStatus,
        isError: nextStatus === 'failed',
      });
    } catch (error) {
      console.error('Error in async card generation:', error);
      await updateGeneration(cardId, {
        status: 'failed',
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
        duration: Date.now() - startTime,
      });
    }

}
