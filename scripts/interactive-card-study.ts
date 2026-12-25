/** Real-provider design regression. Saves model data untouched and renders original HTML/CSS through the production renderer. */
import fs from 'node:fs';
import path from 'node:path';
import { buildPersonalizationBrief } from '../src/lib/card-brief';
import { generateInteractiveCard } from '../src/lib/interactive-card/generate';
import { renderInteractiveCard } from '../src/lib/interactive-card/render';
import { INTERACTIVE_CARD_KIND, INTERACTIVE_STYLES, type InteractiveCardDocument } from '../src/lib/interactive-card/document';
import { freeCard } from './interactive-card-fixture';

const directory = process.argv.find(arg => arg.startsWith('--directory='))?.slice(12) || 'output/html-prototype/free-design-study';
fs.mkdirSync(directory, { recursive: true });
for (const file of ['.env', '.env.local']) {
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].trim().replace(/^"|"$/g, '');
  }
}
const cases = [
  { cardType: 'congratulations', recipientName: 'Theo', signed: 'Your platform buddy', message: 'You caught the train to your next chapter. So proud of you.', sharedMemory: 'Sketching dream routes on napkins at the station.' },
  { cardType: 'sorry', recipientName: 'Mia', signed: 'Your noodle thief', tone: 'Playful', message: 'I ate your midnight ramen. I owe you the good noodles.', insideJokeOrMotif: 'Double egg. No negotiations.' },
  { cardType: 'love', recipientName: 'Noor', signed: 'Always, R', message: 'Different cities. Same sky. I miss you.', sharedMemory: 'Spotting Orion from the roof together.' },
  { cardType: 'birthday', recipientName: 'Jules', signed: 'Em', tone: 'Playful', message: 'Another lap around the sun. Still my favourite troublemaker.', sharedMemory: 'Learning to skateboard by the sea.' },
  { cardType: 'thankyou', recipientName: 'Mum', signed: 'With love, Sam', message: 'You made room for every version of me. Thank you.', sharedMemory: 'The patchwork quilt you made from my old shirts.' },
  { cardType: 'comfort', recipientName: 'Alex', signed: 'Here, always', message: 'No need to be brave today. I can sit with you.', sharedMemory: 'Quiet rainy afternoons in our bookshop.' },
  { cardType: 'anniversary', recipientName: '小满', signed: '爱你的阿澄', language: 'Chinese', message: '小满，和你一起，把平凡的日子过成诗。', insideJokeOrMotif: '一起修好的小茶杯，还能装下好多春天。' },
  { cardType: 'anniversary', recipientName: 'Aysha', signed: 'Forever Yours', message: 'Happy anniversary, my love.\n\n' + 'I love the little life we are making, the conversations in our kitchen, and all the days we keep choosing each other. '.repeat(6) },
];

if (process.argv.includes('--extended')) {
  for (const [index, message] of [
    'You did it! 🌟', 'I am sorry I did not listen. I want to do better.',
    'Thanks for showing up, even when I had no words.', 'A tiny birthday wish for a very big heart.',
    'Your first marathon, one brave step at a time.', 'I miss our kitchen dancing.',
    '今天可以慢一点，我会陪你。', '生日快乐！愿你总有探索世界的勇气。',
    '谢谢你把普通的星期二变成了很特别的一天。', '对不起，我会认真听你说完。',
    '我们一起走过的路，还会开出很多花。',
    'Every morning, I choose our small, wonderful life. '.repeat(15),
  ].entries()) cases.push({ ...cases[index % 6], message, recipientName: index > 5 ? '小林' : 'Jamie' });
}
async function main() {
  const fixture: InteractiveCardDocument = { kind: INTERACTIVE_CARD_KIND, style: 'playful', headline: 'A little something for you.',
    lines: ['Every ordinary day feels better with you in it.'], closing: 'With love, Em', reveal: 'Same sofa. Same team.', hint: 'Tap to open your surprise', replay: 'Replay', language: 'en' };
  for (const style of INTERACTIVE_STYLES) fs.writeFileSync(path.join(directory, `fixture-${style}.html`), renderInteractiveCard({ ...fixture, style }));
  fs.writeFileSync(path.join(directory, 'fixture-free.html'), renderInteractiveCard(freeCard));
  fs.writeFileSync(path.join(directory, 'fixture-repair.html'), renderInteractiveCard({ ...freeCard, design: { ...freeCard.design!,
    css: freeCard.design!.css + '.design{display:grid}.design>[data-slot]{grid-area:1 / 1;color:#f8f8f8;font-size:6px;margin-left:-90px}.design [data-slot="lines"] p{display:none;width:0;padding:500px}.design .flight{grid-area:1 / 1}',
  } }));
  fs.writeFileSync(path.join(directory, 'fixture-hold.html'), renderInteractiveCard({ ...freeCard, design: { ...freeCard.design!, html: freeCard.design!.html.replace('data-act="tap"', 'data-act="hold"') } }));
  fs.writeFileSync(path.join(directory, 'fixture-chinese.html'), renderInteractiveCard({ ...freeCard, language: 'zh-CN', headline: '把日子过成诗。',
    lines: ['小满，和你一起，把平凡的日子过成诗。'], closing: '爱你的阿澄', reveal: '好多春天，都想与你分享。', hint: '轻触纸飞机，打开小心意', replay: '再看一次' }));
  const selected = process.argv.find(arg => arg.startsWith('--only='))?.split('=')[1].split(',').map(Number);
  for (let offset = 0; offset < cases.length; offset += 2) {
    await Promise.all(cases.slice(offset, offset + 2).map(async (input, index) => {
      const number = offset + index + 1;
      if (selected && !selected.includes(number)) return;
      const prefix = path.join(directory, String(number).padStart(2, '0'));
      if (fs.existsSync(prefix + '.json') && !process.argv.includes('--force')) {
        const result = JSON.parse(fs.readFileSync(prefix + '.json', 'utf8'));
        fs.writeFileSync(prefix + '.html', renderInteractiveCard(result.document));
        return;
      }
      try {
        let attempt = 0;
        const result = await generateInteractiveCard({ brief: buildPersonalizationBrief(input, input.cardType) }, async (url, init) => {
          const response = await fetch(url, init);
          const data = await response.clone().json();
          const output = data.output?.filter((item: { type: string }) => item.type === 'message')
            .flatMap((item: { content: Array<{ text?: string }> }) => item.content || []).map((item: { text?: string }) => item.text || '').join('\n');
          if (output) fs.writeFileSync(prefix + `.attempt-${++attempt}.txt`, output);
          return response;
        });
        fs.writeFileSync(prefix + '.json', JSON.stringify({ input, ...result }, null, 2));
        fs.writeFileSync(prefix + '.html', renderInteractiveCard(result.document));
        console.log(`${number}: ${result.document.style}, ${result.duration}ms, ${result.tokensUsed} tokens`);
      } catch (error) { console.error(`${number}: ${error instanceof Error ? error.message : 'Failed'}`); process.exitCode = 1; }
    }));
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
