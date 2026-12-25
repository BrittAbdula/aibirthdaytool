/**
 * Phase 0: run the same briefs and the same read through the production SVG
 * prompt and the new HTML prompt, on the same model, and save both raw answers.
 *
 * Usage (from the repo root; the network needs the sandbox off):
 *   pnpm exec ts-node --compiler-options '{"module":"commonjs","moduleResolution":"node"}' prototypes/html-cards/generate.ts [outDir] [--director] [--only=1,3] [--formats=svg,html]
 *
 * --director  use the LLM director (paid path); default is the heuristic read free users get
 * --stage     HTML variant B: a fixed 360×640 stage the kit scales to fit (like an SVG viewBox)
 */
import fs from 'node:fs';
import path from 'node:path';

for (const file of ['.env', '.env.local']) {
  const full = path.join(__dirname, '..', '..', file);
  if (!fs.existsSync(full)) continue;
  for (const line of fs.readFileSync(full, 'utf8').split('\n')) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].trim().replace(/^"|"$/g, '');
  }
}

import type { CardSize } from '../../src/lib/card-config';
import { buildPersonalizationBrief } from '../../src/lib/card-brief';
import { directCard, hashSeed, inferDirectionHeuristically, type CardDirection } from '../../src/lib/emotion-director';
import { createNaturalPrompt } from '../../src/lib/personalization-prompt';
import { generatePrompt } from '../../src/lib/prompt';
import { extractSvgContent } from '../../src/lib/svg-extract';
import { validateSvgContent } from '../../src/lib/svg-validation';
import { FREE_SVG_MODEL } from '../../src/lib/svg-models';
import { buildHtmlSystemPrompt, buildHtmlUserPrompt } from './html-prompt';
import { getCardArtDirection } from './art-direction';

const PORTRAIT: CardSize = { id: 'portrait', name: 'Portrait', width: 480, height: 760, aspectRatio: '0.63', orientation: 'portrait' };

interface Case {
  label: string;
  input: Record<string, unknown>;
}

// Modelled on real traffic (names changed), chosen to cover six registers and
// the touches HTML adds: wipe, tap, sequence, hold, tap-to-light, long text.
const CASES: Case[] = [
  {
    label: 'Tanglish pleading sorry',
    input: {
      cardType: 'sorry', to: 'Girlfriend', recipientName: 'Fathima', relationshipVibe: 'Romantic',
      message: 'Sorry akka 😭 ippala na ungala romba tension agura ellame emela tha thappu irukku 🤧 natha lusu mathiri pesittu irukka pannittu irukka 😖 sorry ka 😭 please enna vittutu poidathinga ka. Enakku irukkara ore happiness neetha.',
    },
  },
  {
    label: 'Shouting birthday in the name field',
    input: {
      cardType: 'birthday', to: 'Husband',
      recipientName: 'HAPPIEST BIRTHDAY MY DEAR JAANUUU 💗 MANY MORE HAPPY RETURNS OF THE DAY 🎀💞 MAY GOD BLESS YOU 🤗 LOVE YOU SO MUCH DEAR 💗🎉😘',
    },
  },
  {
    label: 'Bestie banter, 3 a.m. memory',
    input: {
      cardType: 'birthday', to: 'Friend', recipientName: 'Minakshi', signed: 'Ritika', relationshipVibe: 'Playful',
      message: 'Happy Birthday meri Dost 🥳🎂🕺🏻',
      sharedMemory: 'Our conversation feels like a 3 a.m. chat between two intoxicated people, and I really miss that.',
      insideJokeOrMotif: 'thank you for listening my bakbak',
      recipientTraits: ['Funny', 'Adventurous', 'Brave'],
    },
  },
  {
    label: 'Gushing love, elongated',
    input: {
      cardType: 'love', to: 'Wife', recipientName: 'Mahiiiii', signed: 'Shreyyyy',
      message: 'I lovvvvvveeeeeee youuuuuuuuuu sooooooooo muchhhhhhh frommmmm myyyyy wholeeeeee heartttttt youuuuuu areeeeee everything tooo meeeeee you areeee myyyy homeeeee',
    },
  },
  {
    label: 'Blessing for Papa in Devanagari',
    input: {
      cardType: 'birthday', to: 'Father', recipientName: 'पापा', signed: 'गोपाल', relationshipVibe: 'Respectful',
      message: 'जन्मदिन की हार्दिक शुभकामनाएं पापा 🙏 भगवान आपको लंबी उम्र दे और हमेशा खुश रखे।',
    },
  },
  {
    label: 'Anniversary essay (long text)',
    input: {
      cardType: 'anniversary', to: 'Girlfriend', recipientName: 'Aysha', signed: 'Forever Yours',
      message: '❤️ Happy 1st Anniversary, My Love ❤️\n\nToday is a day that means so much to me because it marks one whole year of us. 🥹❤️ One year of love, care, happiness, memories, laughter, little arguments, misunderstandings, late-night conversations, and countless moments that I will always keep close to my heart.\n\nThis past year was not always perfect. There were times when we misunderstood each other, got angry, argued, or felt hurt. But despite everything, we stayed. We talked, we understood, we forgave, and we continued choosing each other.\n\nIf I could go back to the beginning and choose again, I would still choose you. One year down, forever to go. I love you more than words can ever explain. ❤️',
    },
  },
  // Short, personal briefs for judging the six reference-inspired art directions.
  {
    label: 'Playful · a small peace offering',
    input: {
      cardType: 'sorry', to: 'Friend', recipientName: 'Mia', signed: 'Your snack thief', relationshipVibe: 'Playful',
      message: 'Okay, I ate the last cookie. Sorryyyy 🙈',
      insideJokeOrMotif: 'Cookie debt: two batches.',
    },
  },
  {
    label: 'Bold Poster · birthday standing ovation',
    input: {
      cardType: 'birthday', to: 'Friend', recipientName: 'Luna', signed: 'Your biggest fan',
      message: 'HAPPIEST BIRTHDAY, LUNA!!! 🎉 LET THE PARTY BEGIN.',
      insideJokeOrMotif: 'Extra cake. Zero meetings.',
    },
  },
  {
    label: 'Retro Zine · our 3 a.m. club',
    input: {
      cardType: 'birthday', to: 'Friend', recipientName: 'Jules', signed: 'Em', relationshipVibe: 'Playful',
      message: 'Happy birthday, my favourite bad influence.',
      recipientTraits: ['Funny'],
      sharedMemory: 'Our 3 a.m. kitchen discos.', insideJokeOrMotif: 'One more song. Always.',
    },
  },
  {
    label: 'Vellum · still choosing you',
    input: {
      cardType: 'anniversary', to: 'Wife', recipientName: 'June', signed: 'Always, Alex', relationshipVibe: 'Romantic',
      message: 'Still you. Always you.\nI love the little life we are making together.',
      sharedMemory: 'Sunday coffee by the window.',
    },
  },
  {
    label: 'Grove · thank you for the little things',
    input: {
      cardType: 'thank-you', to: 'Mother', recipientName: 'Mum', signed: 'With love, Sam',
      message: 'Thank you for helping me grow.\nFor every small thing you did that turned out to be everything.',
      sharedMemory: 'The little garden we planted together.',
    },
  },
  {
    label: 'Pink Script · a letter just for you',
    input: {
      cardType: 'love', to: 'Wife', recipientName: 'Noor', signed: 'All my love, R', relationshipVibe: 'Romantic',
      message: 'I love you soooo much 💗\nYou make an ordinary Tuesday feel like somewhere I want to stay.',
      insideJokeOrMotif: 'Same sofa. Same team.',
    },
  },
];

