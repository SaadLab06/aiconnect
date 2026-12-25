// The photo of a question sent: its thumbnail while the page holds its data, and its name and size, as a document
// shows them, once a conversation taken back on the next page holds it without its data.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { PreparedAttachment } from '@tensorpass/aiconnect/attachments';
import { keptConversation } from '../../../savedConversation.ts';

registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('.tsx')) {
      return nextLoad(url, context);
    }
    const source = readFileSync(fileURLToPath(url), 'utf8');
    const { code } = transformSync(source, { loader: 'tsx', jsx: 'automatic', format: 'esm' });
    return { format: 'module', source: code, shortCircuit: true };
  },
});

const { AttachmentChip, PartsProvider, QuestionAttachments } = await import('../../../parts.ts');

const PHOTO: PreparedAttachment = {
  name: 'receipt.jpg', size: 482_133, kind: 'image', bytes: 3,
  part: { type: 'image', url: 'data:image/webp;base64,AAAA' },
};
const NAME_AND_SIZE = /<span class="aic-chip-name" dir="auto">receipt\.jpg<\/span><span class="aic-chip-size">471 kB</;

const drawn = (children: ReactNode) => renderToStaticMarkup(createElement(PartsProvider, { locale: 'en', children }));

test('a photo of a conversation taken back on the next page shows its name and size, with no empty thumbnail', () => {
  const turn = { question: 'How much did I pay?', answer: '12.90', tools: [], attachments: [PHOTO] };
  const { turns } = keptConversation({ turns: [turn], transcript: [], starts: [0], busy: false });
  const chip = drawn(createElement(QuestionAttachments, { attachments: turns[0].attachments ?? [] }));
  assert.match(chip, NAME_AND_SIZE);
  // The square of a thumbnail is drawn for this kind, too narrow for a name.
  assert.doesNotMatch(chip, /aic-chip-thumb|data-kind="image"|<button/);
});

test('a photo the page holds shows as its thumbnail, which opens it', () => {
  const chip = drawn(createElement(QuestionAttachments, { attachments: [PHOTO] }));
  assert.match(chip, /data-kind="image"/);
  assert.match(chip, /<button[^>]*><img class="aic-chip-thumb" src="data:image\/webp;base64,AAAA" alt=""\/><\/button>/);
  assert.doesNotMatch(chip, /aic-chip-name/);
});

test('a photo being read, or one a site opens itself, keeps the place of its thumbnail', () => {
  const { name, size, kind } = PHOTO;
  const reading = drawn(createElement(AttachmentChip, { name, size, kind, reading: true }));
  assert.match(reading, /data-kind="image" data-reading="true"[^>]*><span class="aic-chip-thumb"><\/span>/);
  const opened = drawn(createElement(AttachmentChip, { name, size, kind, onOpen: () => undefined }));
  assert.match(opened, /data-kind="image"[^>]*><button[^>]*><span class="aic-chip-thumb"><\/span><\/button>/);
});
