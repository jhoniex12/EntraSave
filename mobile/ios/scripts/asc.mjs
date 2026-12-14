#!/usr/bin/env node
// App Store Connect API helper for EntraSave.
//
//   node mobile/ios/scripts/asc.mjs GET  /v1/apps?filter[bundleId]=com.entrasave.app
//   node mobile/ios/scripts/asc.mjs POST /v1/betaGroups @body.json
//
// Needs the EntraSave team key (never committed):
//   ASC_KEY_FILE   path to AuthKey_<id>.p8
//   ASC_KEY_ID     key id
//   ASC_ISSUER_ID  issuer id
// Prints the JSON response; exits non-zero on an HTTP error.
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const [method = 'GET', path, bodyArg] = process.argv.slice(2);
const { ASC_KEY_FILE, ASC_KEY_ID, ASC_ISSUER_ID } = process.env;
if (!path || !ASC_KEY_FILE || !ASC_KEY_ID || !ASC_ISSUER_ID) {
  console.error('usage: ASC_KEY_FILE=... ASC_KEY_ID=... ASC_ISSUER_ID=... asc.mjs METHOD /v1/path [json|@file]');
  process.exit(2);
}

const now = Math.floor(Date.now() / 1000);
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const unsigned = `${encode({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' })}.${encode({ iss: ASC_ISSUER_ID, iat: now, exp: now + 1200, aud: 'appstoreconnect-v1' })}`;
const signature = sign('sha256', Buffer.from(unsigned), {
  key: createPrivateKey(readFileSync(ASC_KEY_FILE, 'utf8')),
  dsaEncoding: 'ieee-p1363',
}).toString('base64url');

const body = bodyArg ? (bodyArg.startsWith('@') ? readFileSync(bodyArg.slice(1), 'utf8') : bodyArg) : undefined;
const response = await fetch(`https://api.appstoreconnect.apple.com${path}`, {
  method: method.toUpperCase(),
  headers: { authorization: `Bearer ${unsigned}.${signature}`, ...(body ? { 'content-type': 'application/json' } : {}) },
  body,
});
const text = await response.text();
console.log(text || `{"status":${response.status}}`);
if (!response.ok) process.exit(1);
