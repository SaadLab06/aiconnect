// The numbers of an answer that a right to left text would draw out of order. Between Arabic or Hebrew words the
// browser lays out the groups of `0555 12 34 56` from right to left and moves the plus of `+213555123456` to its
// other end. A phone number and an amount whose thousands are set apart by spaces are cut out of the text here, for
// AnswerRuns.tsx to draw each in a <bdi>: it holds no letter, so the browser draws it left to right. Any other
// number, such as a date or a list of sizes, stays in the text.

export interface NumberPiece {
  text: string;
  // Whether the piece is a number to draw apart from the text around it.
  isolated?: true;
}

// A whole number with every group that follows it after one separator, so none is judged or cut halfway. Each
// character can be read in one way only, so a long line is read once.
const NUMBER = /\+?\d+(?:[.,]\d+)*(?:[ \u00a0\u202f-]\d+(?:[.,]\d+)*)*/g;
// What a number inside a code, a path or a date follows.
const JOINED_BEFORE = /[A-Za-z\d.,/-]/;
// The minutes of a time, whose hour the number took from a date before it, as in `01-12-2026 14:30`.
const MINUTES_AFTER = /^:\d/;
const PHONE_START = /^[+0]/;
// Eight digits may be a date, as in `01-12-2026`.
const PHONE_DIGITS = 9;
const GROUPED_AMOUNT = /^\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?$/;

function isPhone(number: string): boolean {
  return PHONE_START.test(number) && !/[.,]/.test(number) && number.replace(/\D/g, '').length >= PHONE_DIGITS;
}

/** The text cut around its phone numbers and grouped amounts, or whole in one piece when it holds none. */
export function numberPieces(text: string): NumberPiece[] {
  const pieces: NumberPiece[] = [];
  let end = 0;
  for (const { 0: number, index } of text.matchAll(NUMBER)) {
    const after = index + number.length;
    const joined = JOINED_BEFORE.test(text.charAt(index - 1)) || MINUTES_AFTER.test(text.slice(after, after + 2));
    if (!joined && (isPhone(number) || GROUPED_AMOUNT.test(number))) {
      if (index > end) {
        pieces.push({ text: text.slice(end, index) });
      }
      pieces.push({ text: number, isolated: true });
      end = after;
    }
  }
  if (end < text.length || pieces.length === 0) {
    pieces.push({ text: text.slice(end) });
  }
  return pieces;
}
