import { FREE_CARD_KIND, type InteractiveCardDocument } from '../src/lib/interactive-card/document';
import { validateFreeDesign } from '../src/lib/interactive-card/design';

export const freeCard: InteractiveCardDocument = {
  kind: FREE_CARD_KIND, style: 'Postmarked paper plane', headline: 'Sorry, Mia.', lines: ['I ate the last cookie.'],
  closing: 'Em', reveal: 'Two batches on me.', hint: 'Tap for a peace offering', replay: 'Again?', language: 'en',
  design: validateFreeDesign({
    intent: 'An ink-blue folded paper plane carries the apology across a warm printed letter.',
    palette: { ground: '#f7f0df', ink: '#24394c', accent: '#cc4a32' }, fonts: ['Fraunces', 'Manrope'],
    html: '<h1 class="title" data-slot="headline"></h1><div data-slot="lines"></div><button class="flight" data-act="tap"><span class="plane"></span></button><div data-slot="controls"></div><p data-slot="reveal"></p><footer data-slot="closing"></footer>',
    css: '.design{gap:18px;padding:24px}.design .title{font-family:Fraunces,serif;font-size:44px}.design .flight{display:flex;min-height:220px;position:relative}.design .plane{display:block;width:140px;height:120px;margin:auto;background:var(--accent);clip-path:polygon(0 0,100% 50%,0 100%,25% 50%);transition:transform .6s}.design [data-slot="closing"]{border-top:1px solid var(--ink);padding-top:14px}[data-revealed] .design .plane{transform:translate(55px,-30px) rotate(-15deg)}',
  }),
};
