import { extractSvgContent } from './svg-extract';
import { FALLBACK_SVG_MODEL, GEMINI_MODEL } from './svg-models';
import { validateSvgContent } from './svg-validation';

export interface KieSvgOptions {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fallbackTimeoutMs?: number;
  repairInvalidOutput?: boolean;
}

interface KieResponse {
  status?: string;
  code?: number | string;
  msg?: string;
  error?: { message?: string };
  choices?: Array<{ message?: { content?: string } }>;
  output?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
  usage?: { total_tokens?: number; input_tokens?: number; output_tokens?: number; prompt_tokens?: number; completion_tokens?: number };
}

function generationEndpoint(model: string) {
  if (model === GEMINI_MODEL) return '/gemini-4-hydrogen-openai/v1/chat/completions';
  if (model === 'deepseek-v4-1-flash') return '/openai/v1/responses';
  if (model.startsWith('grok-')) return '/grok/v1/responses';
  return '/codex/v1/responses';
}

export async function requestKieStructured<T>(options: KieSvgOptions, parse: (text: string) => T, fetchImpl: typeof fetch = fetch) {
  const apiKey = options.apiKey || process.env.KIE_API_KEY;
  if (!apiKey) throw new Error('KIE_API_KEY is not configured');
  const baseUrl = (options.baseUrl || process.env.KIE_BASE_URL || 'https://api.kie.ai').replace(/\/+$/, '');
  let rejectedOutput: string | undefined;

  async function attempt(model: string, repair?: string, timeoutMs = options.timeoutMs ?? 120000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const messages = [
        { role: 'system', content: options.systemPrompt },
        { role: 'user', content: options.userPrompt + (repair ? `\nYour last response was rejected: ${repair}. Return a complete corrected response.` : '') },
        ...(repair && rejectedOutput ? [
          { role: 'assistant', content: rejectedOutput },
          { role: 'user', content: `Repair the rejected response above: ${repair}. Keep its personal content and original artwork; correct the structure to satisfy the system contract. Return the complete corrected response.` },
        ] : []),
      ];
      const body = model === GEMINI_MODEL
        ? { model, messages, stream: false, reasoning_effort: 'low' }
        : { model, input: messages, stream: false, reasoning: { effort: 'low' } };
      const response = await fetchImpl(baseUrl + generationEndpoint(model), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const data: KieResponse = response.ok
        ? await response.json()
        : await response.json().catch(() => ({}));
      const code = response.ok ? Number(data.code ?? 200) : response.status;
      if (code !== 200 || data.error || (data.status && data.status !== 'completed')) {
        const message = data.error?.message || data.msg || data.status || '';
        const error = new Error(`Kie ${model} error ${code}${message ? ': ' + message.slice(0, 300) : ''}`);
        if ([400, 401, 402, 403].includes(code)
          || (code !== 429 && /balance|credit|insufficient|unauthorized|quota/i.test(message))) {
          Object.assign(error, { noRetry: true });
        }
        throw error;
      }
      const text = data.choices?.[0]?.message?.content ?? (data.output || [])
        .filter(item => item.type === 'message')
        .flatMap(item => item.content || [])
        .filter(block => block.type === 'output_text' && typeof block.text === 'string')
        .map(block => block.text)
        .join('\n');
      let content: T;
      try { content = parse(text); }
      catch (error) {
        if (options.repairInvalidOutput) rejectedOutput = text.slice(0, 60000);
        throw error;
      }
      return {
        content,
        model,
        tokensUsed: data.usage?.total_tokens ??
          (data.usage?.input_tokens ?? data.usage?.prompt_tokens ?? 0) + (data.usage?.output_tokens ?? data.usage?.completion_tokens ?? 0),
      };
    } catch (error) {
      if (controller.signal.aborted) throw new Error(`Kie ${model} timed out after ${timeoutMs}ms`);
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  try {
    return await attempt(options.model);
  } catch (error) {
    if (options.model === FALLBACK_SVG_MODEL || (error as { noRetry?: boolean })?.noRetry) throw error;
    console.warn(`[card] ${options.model} failed; falling back to ${FALLBACK_SVG_MODEL}:`,
      error instanceof Error ? error.message : 'Unknown error');
    const primaryError = error instanceof Error ? error.message : 'Invalid response';
    try {
      return await attempt(FALLBACK_SVG_MODEL, primaryError, options.fallbackTimeoutMs ?? options.timeoutMs ?? 120000);
    } catch (fallbackError) {
      // Preserve both causes in the task log instead of hiding a timeout/validation
      // failure behind the fallback provider's last error.
      throw new Error(`${options.model}: ${primaryError}; ${FALLBACK_SVG_MODEL}: ${fallbackError instanceof Error ? fallbackError.message : 'Invalid response'}`);
    }
  }
}

export async function requestKieSvg(options: KieSvgOptions, fetchImpl: typeof fetch = fetch) {
  const result = await requestKieStructured(options, text => {
    const svgContent = extractSvgContent(text);
    if (!svgContent) throw new Error('No valid SVG content found');
    validateSvgContent(svgContent);
    return svgContent;
  }, fetchImpl);
  return { svgContent: result.content, model: result.model, tokensUsed: result.tokensUsed };
}
