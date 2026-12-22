// The inline runs of an answer as elements: bold, italic, code and links, shared by the blocks that hold text
// (paragraphs, lists, table cells), with the caret that follows the last run while the answer streams. A link
// labelled with its address carries dir="ltr", which also isolates it, so an address reads host first in a Hebrew
// answer and a U+202E that the answer writes before it leaves the address in its written order. Its segments in
// another script are drawn in a <bdi>, which isolates them with no invisible character in the text a visitor copies.
// So are the phone numbers and the amounts written with spaces that numberOrder.ts finds in a text.

import type { ReactNode } from 'react';
import { onSite } from './answerInline.ts';
import type { InlineRun } from './answerInline.ts';
import { numberPieces } from './numberOrder.ts';

function NumberedText({ text }: { text: string }) {
  return numberPieces(text).map((piece, index) => (piece.isolated ? <bdi key={index}>{piece.text}</bdi> : piece.text));
}

function Run({ run }: { run: InlineRun }) {
  switch (run.kind) {
    case 'strong':
      return <strong><Runs runs={run.runs} caret={null} /></strong>;
    case 'em':
      return <em><Runs runs={run.runs} caret={null} /></em>;
    case 'code':
      return <code>{run.text}</code>;
    case 'link': {
      const external = !onSite(run.href);
      return (
        <a
          href={run.href}
          dir={run.address ? 'ltr' : undefined}
          target={external ? '_blank' : undefined}
          rel={external ? 'noreferrer' : undefined}
        >
          <Runs runs={run.runs} caret={null} />
        </a>
      );
    }
    default:
      return run.isolated ? <bdi>{run.text}</bdi> : <NumberedText text={run.text} />;
  }
}

export function Runs({ runs, caret }: { runs: InlineRun[]; caret: ReactNode }) {
  return <>{runs.map((run, index) => <Run key={index} run={run} />)}{caret}</>;
}
