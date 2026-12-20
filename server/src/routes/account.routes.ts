import { Router } from 'express';
import {
  listAccounts,
  accountSummary,
  accountBalances,
  createAccount,
  updateAccount,
  reorderAccounts,
  deleteAccount,
} from '@/controllers/account.controller';

/** Accounts — URL wiring. Controllers hold the policy + logic. */
export const accountRoutes = Router();

accountRoutes.post('/list', listAccounts);
accountRoutes.post('/summary', accountSummary);
accountRoutes.post('/balances', accountBalances);
accountRoutes.post('/create', createAccount);
accountRoutes.post('/update', updateAccount);
accountRoutes.post('/reorder', reorderAccounts);
accountRoutes.post('/delete', deleteAccount);
