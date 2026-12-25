import { CardType, CARD_SIZES } from './card-config';
import { prisma } from './prisma';
import { generatePrompt } from './prompt';
import { fetchSvgContent } from './utils';
import { requestKieSvg } from './kie-svg';
import { FREE_SVG_MODEL } from './svg-models';
import type { CardDirection } from './emotion-director';

interface CardContentParams {
  fetchImpl?: typeof fetch;
  cardType: CardType;
  size: string;
  userPrompt: string;
  /** The director's read; shapes the system prompt's register section. */
  direction?: CardDirection;
  modificationFeedback?: string;
  previousCardId?: string;
}

type SvgGenerationResult = {
  taskId: string;
  r2Url: string;
  svgContent: string;
  model: string;
  tokensUsed: number;
  duration: number;
  errorMessage?: string;
  status?: string;
};

export async function generateCardSvg(params: CardContentParams, model = FREE_SVG_MODEL): Promise<SvgGenerationResult> {
  const { cardType, size, userPrompt, direction, modificationFeedback, previousCardId } = params;
  const startTime = Date.now();

  try {
    const cardSize = CARD_SIZES[size || 'portrait'] || CARD_SIZES.portrait;
    const systemPrompt = generatePrompt(cardType, cardSize, direction);
    const finalUserPrompt = await buildFinalSvgUserPrompt(userPrompt, modificationFeedback, previousCardId);

    if (finalUserPrompt.length >= 12000) {
      throw new Error('User prompt too long');
    }

    const response = await requestKieSvg({ model, systemPrompt, userPrompt: finalUserPrompt }, params.fetchImpl);

    return {
      taskId: '',
      r2Url: '',
      svgContent: response.svgContent,
      model: response.model,
      tokensUsed: response.tokensUsed,
      duration: Date.now() - startTime,
      errorMessage: '',
    };
  } catch (error) {
    return {
      taskId: '',
      r2Url: '',
      svgContent: '',
      model,
      tokensUsed: 0,
      duration: Date.now() - startTime,
      errorMessage: error instanceof Error ? error.message : 'Unknown error',
      status: 'failed',
    };
  }
}

async function buildFinalSvgUserPrompt(
  userPrompt: string,
  modificationFeedback?: string,
  previousCardId?: string
): Promise<string> {
  if (!modificationFeedback || !previousCardId) return userPrompt;

  try {
    const previousCard = await prisma.apiLog.findUnique({
      where: { cardId: previousCardId },
      select: { responseContent: true, r2Url: true },
    });

    if (!previousCard) return modificationFeedback;

    let previousSvgContent = previousCard.responseContent;
    if (!previousSvgContent && previousCard.r2Url?.toLowerCase().endsWith('.svg')) {
      previousSvgContent = await fetchSvgContent(previousCard.r2Url) || '';
    }

    if (!previousSvgContent) return modificationFeedback;

    return [
      `Modify the previous card design with this feedback: ${modificationFeedback}`,
      '',
      'Previous SVG content:',
      previousSvgContent,
      '',
      'Return SVG code only. Do not include explanation, commentary, or markdown.',
    ].join('\n');
  } catch {
    return modificationFeedback;
  }
}
