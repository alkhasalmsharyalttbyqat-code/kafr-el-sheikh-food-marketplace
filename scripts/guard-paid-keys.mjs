#!/usr/bin/env node
/**
 * Zero-cost guard.
 *
 * Fails the build when a paid-provider credential or a service_role key leaks
 * into the repository, so the "free-first" policy is enforced by CI and not by
 * discipline alone.
 */
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative, extname } from 'node:path';

const ROOT = process.cwd();

const SKIP_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'coverage',
  '.turbo',
  '.expo',
  '.temp',
  'docs',
]);
const SKIP_FILES = new Set(['scripts/guard-paid-keys.mjs', 'pnpm-lock.yaml']);
const TEXT_EXT = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.yaml',
  '.yml',
  '.toml',
  '.sql',
  '.sh',
  '.env',
  '.example',
  '.md',
  '.txt',
  '.html',
  '.css',
]);

const SECRET_PATTERNS = [
  { name: 'Stripe live key', re: /sk_live_[0-9a-zA-Z]{16,}/ },
  { name: 'AWS access key id', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: 'SendGrid key', re: /\bSG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}\b/ },
  { name: 'OpenAI-style key', re: /\bsk-[A-Za-z0-9]{20,}\b/ },
  { name: 'Slack token', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'GitHub token', re: /\bgh[pousr]_[A-Za-z0-9]{36}\b/ },
  { name: 'Private key block', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

const PAID_ENV = [
  'OPENAI_API_KEY',
  'ANTHROPIC_API_KEY',
  'STRIPE_SECRET_KEY',
  'TWILIO_AUTH_TOKEN',
  'GOOGLE_MAPS_API_KEY',
  'MAPBOX_ACCESS_TOKEN',
  'AWS_SECRET_ACCESS_KEY',
];

function decodeJwtPayload(token) {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    const rel = relative(ROOT, full);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      yield* walk(full);
      continue;
    }
    if (SKIP_FILES.has(rel)) continue;
    if (!TEXT_EXT.has(extname(entry.name)) && !entry.name.startsWith('.env')) continue;
    const info = await stat(full);
    if (info.size > 512 * 1024) continue;
    yield { full, rel };
  }
}

const findings = [];

for await (const { full, rel } of walk(ROOT)) {
  const text = await readFile(full, 'utf8');
  const lines = text.split('\n');

  for (const [i, line] of lines.entries()) {
    for (const { name, re } of SECRET_PATTERNS) {
      if (re.test(line)) findings.push(`${rel}:${i + 1} ${name}`);
    }
    for (const key of PAID_ENV) {
      if (new RegExp(`\\b${key}\\b`).test(line))
        findings.push(`${rel}:${i + 1} paid provider env: ${key}`);
    }
    if (/\bSUPABASE_SERVICE_ROLE(_KEY)?\b/.test(line)) {
      findings.push(`${rel}:${i + 1} service_role reference outside docs`);
    }
    for (const m of line.matchAll(
      /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
    )) {
      const payload = decodeJwtPayload(m[0]);
      if (payload && payload.role === 'service_role') {
        findings.push(`${rel}:${i + 1} JWT with role=service_role`);
      }
    }
  }
}

if (findings.length > 0) {
  console.error('Zero-cost / secret guard failed:\n');
  for (const f of findings) console.error(`  - ${f}`);
  console.error('\nRemove the credential, or use the documented placeholder in .env.example.');
  process.exit(1);
}

console.info('Zero-cost guard passed: no paid-provider credentials or service_role keys found.');
