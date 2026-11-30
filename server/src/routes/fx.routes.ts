import { Router } from 'express';
import { fxConvert, fxRates } from '@/controllers/fx.controller';

/** Exchange rates — URL wiring. */
export const fxRoutes = Router();

fxRoutes.post('/rates', fxRates);
fxRoutes.post('/convert', fxConvert);
