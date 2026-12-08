/**
 * What the server may send back, checked at the door (Task 13).
 * A wrong shape becomes ApiError('badResponse') instead of a crash three screens later.
 */
import { z } from 'zod';

import type { ParseResponse } from '@/domain/nlu';

const unit = z.enum(['kg', 'g', 'L', 'dozen', 'piece', 'packet', 'pao', 'chhatank', 'seer', 'mann', 'ton']);

const parsedItem = z.object({
  product: z.string(),
  surface: z.string().nullish(),
  qty: z.number().nullable(),
  unit: unit.nullable(),
  price: z.number().nullable(),
  price_type: z.enum(['per_unit', 'total']).nullable(),
  price_per: unit.nullable(),
  qty_base: z.object({ value: z.number(), unit: z.string() }).nullable(),
  unit_price: z.object({ value: z.number(), per: z.string() }).nullable(),
  line_total: z.number().nullable(),
  confidence: z.number(),
  needs_review: z.boolean(),
});

export const parseResponseSchema = z.object({
  text: z.string(),
  language_guess: z.enum(['Roman_Urdu', 'Roman_Punjabi']),
  language_confidence: z.number(),
  items: z.array(parsedItem),
  needs_review: z.boolean(),
  truncated: z.boolean().optional(),
});

export const healthSchema = z.object({
  status: z.string(),
  model: z.string().optional(),
  model_version: z.string().optional(),
});

/** Compile-time check that the schema and the TypeScript type agree. */
export const _typeCheck = (r: z.infer<typeof parseResponseSchema>): ParseResponse => r;
