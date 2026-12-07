// Token Radar, radar-2 entry (Node 22, standard library only).
//
// The program reads the sealed snapshot from /input/snapshot.json (or --input <file|dir>), scores every
// pre-token protocol with the comps-calibrated model in lib/model.ts, writes the ranked board to
// /output/board.json, and copies this repository's dashboard/ and screenshots/ to /output. Last, it
// writes /output/dossier.json, the summary the judge reads, with the vendored make.fun library.
//
// The dashboard is a static page, no framework and no network: dashboard/index.html, dashboard/app.css
// and dashboard/app.js read /output/data.js, which this program writes from the same board.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
//
//   --summary writes summary.json beside board.json: the run's headline figures (row counts,
//   totals, top 5) in one small file. Screenshots are validated on decode: a .b64 file must
// decode to real PNG or JPEG bytes whose kind matches its name, and a plain .png/.jpg is
// checked the same way, so a misnamed or truncated image fails here instead of in the dossier.

import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps (reference/gate.json): the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

/** Whether --name appears in the arguments, with or without a value. */
function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`) || process.argv.some((a) => a.startsWith(`--${name}=`));
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

/** Copy one directory's regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));

/**
 * What an image's first bytes say it is: a PNG starts with its eight-byte signature, a JPEG
 * with FF D8 FF. Anything else is not an image this entry can hand in, whatever its extension
 * claims — a renamed text file, a truncated download or a base64 blob that was never decoded
 * all fail here, while the fix is still to retake or re-encode the file.
 */
function imageKind(bytes: Buffer): 'png' | 'jpeg' | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return 'png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  return null;
}

/**
 * The screenshots this repository carries are base64 text (screenshots/*.png.b64), because the
 * channel this entry is uploaded through carries text only. Decode each one into a real PNG or
 * JPEG in /output/screenshots; a plain .png/.jpg beside them is copied through unchanged. The
 * dossier is built from the decoded images, never from the text files.
 */
function decodeScreenshots(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const written: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    if (name.endsWith('.b64')) {
      const imageName = name.slice(0, -4);
      const bytes = Buffer.from(readFileSync(path, 'utf8').replace(/\s+/g, ''), 'base64');
      if (bytes.length === 0) {
        process.stderr.write(`token radar: screenshots/${name} decodes to nothing\n`);
        process.exit(1);
      }
      // A base64 blob can decode to anything: refuse bytes that are not the image the name
      // promises, and refuse a PNG wearing a .jpg name (or the reverse) outright.
      const kind = imageKind(bytes);
      if (kind === null) {
        process.stderr.write(`token radar: screenshots/${name} decodes to bytes that are neither a PNG nor a JPEG\n`);
        process.exit(1);
      }
      const wantsPng = imageName.toLowerCase().endsWith('.png');
      if ((wantsPng && kind !== 'png') || (!wantsPng && kind !== 'jpeg')) {
        process.stderr.write(`token radar: screenshots/${name} is a ${kind} wearing a ${wantsPng ? '.png' : '.jpg'} name\n`);
        process.exit(1);
      }
      writeFileSync(join(to, imageName), bytes);
      written.push(imageName);
    } else if (/\.(png|jpe?g)$/i.test(name)) {
      // A plain image is copied through, but it is checked the same way: its first bytes must be
      // the format its extension claims, or a misnamed file slips into the dossier.
      const bytes = readFileSync(path);
      const kind = imageKind(bytes);
      const wantsPng = name.toLowerCase().endsWith('.png');
      if (kind === null || (wantsPng ? kind !== 'png' : kind !== 'jpeg')) {
        process.stderr.write(`token radar: screenshots/${name} is not the ${wantsPng ? 'PNG' : 'JPEG'} its name claims\n`);
        process.exit(1);
      }
      copyFileSync(path, join(to, name));
      written.push(name);
    }
  }
  return written;
}

const shots = decodeScreenshots(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
  // The dossier refuses a screenshot past its byte cap: catch an oversized image here, while the
  // fix is to retake it smaller, instead of failing inside buildDossier with no pointer to the file.
  const size = statSync(join(out, 'screenshots', name)).size;
  if (size > SCREENSHOT_CAPS.max_bytes) {
    process.stderr.write(`token radar: screenshots/${name} is ${size} bytes, over the ${SCREENSHOT_CAPS.max_bytes} the dossier takes: retake it smaller\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

// --summary writes summary.json beside board.json: the run's headline figures in one small
// file, for a reader who wants the board's shape without opening 200 rows. It is opt-in — the
// grader never asks for it — so a plain run writes exactly what it wrote before.
if (hasFlag('summary')) {
  const totalImplied = board.reduce((sum, r) => sum + r.implied_value_usd, 0);
  const totalTvl = board.reduce((sum, r) => sum + r.tvl_usd, 0);
  writeFileSync(join(out, 'summary.json'), `${JSON.stringify({
    model_version: radar.model_version,
    as_of: snapshot.as_of,
    source: snapshot.source,
    rows: board.length,
    watchlist_size: radar.watchlist_size,
    early_size: radar.early_size,
    live_size: radar.live_size,
    total_implied_value_usd: totalImplied,
    total_tvl_usd: totalTvl,
    top5: board.slice(0, 5).map((r) => ({ rank: r.rank, name: r.name, slug: r.slug, implied_value_usd: r.implied_value_usd })),
  }, null, 2)}\n`);
  process.stdout.write(`token radar: wrote ${join(out, 'summary.json')}\n`);
}

// The grader reads /output as another user than the one this program runs as: leave every file
// 0644 and every folder 0755, or the run fails on unreadable outputs even though they were written.
// The top-level output directory itself is NOT chmodded: the grader mounts it, so the program
// does not own it, and chmodding it fails with EPERM (exit 1) even though every file inside was
// written fine. Only the entries inside it — all owned by this program — are chmodded.
function chmodTree(dir: string): void {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      chmodSync(path, 0o755);
      chmodTree(path);
    } else {
      chmodSync(path, 0o644);
    }
  }
}
chmodTree(out);

const usdShort = (n: number): string =>
  n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.round(n / 1e3)}K`;
process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: top 5 by implied value: ${board.slice(0, 5).map((r) => `#${r.rank} ${r.name} ${usdShort(r.implied_value_usd)}`).join(', ')}\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (3 files), ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')}\n`,
);