interface Answer {
  text: string;
  inputTokens: number;
  outputTokens: number;
  ms: number;
  model: string;
}

async function requestKieText(systemPrompt: string, userPrompt: string, model = FREE_SVG_MODEL): Promise<Answer> {
  const apiKey = process.env.KIE_API_KEY;
  if (!apiKey) throw new Error('KIE_API_KEY is not configured');
  const baseUrl = (process.env.KIE_BASE_URL || 'https://api.kie.ai').replace(/\/+$/, '');
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 180000);
  try {
    const response = await fetch(`${baseUrl}/codex/v1/responses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        input: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
        stream: false,
        reasoning: { effort: 'low' },
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Kie ${model} error ${response.status}: ${(await response.text()).slice(0, 200)}`);
    const data = await response.json() as {
      status?: string; error?: { message?: string };
      output?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    if (data.error || (data.status && data.status !== 'completed')) throw new Error(`Kie ${model}: ${data.error?.message || data.status}`);
    const text = (data.output || [])
      .filter((item) => item.type === 'message')
      .flatMap((item) => item.content || [])
      .filter((block) => block.type === 'output_text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('\n');
    return { text, inputTokens: data.usage?.input_tokens || 0, outputTokens: data.usage?.output_tokens || 0, ms: Date.now() - started, model };
  } finally {
    clearTimeout(timer);
  }
}

/** One retry on the same model, so a single flaky call does not leave a hole in the comparison. */
async function withRetry<T>(fn: () => Promise<T>): Promise<{ value?: T; error?: string; attempts: number }> {
  let lastError = '';
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      return { value: await fn(), attempts: attempt };
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      console.warn(`  attempt ${attempt} failed: ${lastError}`);
    }
  }
  return { error: lastError, attempts: 2 };
}

function parseArgs(argv: string[]) {
  const positional = argv.filter((a) => !a.startsWith('--'));
  const value = (name: string) => argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
  return {
    outDir: positional[0] || path.join(__dirname, '..', '..', 'output', 'html-prototype', `run-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '')}`),
    director: argv.includes('--director'),
    stage: argv.includes('--stage'),
    only: value('only')?.split(',').map(Number).filter(Number.isFinite) || null,
    formats: (value('formats') || 'svg,html').split(','),
  };
}

