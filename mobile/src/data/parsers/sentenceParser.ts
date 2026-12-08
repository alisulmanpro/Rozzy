/**
 * Strategy (Task 7): how a sentence becomes items. Today only the server parser exists;
 * Task 14 adds an offline one with the same interface, and the app picks one at runtime.
 */
import { parseSentence } from '@/data/api/client';
import type { ParseResponse } from '@/domain/nlu';

export interface SentenceParser {
  readonly name: string;
  parse(text: string): Promise<ParseResponse>;
}

export const serverParser: SentenceParser = {
  name: 'server',
  parse: parseSentence,
};
