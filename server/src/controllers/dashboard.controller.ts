import { z } from 'zod';
import { defineRoute } from '@/utils/define-route';
import { dashboardService } from '@/services/dashboard.service';
import { LocalMonthSchema } from '@/utils/current-month';

/**
 * Dashboard — controller (docs/ARCHITECTURE.md §8, §10). Read-only summary,
 * owner-scoped via ctx.userId.
 */
export const dashboardSummary = defineRoute({
  name: 'dashboard.summary',
  permission: 'transactions.read',
  rateLimit: 'transaction.list',
  schema: z.object({
    accountId: z.string().cuid().optional(),
    // Any past year can be shown; month is 0-based, as elsewhere in the API.
    year: z.number().int().min(2000).max(2100).optional(),
    month: z.number().int().min(0).max(11).optional(),
    // Also return the all-time figures (they cost extra queries, so opt in).
    allTime: z.boolean().optional(),
    // The caller's own current month: decides what "today" and "this month" mean.
    localMonth: LocalMonthSchema.optional(),
  }).strict(),
  handler: ({ ctx, input }) => dashboardService.getSummary(ctx, input),
  audit: false,
});
