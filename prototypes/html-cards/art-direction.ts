/** Greeting-card adaptations of beautiful-html-templates; no slide runtime or template copy. */
import type { CardDirection } from '../../src/lib/emotion-director';
import type { RegisterId } from '../../src/lib/emotion-registers';

interface CardArtDirection {
  name: string;
  reference: string;
  feeling: string;
  composition: string;
  type: string;
  material: string;
  touch: string;
  avoid: string;
}

export const CARD_ART_DIRECTIONS = {
  'birthday-poster': {
    name: 'A little standing ovation', reference: 'bold-poster',
    feeling: 'Someone made a whole poster just to celebrate you. Exuberant, generous, beautifully printed.',
    composition: 'A generous, left-aligned headline across the upper third; one oversized party object below, slightly off-centre. A ribbon, candle or rosette belongs to the object, not a separate badge. Give the message and signature their own quiet baseline. A 2-degree tilt on the hero wrapper supplies the mischief; all body copy stays level.',
    type: 'Shrikhand 400 for a SHORT Latin headline, Space Grotesk 400/500 for the letter. For a long headline use Bricolage Grotesque 700 instead of a wide script. A strong size contrast; never uppercase the sender\'s text with CSS.',
    material: 'Flat palette ground, a single solid accent silhouette, an offset ink shadow of 3px on the hero only. One inset rule or a scalloped edge, not both. The reference\'s red is an idea about emphasis: use the read\'s accent instead.',
    touch: 'A cake candle, ribbon or paper popper opens the celebration. One short confetti burst on touch, then let the message settle. Do not run confetti across the words forever.',
    avoid: 'A corporate poster with a date/edition header, giant random numerals, a wall of stickers, heavy shadows on every line, or a giant heart replacing the birthday scene.',
  },
  'pocket-doodle': {
    name: 'A small, slightly ridiculous hug', reference: 'playful',
    feeling: 'Affection with a crooked smile. A friend drew this for you and left one tiny joke in the margin.',
    composition: 'Anchor the bold greeting to the left; let one friendly, irregular ink-outlined object occupy the middle. An imperfect double outline or one scribbled orbit makes it handmade. The message sits directly on the ground, with a small handwritten closing lower down; no nested greeting panel.',
    type: 'Bricolage Grotesque 700/800 for the headline and body at 400; Caveat 500 only for a short signature or verbatim aside. The funny silhouette and scale do the work, not five novelty fonts.',
    material: 'Use the read\'s ground as matte coloured stock. A 1.5px ink outline with a second, 3px-offset outline on the hero; one restrained crooked detail. Draw an expressive face only when the world calls for a character.',
    touch: 'Tap the world\'s object to make it react: a shy face softens, a small sealed note opens, a flower perks up. A quick squash-and-settle on the object, then a personal detail appears.',
    avoid: 'An emoji as the entire illustration, random blobs without meaning, a dashboard of rounded boxes, or childish styling for a serious apology.',
  },
  'after-hours-letter': {
    name: 'Just between us', reference: 'pink-script',
    feeling: 'An intimate little love letter with the confidence of a beautiful magazine cover.',
    composition: 'A large expressive serif greeting in the upper left, a narrow left-aligned letter below, and one sculptural folded note, ribbon or heart seal in its own lower region. A single hairline frame may enclose the composition with generous inner margins. Keep the signature outside the touch target.',
    type: 'DM Serif Display 400 for the headline, Manrope 400/500 for the words. The contrast is literary display against plain, intimate writing. Do not set a whole paragraph in connected script.',
    material: 'Borrow the reference\'s couture scale and hairline detail, not its fixed black-and-pink palette. Keep the read\'s ground and ink; put accent on one seal or ribbon. Quiet radial light behind that object only, no glossy UI gradients.',
    touch: 'Hold the seal: a tiny pulse becomes a warm glow, the folded note relaxes, and the sender\'s private spark is revealed. Use --hold on a CHILD of the touch target so the target itself stays stable.',
    avoid: 'A huge pale heart behind the paragraph, neon word outlines, a second invented romantic message, floating-heart wallpaper, or making the interaction look like a purchase button.',
  },
  'keepsake-zine': {
    name: 'An ordinary moment, kept forever', reference: 'retro-zine',
    feeling: 'The late-night conversation or tiny shared memory someone kept because it mattered.',
    composition: 'Compose a little keepsake: a confident greeting at the top, one torn or taped note in the middle, and the signature along a clear bottom edge. The note contains a world-specific drawing or a verbatim memory, not a fake photograph. Offset the note by 2 degrees; keep the text inside level enough to read. One tape strip, one margin scribble, plenty of open ground.',
    type: 'Bricolage Grotesque 700 for greetings; Courier Prime 400 for notes and closing. Use Bebas Neue only for a short numeral already in the brief. Do not manufacture a date or a ticket number.',
    material: 'Paper-on-paper contrast made from the read\'s colours, a crisp 3px offset shadow and one imperfect edge. Use CSS gradients for subtle print texture. The palette may be bright: nostalgia does not require beige.',
    touch: 'Tap the kept note to lift a folded corner and uncover the exact inside joke. For several real memories, use a deck; for a texting world, use one conversation slip. Do not create empty bubbles when there are no line slots.',
    avoid: 'A whole phone interface, fake notification badges, blank polaroids, a cluster of unrelated stickers, or hiding the main greeting inside the interaction.',
  },
  'botanical-letter': {
    name: 'Something good is growing', reference: 'grove',
    feeling: 'Warm care, grounded gratitude and a sense of being quietly cherished.',
    composition: 'A book-like, left-aligned greeting followed by a calmly spaced letter. One large curved stem, lamp or other object from the read grows into a dedicated lower or side region. The curve leads the eye toward the closing without crossing it. A single fine rule may mark the signature; avoid a generic border around everything.',
    type: 'Playfair Display 400 with Manrope 400 for Latin. For Devanagari use Yatra One for the greeting and Mukta for the letter. Large expressive display, open leading, no tiny gold captions.',
    material: 'Use the read\'s ground like good uncoated paper, with ink lettering and accent reserved for one leaf, petal or flame. A stem drawn with simple paths or an elliptical CSS leaf feels personal. No stock botanical wallpaper.',
    touch: 'Light the lamp or let one flower unfurl. A slow reveal follows the motion of the stem or flame; petals only after the reveal. For comfort, the same object can breathe gently during a hold.',
    avoid: 'Forcing leaves onto a sacred scene, luxury wedding-invitation clichés, low-contrast gold body text, ornate corner flourishes, or decorative speckles covering the letter.',
  },
  'still-poem': {
    name: 'A quiet place for your words', reference: 'vellum',
    feeling: 'A note worth sitting with. Honest, unhurried, close.',
    composition: 'One expressive serif greeting and an asymmetrical field of breathing room. Below it, a left-aligned letter with deliberate paragraph spacing. A tiny light, window or other object from the read has its own quiet space; the signature finishes the same reading axis. For a short message the greeting can become the visual hero itself.',
    type: 'Instrument Serif 400 for the greeting and Manrope 400 for the letter. Italic is a single intimate gesture, not the entire card. The signature uses the same two families.',
    material: 'One uninterrupted palette ground, high-contrast ink, a barely visible paper or atmospheric texture. A slim accent line or warm point of light earns its place by relating to the world. Do not import the reference\'s blue and yellow when the read names other colours.',
    touch: 'Let a light answer one tap, or wipe condensation from a window. Quiet devotion can simply arrive and reveal its small detail without a touch. Keep the atmosphere slower than the reader.',
    avoid: 'A centered stack of equally sized text, an empty lower half, tiny body copy, a motivational quote poster, or a stamp/date/header invented to fill space.',
  },
} satisfies Record<string, CardArtDirection>;

