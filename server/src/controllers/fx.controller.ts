import { defineRoute } from '@/utils/define-route';
import { fxService } from '@/services/fx.service';
import { FxConvertSchema, FxRatesSchema } from '@/schemas/fx.schema';

/**
 * Exchange rates — controllers. Read-only, estimate-only conversions used by the
 * UI (e.g. prefilling the received amount of a cross-currency transfer). Rates
 * are public market data, but the endpoints stay behind auth like the rest of
 * the API.
 */
export const fxRates = defineRoute({
  name: 'fx.rates',
  permission: 'transactions.read',
  rateLimit: 'fx.read',
  schema: FxRatesSchema,
  handler: ({ ctx, input }) => fxService.rates(input.base ?? ctx.baseCurrency),
  audit: false,
});

export const fxConvert = defineRoute({
  name: 'fx.convert',
  permission: 'transactions.read',
  rateLimit: 'fx.read',
  schema: FxConvertSchema,
  handler: ({ input }) => fxService.convert(input.amount, input.from, input.to),
  audit: false,
});
