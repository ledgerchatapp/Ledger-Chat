/**
 * The emergency folder of a production that does not exist, open, as `carpeta.mjs abrir` leaves it: node invented-production.mjs <new folder>
 * Its secrets are made here and good for nothing. Anybody opens an account with a passkey, as on ledgerchat.org. The one difference: here nobody is asked to
 * show that they are a person, nor for a document (PERSONHOOD_REQUIRED=off, the switch of the operator), because these are not. Those have tests of their own.
 */
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { newKey } from '../../scripts/wire/new-key.mjs';

const to = process.argv[2], hex = () => randomBytes(32).toString('hex'); fs.mkdirSync(to, { recursive: true, mode: 0o700 });
const alerts = () => { const { x, y, d } = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' }); return [Buffer.concat([Buffer.from([4]), Buffer.from(x, 'base64url'), Buffer.from(y, 'base64url')]).toString('base64url'), d]; };
const [open, shut] = alerts(), [relayOpen, relayShut] = alerts();
const all = {
  'humanity-ledger': {
    DATABASE_URL: 'postgresql://postgres:x@pgbouncer.railway.internal:6432/railway?pgbouncer=true', DATABASE_URL_UNPOOLED: 'postgresql://postgres:x@postgres.railway.internal:5432/railway', REDIS_URL: 'redis://default:x@redis.railway.internal:6379',
    JWT_SECRET: `${hex()}$a'"b `, NEXTAUTH_SECRET: hex(), ENCRYPTION_KEY: hex(), PII_ENCRYPTION_KEY: hex(), ENCLAVE_PIN_PEPPER: hex(), ENCLAVE_PIN_SECRET: hex(), PERSONHOOD_ID_SECRET: hex(), AGENT_KEY_PEPPER: hex(), ALPHA_INVITE_PEPPER: hex(),
    WIRE_JWT_PRIVATE_JWK: JSON.stringify((await newKey()).secret), NEXT_PUBLIC_VAPID_PUBLIC_KEY: open, VAPID_PRIVATE_KEY: shut, VAPID_EMAIL: 'mailto:trial@example.test',
    NEXT_PUBLIC_WIRE: 'on', NEXT_PUBLIC_WIRE_URL: 'wss://messages.example.test', PERSONHOOD_REQUIRED: 'off', NEXT_PUBLIC_LEDGER_RELAY: '1', NEXT_PUBLIC_LEDGER_RELAYS: 'https://relay.ledgerchat.org',
    MIGRATIONS_IN_PREDEPLOY: '1', STRICT_START: '1', RAILWAY_PROJECT_ID: 'invented', RAILWAY_ENVIRONMENT: 'production', PORT: '8080', CLOUDFLARE_TURN_KEY_ID: 'invented', CLOUDFLARE_TURN_API_TOKEN: 'invented', CLOUDFLARE_SFU_APP_ID: 'invented0', CLOUDFLARE_SFU_APP_TOKEN: 'invented',
  },
  Postgres: { DATABASE_URL: 'postgresql://postgres:x@postgres.railway.internal:5432/railway', PGPASSWORD: 'x' },
  // The copy for trials that lives beside it, with the same tables and nobody in it. Taking it for the other one would leave everybody out.
  'Postgres-prueba': { DATABASE_PUBLIC_URL: 'postgresql://postgres:other@trials.example.test:5432/railway' },
  relay: { RELAY_ALLOWED_ORIGINS: 'https://ledgerchat.org', RELAY_PUSH: '1', RELAY_VAPID_PUBLIC_KEY: relayOpen, RELAY_VAPID_PRIVATE_KEY: relayShut, RAILWAY_SERVICE_NAME: 'relay' },
};
for (const [name, v] of Object.entries(all)) fs.writeFileSync(path.join(to, `${name}.json`), `${JSON.stringify(v, null, 1)}\n`, { mode: 0o600 });
