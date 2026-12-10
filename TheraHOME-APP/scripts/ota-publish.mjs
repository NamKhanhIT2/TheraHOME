#!/usr/bin/env node
// Publish an OTA update to the `production` channel, and refuse to publish a
// bundle that would not start.
//
//   node scripts/ota-publish.mjs <ios|android|all> "what changed"
//   node scripts/ota-publish.mjs <ios|android|all> --check-only   (export + check, publish nothing)
//
// Why not plain `eas update`: since SDK 55 it requires --environment, and with
// that flag eas-cli runs the bundler with EXPO_NO_DOTENV=1. .env is never
// read, every process.env.EXPO_PUBLIC_* compiles to undefined, and
// src/lib/supabase.ts throws "Missing EXPO_PUBLIC_SUPABASE_URL" on start.
// That exact bundle went to production on 2026-12-10 (update group e717c58f)
// and had to be rolled back. This script exports the bundle itself with .env
// loaded, checks the bytes, and only then hands the folder to
// `eas update --skip-bundler`.
//
// Hermes bytecode keeps ASCII strings as ASCII and anything with a non-ASCII
// character as UTF-16LE (the "Missing EXPO_PUBLIC… — check .env" message has
// an em dash), so every check looks for both encodings.

import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [platform, message] = process.argv.slice(2);
const checkOnly = message === '--check-only';
if (!['ios', 'android', 'all'].includes(platform ?? '') || !message) {
  console.error('usage: node scripts/ota-publish.mjs <ios|android|all> "what changed" | --check-only');
  process.exit(2);
}

// .env.local carries QA-only switches (EXPO_PUBLIC_POSE_DEMO=1 feeds the
// training screen a fake body). Expo would layer it over .env; customers must
// never get it, so its mere presence stops the publish.
if (existsSync(path.join(root, '.env.local'))) {
  fail('.env.local exists — it holds QA switches. Move it away and run again.');
}

const env = {};
for (const line of readFileSync(path.join(root, '.env'), 'utf8').split('\n')) {
  const m = line.match(/^\s*(EXPO_PUBLIC_[A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if (m) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
}
for (const key of ['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY']) {
  if (!env[key]) fail(`.env has no ${key}`);
}

const run = (cmd, args, extraEnv = {}) =>
  execFileSync(cmd, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...extraEnv } });

// The runtime baked into ios/ and android/ must equal app.json's version.
run('npm', ['run', '-s', 'test:ota']);

const out = mkdtempSync(path.join(tmpdir(), 'therahome-ota-'));
try {
  // --clear: Metro's transform cache does not key on EXPO_PUBLIC_* values, so a
  // warm cache from an earlier export without .env hands back the broken
  // module even though the variables are set now. Seen 2026-12-10.
  run(
    'npx',
    ['expo', 'export', '--clear', '--platform', platform, '--output-dir', out, '--dump-assetmap', '--dump-sourcemap'],
    { ...env, EXPO_NO_DOTENV: '1' },
  );

  const bundles = [];
  for (const p of ['ios', 'android']) {
    const dir = path.join(out, '_expo', 'static', 'js', p);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) if (f.endsWith('.hbc') || f.endsWith('.js')) bundles.push(path.join(dir, f));
  }
  if (bundles.length === 0) fail('the export produced no bundle');

  const has = (bytes, text) =>
    bytes.includes(Buffer.from(text, 'utf8')) || bytes.includes(Buffer.from(text, 'utf16le'));
  for (const file of bundles) {
    const bytes = readFileSync(file);
    const name = path.relative(out, file);
    if (has(bytes, 'Missing EXPO_PUBLIC_SUPABASE_URL')) fail(`${name} still throws on missing config`);
    if (!has(bytes, env.EXPO_PUBLIC_SUPABASE_URL)) fail(`${name} does not contain the Supabase URL`);
    console.log(`checked ${name}: Supabase URL inlined, no missing-config throw`);
  }

  if (checkOnly) {
    console.log('--check-only: nothing published');
  } else run('npx', [
    '-y', 'eas-cli@latest', 'update',
    '--skip-bundler', '--input-dir', out,
    '--channel', 'production', '--environment', 'production',
    '--platform', platform, '--message', message, '--non-interactive',
  ]);
} finally {
  rmSync(out, { recursive: true, force: true });
}

function fail(why) {
  console.error(`ota-publish: ${why}`);
  process.exit(1);
}
