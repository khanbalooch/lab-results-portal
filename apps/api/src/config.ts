import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';

const repoRoot = resolve(import.meta.dirname, '../../..');

export const config = {
  port: Number(process.env.API_PORT ?? 4000),
  dbPath: process.env.DB_PATH ?? resolve(repoRoot, 'data/portal.sqlite'),
  referenceRangesPath:
    process.env.REFERENCE_RANGES_PATH ??
    resolve(repoRoot, 'Lab_Results_Assessment_Data/reference_ranges.json'),
  // Without a configured secret, sessions simply end when the API restarts.
  sessionSecret: process.env.SESSION_SECRET ?? randomBytes(32).toString('hex'),
  // Set to true behind HTTPS. A Secure cookie would not work on http://localhost.
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  webOrigins: (
    process.env.WEB_ORIGINS ?? 'http://localhost:3000,http://127.0.0.1:3000'
  ).split(','),
};
