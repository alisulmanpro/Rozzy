/**
 * Task 4 (B11): one sentence can hold several items ("ata, chawal aur do kilo cheeni").
 * Before, the app asked about the first unsure item and threw the sure ones away, and it could mix up
 * which quantity belonged to which item. Now one `TurnState` carries everything from that sentence:
 *   staged     items that were clear (added at the end)
 *   questions  items that need "haan / nahi / which one?", asked one by one, each with ITS OWN quantity, unit and price
 *   notFound   things that are not in the shop (offered as a custom item, one at a time)
 *   skipped    items that cannot be used as said (wrong unit, bad rate): not added, the shopkeeper is told
 */
import type { ProductRecord } from '@/core/database/repositories/productRepository';
import type { PendingCartItem } from '@/shared/utils/pendingCartBridge';
import { matchParsedItemToProduct } from '@/shared/utils/productMatcher';
import {
  buildPendingItem,
  describePendingItem,
  interpretClarificationReply,
} from '@/shared/utils/voiceCart';
import type { ParsedItem } from '@/types';

export interface Question {
  /** What was said for this item: quantity, unit, price. Used when the shopkeeper answers. */
  item: ParsedItem;
  candidates: ProductRecord[];
  message: string;
}

export interface NotFoundItem {
  item: ParsedItem;
  spokenName: string | null;
  /** What the app says when it opens the "new item" form for this one. */
  intro: string;
}

export interface TurnState {
  staged: PendingCartItem[];
  questions: Question[];
  notFound: NotFoundItem[];
  skipped: string[];
}

export type TurnStep =
  | { kind: 'ask'; message: string }
  | { kind: 'custom'; item: ParsedItem; spokenName: string | null; message: string }
  | { kind: 'done'; items: PendingCartItem[]; message: string }
  | { kind: 'nothing'; message: string };

/** Matches every item the NLU found against the shop's products and sorts them (see the file comment). */
export function startTurn(items: readonly ParsedItem[], catalogue: ProductRecord[]): TurnState {
  const turn: TurnState = { staged: [], questions: [], notFound: [], skipped: [] };

  for (const item of items) {
    const match = matchParsedItemToProduct(item, catalogue);

    switch (match.status) {
      case 'exact':
        if (match.product && match.unit && match.pricing) {
          turn.staged.push({
            product: match.product,
            quantityMilli: match.quantityMilli,
            unit: match.unit,
            pricing: match.pricing,
          });
        }
        break;

      case 'not_found':
        turn.notFound.push({
          item,
          spokenName: match.spokenName,
          intro: `${match.spokenName ? `${match.spokenName} ` : 'Yeh cheez '}aap ke products mein nahi mili. Naam aur rate likh kar naya item bana lein.`,
        });
        break;

      case 'ambiguous':
      case 'needs_review':
        if (match.candidateProducts.length > 0) {
          turn.questions.push({
            item,
            candidates: match.candidateProducts,
            message: match.clarificationMessage ?? '',
          });
        }
        break;

      default:
        // incompatible_unit, invalid_price: cannot be fixed with a yes or no
        if (match.clarificationMessage) turn.skipped.push(match.clarificationMessage);
    }
  }

  return turn;
}

export interface AnswerResult {
  turn: TurnState;
  /** false when the reply did not pick anything: the same question is asked again. */
  understood: boolean;
}

/** Applies the shopkeeper's reply to the first open question. */
export function answerQuestion(turn: TurnState, reply: string): AnswerResult {
  const [question, ...rest] = turn.questions;
  if (!question) return { turn, understood: true };

  const answer = interpretClarificationReply(reply, question.candidates);

  if (answer.kind === 'product') {
    const line = buildPendingItem(answer.product, question.item);

    return {
      understood: true,
      turn: line
        ? { ...turn, questions: rest, staged: [...turn.staged, line] }
        : {
            ...turn,
            questions: rest,
            skipped: [
              ...turn.skipped,
              `${answer.product.name} ki quantity ya rate samajh nahi aaya. Baraye meherbani poori baat dobara batayein.`,
            ],
          },
    };
  }

  if (answer.kind === 'no') {
    // none of the suggestions is meant -> a new item, with what was said
    return {
      understood: true,
      turn: {
        ...turn,
        questions: rest,
        notFound: [
          {
            item: question.item,
            spokenName: question.item.surface?.trim() || null,
            intro: 'Theek hai, naya item bana lete hain.',
          },
          ...turn.notFound,
        ],
      },
    };
  }

  return { turn, understood: false };
}

/** What to say when the answer was not clear. */
export function retryMessage(turn: TurnState): string {
  const question = turn.questions[0];
  if (!question) return 'Samajh nahi aayi. Dobara batayein.';

  const names = question.candidates.map((candidate) => candidate.name).join(' ya ');

  return question.candidates.length === 1
    ? `Samajh nahi aayi. ${names}? Haan ya nahi bolein.`
    : `Samajh nahi aayi. Baraye meherbani batayein: ${names}?`;
}

/** The next thing to do: ask a question, open the new-item form, or finish. */
export function nextStep(turn: TurnState): TurnStep {
  const skippedText = turn.skipped.join(' ');

  const question = turn.questions[0];
  if (question) return { kind: 'ask', message: question.message };

  const missing = turn.notFound[0];
  if (missing) {
    const rest = turn.notFound.length > 1 ? ' Baqi cheezein baad mein dobara bolein.' : '';

    return {
      kind: 'custom',
      item: missing.item,
      spokenName: missing.spokenName,
      message: `${missing.intro}${rest}`,
    };
  }

  if (turn.staged.length > 0) {
    const summary = turn.staged.map(describePendingItem).join(', ');

    return {
      kind: 'done',
      items: turn.staged,
      message: `${summary} bill mein shaamil kar diye hain. Bill screen par check karein.${skippedText ? ` ${skippedText}` : ''}`,
    };
  }

  return {
    kind: 'nothing',
    message: skippedText || 'Koi product match nahi hua. Baraye meherbani dobara batayein.',
  };
}
