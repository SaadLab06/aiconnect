// The numbers of an answer that a right to left text would draw out of order. Between Arabic or Hebrew words the
// browser lays out the groups of `0555 12 34 56` from right to left and moves the plus of `+213555123456` to its
// other end. A phone number and an amount whose thousands are set apart by spaces are cut out of the text here, for
// AnswerRuns.tsx to draw each in a <bdi>: it holds no letter, so the browser draws it left to right. A number missed
// here looks as it would without this file, but two numbers cut out as one change places, such as a date and the
// count after it. So a number is cut out only when the whole of it is written as a phone number or an amount is.

export interface NumberPiece {
  text: string;
  // Whether the piece is a number to draw apart from the text around it.
  isolated?: true;
}

// A number with every number that one space, one hyphen or a sign joins to it, so none is judged or cut halfway: the
// whole of `01-12-2026 10` or of `14:30 100` is neither a phone number nor an amount. Each character can be read in
// one way only, so a long line is read once.
const NUMBER = /\+?\d+(?:[.,:/]\d+)*(?:[ \u00a0\u202f\u2010\u2011-]\d+(?:[.,:/]\d+)*)*/g;
// What makes a number part of a code, a size or a percentage: `AB12 900`, `15 128GB`, `10 100%`.
const JOINED_BEFORE = /[\w.,/%\u066a×#\u2010\u2011-]/;
const JOINED_AFTER = /[\w%\u066a×]/;
// An amount under a billion, with the same space between its groups. Two or three numbers side by side may have this
// form too, such as the sizes `100 200 300`: nothing in the text tells them apart, so they are read as an amount, what
// the form usually is. A longer row stays in the text.
const GROUPED_AMOUNT = /^[1-9]\d{0,2}([ \u00a0\u202f])\d{3}(?:\1\d{3})?(?:[.,]\d+)?$/;
// What a phone number starts with: the 0 of its own country, or a country code. A code of two or three digits never
// starts with 1 or 7, so neither the age +18 nor the order 00123 is one.
const PHONE_START = /^(?:0|(?:\+|00)(?:[17]|[2-689]\d{1,2})[ -])(?=[1-9])/;
// The digits in each group after that start, in the forms Google's libphonenumber lists from the numbering plans:
// `0555 12 34 56` and `+213 555 12 34 56` are both 3 2 2 2. The sizes `02 04 06 08 10` have the form of the phone
// number `05 55 12 34 56`, so they are read as one, what the form usually is.
const PHONE_GROUPS = /^(?:1 2 2 2 2|[23] 2 2 2|[123] 3 2 2|[13] 3 3|[123] 3 4|[12] 4 4|[23] 6|4 [56]|[123] [78])$/;
// The forms read only after a country code, the last two with no space in the number: after a 0 they may be a list of
// codes, such as `010 020 030`.
const PHONE_GROUPS_ABROAD = /^(?:2 3 3|3 4 4|4 4|5 5|[89]|1[0-2])$/;
// A month and its year, which have the form of `02 2345 6789` with the number after them: `01-2026 1500`.
const MONTH = /^\d[ -](?:19|20)\d\d[ -]/;

function isPhone(number: string): boolean {
  const written = number.replace(/[\u00a0\u202f]/g, ' ').replace(/[\u2010\u2011]/g, '-');
  const start = PHONE_START.exec(written)?.[0];
  if (!start) {
    return /^\+\d{9,15}$/.test(written);
  }
  const rest = written.slice(start.length);
  const groups = rest.replace(/\d+/g, (group) => String(group.length)).replace(/-/g, ' ');
  if (start !== '0') {
    return PHONE_GROUPS.test(groups) || PHONE_GROUPS_ABROAD.test(groups);
  }
  // Hyphens and spaces come together in a phone number that ends on four digits, as in `054-123 4567`. Elsewhere the
  // hyphens are those of a date or of hours, as in `0123 01-12-26`.
  const mixed = rest.includes(' ') && rest.includes('-');
  return PHONE_GROUPS.test(groups) && !MONTH.test(rest) && (!mixed || groups.endsWith(' 4'));
}

/** The text cut around its phone numbers and grouped amounts, or whole in one piece when it holds none. */
export function numberPieces(text: string): NumberPiece[] {
  const pieces: NumberPiece[] = [];
  let end = 0;
  for (const { 0: number, index } of text.matchAll(NUMBER)) {
    const after = index + number.length;
    const joined = JOINED_BEFORE.test(text.charAt(index - 1)) || JOINED_AFTER.test(text.charAt(after));
    if (!joined && (GROUPED_AMOUNT.test(number) || isPhone(number))) {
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
