import express, { Router } from 'express';
import { appleFormPost, startOAuth, startOAuthLink, oauthCallback } from '@/controllers/oauth.controller';

/** OAuth — URL wiring (start + provider callback + authenticated link start). */
export const oauthRoutes = Router();

oauthRoutes.get('/:provider', startOAuth);
oauthRoutes.get('/:provider/link', startOAuthLink);
oauthRoutes.get('/:provider/callback', oauthCallback);
// Apple answers the website flow with a form POST (exempt in csrf.ts).
oauthRoutes.post('/apple/callback', express.urlencoded({ extended: false, limit: '16kb' }), appleFormPost);
