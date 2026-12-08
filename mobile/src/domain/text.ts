/** Small text helpers that screens need for Urdu (Task 9). */

const RTL_LETTER = /[֐-ࣿיִ-﷿ﹰ-﻿]/;
const LTR_LETTER = /[A-Za-z]/;

/** True when the first letter is Urdu/Arabic script, so the text must be shown right to left. */
export function isRtlText(text: string): boolean {
  for (const ch of text) {
    if (RTL_LETTER.test(ch)) return true;
    if (LTR_LETTER.test(ch)) return false;
  }
  return false;
}
