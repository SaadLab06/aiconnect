// Which numbers of an answer are drawn apart from a right to left text: phone numbers and amounts grouped by
// spaces, each whole, while dates, sizes, codes and plain numbers stay in the text, and a long line is cut quickly.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { numberPieces } from './numberOrder.ts';

const isolated = (text: string) => numberPieces(text).filter((piece) => piece.isolated).map((piece) => piece.text);

test('a phone number is cut out of the text whole, with its plus', () => {
  assert.deepEqual(numberPieces('اتصل بنا على 0555 12 34 56 اليوم'), [
    { text: 'اتصل بنا على ' }, { text: '0555 12 34 56', isolated: true }, { text: ' اليوم' },
  ]);
  const phones = [
    '+213555123456', '+213 555 12 34 56', '0555-12-34-56', '0555\u00a012\u00a034\u00a056', '021 63 12 45',
    '0555123456',
  ];
  for (const phone of phones) {
    assert.deepEqual(numberPieces(phone), [{ text: phone, isolated: true }]);
    assert.deepEqual(isolated(`الهاتف: ${phone}.`), [phone]);
  }
});

test('an amount grouped by spaces is cut out whole, with its decimals', () => {
  for (const amount of ['12 900', '1 250,50', '1 250.5', '1 234 567', '12\u00a0900', '12\u202f900']) {
    assert.deepEqual(isolated(`السعر ${amount} دج`), [amount]);
  }
  assert.deepEqual(numberPieces('بـ12 900'), [{ text: 'بـ' }, { text: '12 900', isolated: true }]);
  assert.deepEqual(isolated('من 12 900 إلى 15 000، أو 0555 12 34 56'), ['12 900', '15 000', '0555 12 34 56']);
});

test('a text with no such number stays in one piece', () => {
  const texts = [
    '', 'يصل خلال 5 أيام', 'المقاسات 38 40 42', '2026-12-22', '01-12-2026', '10-12', '12,900', '12900', '1250 500',
    '12 9000', '1,250 500', '0555.12.34.56', '0555 12 34 56,5', '+213 555', '0555  12  34  56', '٠٥٥٥ ١٢ ٣٤ ٥٦',
  ];
  for (const text of texts) {
    assert.deepEqual(numberPieces(text), [{ text }]);
  }
});

test('a number that continues a code, a path, a date or a time stays in the text', () => {
  const texts = [
    'AB12 900', 'A0555123456', '/0555123456', '01/12 900', '-12 900', '.12 900', ',12 900', '01-12-2026 14:30',
  ];
  for (const text of texts) {
    assert.deepEqual(numberPieces(text), [{ text }]);
  }
});

// The median time of cutting `text`, after one reading that compiles the code.
function cutTime(text: string): number {
  numberPieces(text);
  const times = Array.from({ length: 21 }, () => {
    const started = performance.now();
    numberPieces(text);
    return performance.now() - started;
  });
  return times.sort((a, b) => a - b)[10];
}

test('a line of 16,000 characters of digits, spaces, dots and hyphens is cut in a few milliseconds', () => {
  const units = [
    '0', '1 ', '1.', '1-', '1  ', '1..', '+', '+1', '+1 ', ' ', '.', '-', '123 ', '12 900  ', '0555 12 34 56, ',
    '1 .-', 'a1 234 ', '1:1 ',
  ];
  for (const unit of units) {
    const line = unit.repeat(Math.ceil(16_000 / unit.length));
    for (const text of [line, `${line}x`, `1${line}.`]) {
      const time = cutTime(text);
      assert.ok(time < 20, `${JSON.stringify(unit)}: ${time.toFixed(2)} ms per reading`);
    }
  }
});
