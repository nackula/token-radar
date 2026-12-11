// Token Ledger — make.fun token-radar-01 entry (Node 22, standard library only).
//
// Reads the sealed snapshot, runs dashboard/model.js (the same file the page
// runs in the browser, so board.json and the screen cannot drift), writes
// board.json and data.js, copies the dashboard, decodes the screenshots and
// writes the dossier last.
//
// Local run:  MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
//
// Why the model lives in dashboard/: the judge reads the dashboard's source,
// so the model belongs where it can be audited, not hidden in a build script.
// This file is only plumbing — every claim the entry makes is computed in
// dashboard/model.js and recomputed by the page from the raw snapshot rows.
// Deterministic throughout: no clock, no unseeded random, sorted directory
// reads, and two runs write byte-identical output. The board ranks by implied
// expected value (value if it launches x odds x 0.6 haircut), with bootstrap
// rank ranges; the model file states every test a term had to pass.

import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const model = createRequire(import.meta.url)('./dashboard/model.js');

/* The gate's own caps: the text cap shapes the dossier, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DASHBOARD_CAPS = { max_files: 400, max_bytes: 4_194_304 };
const PLAIN_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token ledger: no snapshot at ${inputFile}\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const snapshot = JSON.parse(readFileSync(inputFile, 'utf8'));
const radar = model.buildRadar(snapshot);

/* Refuse to hand in a board our own checks reject: the ledger must sum to
   the snapshot, the watchlist must be covered, ranks must run 1..N with the
   value never rising, no live token may be ranked, and every farm step must
   fit the gate's length. These are the same ticks the page prints. */
const failed = model.selfChecks(radar, radar.checksum).filter(([, ok]: [string, boolean]) => !ok);
if (failed.length || radar.board.length < 100) {
  process.stderr.write(`token ledger: self-check failed: ${failed.map(([t]: [string]) => t).join('; ')}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: radar.board })}\n`);
/* The page gets the raw snapshot, not our answers: it rebuilds the board
   itself and compares its checksum against this one. */
writeFileSync(join(out, 'data.js'),
  `window.SNAPSHOT=${JSON.stringify(snapshot)};\nwindow.BOARD_CHECKSUM=${JSON.stringify(radar.checksum)};\n`);

function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

/* Screenshots travel as one line of base64 text each (the GitHub push route
   for this repo carries UTF-8 only) and become real PNGs here. Plain image
   files are copied through untouched, so the repo works either way. */
function writeScreenshots(from: string, to: string): string[] {
  mkdirSync(to, { recursive: true });
  const written: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.') || !statSync(join(from, name)).isFile()) continue;
    if (name.endsWith('.b64')) {
      const image = name.slice(0, -4);
      writeFileSync(join(to, image), Buffer.from(readFileSync(join(from, name), 'utf8').trim(), 'base64'));
      written.push(image);
    } else if (/\.(png|jpg|jpeg)$/i.test(name)) {
      copyFileSync(join(from, name), join(to, name));
      written.push(name);
    }
  }
  return written;
}

const page = copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = writeScreenshots(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3 || shots.some((n) => !PLAIN_NAME.test(n))) {
  process.stderr.write(`token ledger: screenshots must be 3 plainly named images, got ${shots.join(', ')}\n`);
  process.exit(1);
}

/* Make the output readable by whoever grades it — the contents only, never
   the output directory itself, which the grader mounts and owns. */
function chmodContents(dir: string): void {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) { chmodSync(path, 0o755); chmodContents(path); }
    else chmodSync(path, 0o644);
  }
}

/* The dossier is written last: the scorer rebuilds it from this output and
   compares bytes, so nothing may change after it. */
writeFileSync(join(out, 'dossier.json'),
  buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: DASHBOARD_CAPS }));
chmodContents(out);

const v = radar.validation;
process.stdout.write(
  `token ledger: ${snapshot.protocols.length} protocols = ${Object.entries(radar.groups)
    .map(([k, g]: [string, unknown[]]) => `${g.length} ${k}`).join(' + ')}\n` +
  `token ledger: ${radar.board.length} rows, watchlist ${snapshot.watchlist.length}/${snapshot.watchlist.length}, ` +
  `curve slope ${radar.fit.slope.toFixed(3)} on ${radar.fit.n} comparables, LOO median miss ` +
  `${v.summary.medianMiss.toFixed(2)}x, cohort ${v.cohort.medianMiss.toFixed(2)}x (naive ${v.cohort.naive.medianMiss.toFixed(2)}x), ` +
  `odds AUC ${radar.prop.auc.toFixed(3)} Brier ${radar.prop.brier.toFixed(3)}, ${radar.boot.B} bootstrap refits\n` +
  `token ledger: wrote board.json, data.js, dashboard (${page.length} files), screenshots (${shots.join(', ')}), dossier.json; checksum ${radar.checksum}\n`);
