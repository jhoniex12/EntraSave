import { z } from 'zod';
import { isSupportedCurrency } from '@/utils/currencies';

/** Exchange rates — Zod validation layer. */
const currency = z
  .string()
  .trim()
  .length(3)
  .toUpperCase()
  .refine(isSupportedCurrency, { message: 'Unsupported currency' });

export const FxRatesSchema = z.object({ base: currency.optional() }).strict();
export type FxRatesInput = z.infer<typeof FxRatesSchema>;

export const FxConvertSchema = z.object({
  amount: z.string().trim().regex(/^\d{1,15}(\.\d{1,4})?$/, 'Invalid amount'),
  from: currency,
  to: currency,
}).strict();
export type FxConvertInput = z.infer<typeof FxConvertSchema>;