async function runCase(c: Case, index: number, opts: ReturnType<typeof parseArgs>, rawDir: string) {
  const id = String(index + 1).padStart(2, '0');
  const cardType = String(c.input.cardType);
  const brief = buildPersonalizationBrief(c.input, cardType);
  const seed = hashSeed(`${c.label}-${index}`);
  const direction: CardDirection = opts.director
    ? await directCard({ brief, medium: 'svg', seed })
    : inferDirectionHeuristically(brief, seed);

  const svgUser = createNaturalPrompt(c.input, cardType, { size: 'portrait', medium: 'svg', direction, seed });
  const svgSystem = generatePrompt(cardType, PORTRAIT, direction);
  const htmlSystem = buildHtmlSystemPrompt(cardType, direction, { stage: opts.stage });
  const htmlUser = buildHtmlUserPrompt(svgUser, direction);
  fs.writeFileSync(path.join(rawDir, `${id}.svg.prompt.txt`), `SYSTEM\n\n${svgSystem}\n\n\nUSER\n\n${svgUser}\n`);
  fs.writeFileSync(path.join(rawDir, `${id}.html.prompt.txt`), `SYSTEM\n\n${htmlSystem}\n\n\nUSER\n\n${htmlUser}\n`);

  // Re-running one format keeps the other format's earlier result.
  const metaFile = path.join(rawDir, `${id}.meta.json`);
  const previous = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : {};
  const meta: Record<string, unknown> = {
    svg: previous.svg, html: previous.html, variant: opts.stage ? 'stage' : 'responsive',
    id, label: c.label, cardType, input: c.input,
    artDirection: getCardArtDirection(cardType, direction),
    direction: { register: direction.register, undertone: direction.undertone, source: direction.source, script: direction.script, language: direction.language,
      palette: direction.palette, headline: direction.headline, lines: direction.lines, closing: direction.closing, spark: direction.spark, tempo: direction.motion.tempo, world: direction.world },
    prompts: { svgSystemChars: svgSystem.length, htmlSystemChars: htmlSystem.length, userChars: svgUser.length },
  };
  console.log(`[${id}] ${c.label} → ${direction.register} (${direction.source})`);

  const jobs: Promise<void>[] = [];
  if (opts.formats.includes('svg')) {
    jobs.push(withRetry(async () => {
      const answer = await requestKieText(svgSystem, svgUser);
      const svg = extractSvgContent(answer.text);
      if (!svg) throw new Error('No SVG in the response');
      validateSvgContent(svg);
      return { answer, svg };
    }).then(({ value, error, attempts }) => {
      if (value) fs.writeFileSync(path.join(rawDir, `${id}.svg`), value.svg);
      meta.svg = value
        ? { ok: true, attempts, ms: value.answer.ms, inputTokens: value.answer.inputTokens, outputTokens: value.answer.outputTokens, bytes: Buffer.byteLength(value.svg), model: value.answer.model }
        : { ok: false, attempts, error };
      console.log(`[${id}] svg ${value ? `${value.answer.ms}ms ${value.answer.outputTokens} out-tokens` : `FAILED ${error}`}`);
    }));
  }
  if (opts.formats.includes('html')) {
    jobs.push(withRetry(async () => {
      const answer = await requestKieText(htmlSystem, htmlUser);
      if (!/<main\b/i.test(answer.text)) throw new Error('No <main> in the response');
      return answer;
    }).then(({ value, error, attempts }) => {
      if (value) fs.writeFileSync(path.join(rawDir, `${id}.html.txt`), value.text);
      meta.html = value
        ? { ok: true, attempts, ms: value.ms, inputTokens: value.inputTokens, outputTokens: value.outputTokens, bytes: Buffer.byteLength(value.text), model: value.model }
        : { ok: false, attempts, error };
      console.log(`[${id}] html ${value ? `${value.ms}ms ${value.outputTokens} out-tokens` : `FAILED ${error}`}`);
    }));
  }
  await Promise.all(jobs);
  fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2));
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const rawDir = path.join(opts.outDir, 'raw');
  fs.mkdirSync(rawDir, { recursive: true });
  const selected = CASES.map((c, i) => ({ c, i })).filter(({ i }) => !opts.only || opts.only.includes(i + 1));
  // Three cases at a time: six concurrent model calls.
  for (let k = 0; k < selected.length; k += 3) {
    await Promise.all(selected.slice(k, k + 3).map(({ c, i }) => runCase(c, i, opts, rawDir).catch((error) => {
      console.error(`case ${i + 1} crashed:`, error);
    })));
  }
  console.log(`\nraw answers in ${rawDir}\nnext: node prototypes/html-cards/build.mjs ${opts.outDir}`);
}

main();
