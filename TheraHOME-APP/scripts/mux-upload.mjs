#!/usr/bin/env node
// Uploads one lesson video to Mux and prints the SQL that points a day at it.
//
//   node scripts/mux-upload.mjs <product> <day> <vn|us|malay> <file.mp4>
//   node scripts/mux-upload.mjs neck-plus 1 vn ~/Movies/lessons/ngay-1.mp4
//
// Credentials: a Mux access token with "Mux Video: Read + Write", in
// TheraHOME-APP/.env.mux.local (git-ignored by `.env*.local`):
//   MUX_TOKEN_ID=...
//   MUX_TOKEN_SECRET=...
//
// It does not touch the database. The line it prints is run on purpose,
// by hand, because that line is the switch: the moment a day has a
// mux_playback_id every build that knows about Mux plays it from there.
// Setting it back to null returns the day to YouTube.
//
// Settings chosen for these lessons, and why:
//   video_quality "basic"   — encoding is free; "plus" bills per minute.
//   max_resolution_tier 1080p — the ceiling, not the delivery: the stream
//                              is adaptive and a phone on 3G gets less.
//   playback_policies public — the lessons are already public on YouTube.
import { readFileSync, statSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [product, dayArg, market, fileArg] = process.argv.slice(2);
const day = Number(dayArg);
if (!product || !Number.isInteger(day) || !['vn', 'us', 'malay'].includes(market) || !fileArg) {
  console.error('usage: node scripts/mux-upload.mjs <product> <day> <vn|us|malay> <file>');
  process.exit(2);
}
const file = resolve(fileArg.replace(/^~/, process.env.HOME ?? '~'));
if (!existsSync(file)) {
  console.error(`no such file: ${file}`);
  process.exit(2);
}

const envFile = join(dirname(fileURLToPath(import.meta.url)), '..', '.env.mux.local');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*(MUX_TOKEN_(?:ID|SECRET))\s*=\s*(.+?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
const { MUX_TOKEN_ID, MUX_TOKEN_SECRET } = process.env;
if (!MUX_TOKEN_ID || !MUX_TOKEN_SECRET) {
  console.error('MUX_TOKEN_ID / MUX_TOKEN_SECRET missing — put them in TheraHOME-APP/.env.mux.local');
  process.exit(2);
}
const auth = 'Basic ' + Buffer.from(`${MUX_TOKEN_ID}:${MUX_TOKEN_SECRET}`).toString('base64');

async function mux(path, init = {}) {
  const res = await fetch(`https://api.mux.com${path}`, {
    ...init,
    headers: { authorization: auth, 'content-type': 'application/json', ...(init.headers ?? {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Mux ${path} → ${res.status} ${JSON.stringify(body.error ?? body)}`);
  return body.data;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const passthrough = `${product}/day${day}/${market}`;
console.log(`Uploading ${file} (${(statSync(file).size / 1e6).toFixed(0)} MB) as ${passthrough}`);

const upload = await mux('/video/v1/uploads', {
  method: 'POST',
  body: JSON.stringify({
    cors_origin: '*',
    new_asset_settings: {
      playback_policies: ['public'],
      video_quality: 'basic',
      max_resolution_tier: '1080p',
      passthrough,
    },
  }),
});

// curl, not fetch: it streams a multi-gigabyte file from disk and shows a
// progress bar. The upload URL is single-use and carries its own signature.
const put = spawnSync('curl', ['--fail', '--progress-bar', '-o', '/dev/null', '-T', file, upload.url], { stdio: 'inherit' });
if (put.status !== 0) {
  console.error('upload failed');
  process.exit(1);
}

let assetId;
for (let i = 0; i < 120 && !assetId; i++) {
  await sleep(2500);
  assetId = (await mux(`/video/v1/uploads/${upload.id}`)).asset_id;
}
if (!assetId) throw new Error('Mux never created an asset for this upload');

let asset;
for (let i = 0; i < 720; i++) {
  asset = await mux(`/video/v1/assets/${assetId}`);
  if (asset.status === 'ready') break;
  if (asset.status === 'errored') throw new Error(`Mux could not process the file: ${JSON.stringify(asset.errors)}`);
  process.stdout.write(`\rprocessing… ${asset.status}   `);
  await sleep(5000);
}
if (asset.status !== 'ready') throw new Error('still processing after an hour — check the Mux dashboard');

const playbackId = asset.playback_ids?.find((p) => p.policy === 'public')?.id;
const minutes = (asset.duration / 60).toFixed(1);
console.log(`\nready: asset ${assetId}, ${minutes} min, ${asset.max_stored_resolution}`);
console.log(`stream: https://stream.mux.com/${playbackId}.m3u8`);
console.log('\nTo switch this day to Mux:');
console.log(
  `update public.program_days set mux_playback_id_${market} = '${playbackId}' ` +
    `where product_id = '${product}' and day_number = ${day};`,
);
