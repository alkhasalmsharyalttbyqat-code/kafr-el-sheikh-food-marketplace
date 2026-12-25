#!/usr/bin/env node
/**
 * Regenerates src/database.types.ts from the local Supabase stack.
 *
 * The previous shell redirect (`supabase gen types > file`) truncated the file
 * before the CLI ran, so any failure left an empty — but valid-looking — module
 * that broke every type import. Here the output goes to a temp file next to the
 * target and only replaces it after it passes `assertComplete`.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const TARGET = resolve(here, '../src/database.types.ts');
const TEMP = join(dirname(TARGET), '.database.types.tmp.ts');
const CLI = ['dlx', 'supabase@2.122.1', 'gen', 'types', 'typescript', '--local'];

const MIN_BYTES = 2000;
const MIN_TABLES = 10;
const MARKERS = ['export type Json', 'export type Database', 'Tables: {'];

/** Throws unless `contents` looks like a complete `supabase gen types` output. */
export function assertComplete(contents) {
  if (typeof contents !== 'string' || contents.trim() === '') {
    throw new Error('generated types are empty');
  }
  if (Buffer.byteLength(contents) < MIN_BYTES) {
    throw new Error(`generated types are only ${Buffer.byteLength(contents)} bytes`);
  }
  const missing = MARKERS.filter((marker) => !contents.includes(marker));
  if (missing.length > 0) {
    throw new Error(`generated types are missing ${missing.join(', ')}`);
  }
  const tables = contents.match(/Row: \{/g)?.length ?? 0;
  if (tables < MIN_TABLES) {
    throw new Error(`generated types describe only ${tables} tables`);
  }
}

function main() {
  const result = spawnSync('pnpm', CLI, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

  if (result.error) throw result.error;
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || '').trim();
    throw new Error(`supabase gen types failed (exit ${result.status}): ${detail}`);
  }

  assertComplete(result.stdout);

  const current = (() => {
    try {
      return readFileSync(TARGET, 'utf8');
    } catch {
      return null;
    }
  })();

  if (current === result.stdout) {
    console.info('database types unchanged');
    return;
  }

  writeFileSync(TEMP, result.stdout);
  renameSync(TEMP, TARGET);
  console.info(`database types written to ${TARGET}`);
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (invokedDirectly) {
  try {
    main();
  } catch (error) {
    rmSync(TEMP, { force: true });
    console.error(`db:types aborted, ${TARGET} left untouched: ${error.message}`);
    process.exitCode = 1;
  }
}
