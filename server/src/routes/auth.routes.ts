import { Router } from 'express';
import {
  signIn, signUp, logout, unlinkProvider, me, providers,
  mobileSignIn, mobileSignUp, mobileExchange, mobileApple,
} from '@/controllers/auth.controller';

/** Auth — URL wiring (credentials + session bootstrap). */
export const authRoutes = Router();

authRoutes.post('/signin', signIn);
authRoutes.post('/signup', signUp);
authRoutes.post('/logout', logout);
authRoutes.post('/unlink', unlinkProvider);
authRoutes.get('/me', me);
authRoutes.get('/providers', providers);

// Native app: bearer-token sessions (no cookies; see csrf.ts NATIVE_AUTH_PATHS).
authRoutes.post('/mobile/signin', mobileSignIn);
authRoutes.post('/mobile/signup', mobileSignUp);
authRoutes.post('/mobile/exchange', mobileExchange);
authRoutes.post('/mobile/apple', mobileApple);