const REGISTER_ART: Record<RegisterId, keyof typeof CARD_ART_DIRECTIONS> = {
  'pleading-apology': 'still-poem', 'gentle-repair': 'still-poem',
  'playful-apology': 'pocket-doodle', 'gushing-love': 'after-hours-letter',
  'quiet-devotion': 'still-poem', 'sweet-flirt': 'pocket-doodle',
  'loud-celebration': 'birthday-poster', 'warm-wish': 'botanical-letter',
  'bestie-banter': 'keepsake-zine', 'tender-nostalgia': 'keepsake-zine',
  'proud-milestone': 'birthday-poster', 'grateful-glow': 'botanical-letter',
  'comfort-and-care': 'botanical-letter', 'sacred-blessing': 'botanical-letter',
  'cool-minimal': 'still-poem', 'festive-gathering': 'birthday-poster',
};

export function getCardArtDirection(cardType: string, direction: CardDirection): CardArtDirection {
  // A gushing birthday still deserves a celebration rather than a generic love card.
  const id = cardType === 'birthday' && direction.register === 'gushing-love'
    ? 'birthday-poster' : REGISTER_ART[direction.register];
  return CARD_ART_DIRECTIONS[id];
}

export function buildArtDirectionPrompt(cardType: string, direction: CardDirection): string {
  const art = getCardArtDirection(cardType, direction);
  const letterLength = [direction.headline, ...direction.lines, direction.closing || ''].join(' ').length;
  const dense = letterLength > 280 || direction.lines.length > 3;
  return `## ART DIRECTION — ${art.name}
Reference vocabulary: beautiful-html-templates / ${art.reference}, adapted from landscape editorial design to a personal portrait card.
This is a composition guide, not a template to copy. The read's words, palette, world, script and emotional gravity take precedence. Never render the reference name or this design commentary on the card.

FEELING: ${art.feeling}
COMPOSITION: ${art.composition}
TYPE PAIR: ${art.type} Use only fonts from THE TYPE CASE that cover the actual script; its coverage takes precedence over Latin pairings.
MATERIAL: ${art.material}
TOUCH AND PAYOFF: ${art.touch} Adapt to the register's touch vocabulary; choose exactly one kind of touch.
DO NOT: ${art.avoid}

### COMPOSE THE ACTUAL WORDS
- This read has ${direction.lines.length} body lines and about ${letterLength} characters. ${dense
    ? 'LETTER COMPOSITION: reserve most of the height for text. Use a compact headline (about 28–36px at 360px width), body 15–17px with 1.4–1.5 leading, paragraph gaps 8–12px. Give a modest 80px interaction object its own row only if needed. Reduce ornament and outer gaps before reducing text. Do not turn the letter into a tall poster with a huge illustration.'
    : 'POSTER COMPOSITION: make the greeting the dominant typographic gesture (about 38–60px at 360px width, smaller for long words), then one recognisable object about 100–160px. Body 16–19px, closing 18–22px. Empty space should connect these elements rather than strand them at opposite ends.'}
- Keep a 24–30px safe inset at 360px width. Reset h1/p margins. Put greeting, letter, interaction and signature in normal grid/flex flow; reserve separate rows and a 16px gap between the touch target and any text. Only texture and non-interactive drawings may be absolutely positioned. Body width: 100% of its region, max-width: 30ch; never use a ch width that shrinks with the font.
- Design the shortest 2:3 viewport FIRST. A 9:20 screen adds breathing room around the object, not between every line. Keep touch targets at least 80px across but shrink the drawing inside when space is tight. Do not make a full-width invisible touch layer.
- Lettering stays inside the safe inset, including tilted wrappers. A dramatic crop is for decorative objects only. Never crop, rotate heavily, outline or set a low-opacity treatment on body text. Two font families are enough. Avoid CSS text-transform on verbatim slots.
- One identifiable object from the sender's world, one material treatment, one small private surprise. Draw the object with a clear silhouette and at most a few expressive details. Do not use a generic emoji or a glowing blob as the whole illustration.
- Arrival: greeting, letter, then object. Presence: only the object breathes or rocks. Touch: a small transformation with a personal payoff. The first frame, settled frame, reduced-motion and still poster must all look deliberately composed.
- Preserve slot order and exact text. A name is not an extra headline: omit the optional recipient slot if the greeting already contains it or the recipient field is a whole message. Do not invent filler labels, captions, greetings or dates to imitate the reference.
- Before output, inspect the composition in your mind: clear hierarchy, a recognisable scene, readable letter, uncrowded signature. If it reads as a generic message box plus a circle button, redesign it.`;
}
