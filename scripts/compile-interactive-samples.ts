import fs from 'node:fs';
import path from 'node:path';
import { INTERACTIVE_SAMPLES } from '../src/lib/interactive-samples';
import { parseInteractiveCard } from '../src/lib/interactive-card/document';
import { renderInteractiveCard } from '../src/lib/interactive-card/render';

const target = 'public/samples/interactive';
fs.mkdirSync(target, { recursive: true });
for (const sample of INTERACTIVE_SAMPLES) {
  const document = parseInteractiveCard(JSON.parse(fs.readFileSync(path.join('src/data/interactive-samples', sample.id + '.json'), 'utf8')));
  if (!document) throw new Error(`Invalid public sample: ${sample.id}`);
  fs.writeFileSync(path.join(target, sample.id + '.html'), renderInteractiveCard(document));
}
