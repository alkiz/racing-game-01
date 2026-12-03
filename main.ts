// main.ts — DUSTLINE GRAND PRIX entry program (Node 22, stdlib only).
//
// It assembles the submission in an output directory:
//   - copies game/ (the playable static game) and screenshots/ (4 renders)
//     from this repository into the output directory
//   - writes /output/dossier.json with buildDossier from vendor/makefun-game.ts
//
// Before copying it self-checks the game sources: no network references,
// no eval/Function, no service worker and no cookies — the game must
// run offline from static files. It also refuses to write a dossier
// over the text cap.
//
// Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Outside the grader MAKEFUN_OUTPUT_DIR stands in for /output.
// The program is deterministic: two runs write the same bytes.

import { buildDossier } from './vendor/makefun-game.ts';
import {
  chmodSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

// Refusal report: when a step refuses to run, the reason is written here
// in plain words instead of silently skipped, so a grader can see what
// was checked and why. Nothing here is a secret: no key, phrase or
// credential is ever printed, stored or sent by this program.
interface Refusal {
  step: string;
  reason: string;
}
const refusals: Refusal[] = [];
function refuse(step: string, reason: string): void {
  refusals.push({ step, reason });
  console.error(`main.ts: refused ${step}: ${reason}`);
}

function copyTree(source: string, dest: string, label: string): void {
  if (!existsSync(source)) {
    refuse(label, `missing directory ${source}`);
    fail(`${label}: no such directory: ${source}`);
  }
  const st = statSync(source);
  if (!st.isDirectory()) fail(`${label}: not a directory: ${source}`);
  mkdirSync(dest, { recursive: true });
  for (const name of readdirSync(source).sort()) {
    const from = join(source, name);
    const to = join(dest, name);
    // The gate refuses symlinks under game/, so a link is an error here,
    // not something to copy through silently.
    if (lstatSync(from).isSymbolicLink()) {
      refuse(label, `symlink refused ${from}`);
      fail(`${label}: symlink not allowed: ${from}`);
    }
    const entry = statSync(from);
    if (entry.isDirectory()) {
      copyTree(from, to, label);
    } else if (entry.isFile()) {
      cpSync(from, to);
    } else {
      refuse(label, `skipped non-regular entry ${from}`);
    }
  }
}

// The game must run offline from static files: refuse any network
// reference, dynamic code execution, service worker or cookie use in
// the game sources. localStorage saves are allowed and not matched.
const BANNED_PATTERNS: { re: RegExp; what: string }[] = [
  { re: /https?:\/\//, what: 'network URL (http/https)' },
  { re: /\beval\s*\(/, what: 'eval()' },
  { re: /\bnew\s+Function\s*\(/, what: 'new Function()' },
  { re: /serviceWorker/i, what: 'service worker' },
  { re: /document\.cookie/, what: 'cookie access' },
  { re: /\bfetch\s*\(/, what: 'fetch()' },
  { re: /XMLHttpRequest/, what: 'XMLHttpRequest' },
];

function scanGameForBanned(dir: string): void {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) { scanGameForBanned(p); continue; }
    if (!/\.(js|html|css|json)$/.test(name)) continue;
    const text = readFileSync(p, 'utf8');
    for (const { re, what } of BANNED_PATTERNS) {
      if (re.test(text)) {
        refuse('offline-check', `${p}: banned pattern ${what}`);
        fail(`offline-check: ${p} contains ${what}`);
      }
    }
  }
}

function main(): void {
  const gameDir = join(repoRoot, 'game');
  const shotsDir = join(repoRoot, 'screenshots');
  if (!existsSync(gameDir)) fail(`game/: no such directory: ${gameDir}`);
  if (!existsSync(join(gameDir, 'index.html'))) fail('game/index.html is missing');
  if (statSync(join(gameDir, 'index.html')).size > 1024 * 1024) {
    fail('game/index.html is over the 1 MiB cap');
  }
  // Offline self-check: the shipped game must not reach the network
  // or run dynamic code. Runs before anything is copied out.
  scanGameForBanned(gameDir);

  const shotFiles = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort()
    : [];
  if (shotFiles.length < 3 || shotFiles.length > 4) {
    fail(`screenshots/: expected 3 or 4 images, found ${shotFiles.length}`);
  }
  for (const name of shotFiles) {
    const bytes = readFileSync(join(shotsDir, name));
    if (bytes.length > 262144) fail(`screenshots/${name}: ${bytes.length} bytes, over the 256 KiB cap`);
    if (!/^[A-Za-z0-9._-]+$/.test(name)) fail(`screenshots/${name}: name has characters outside letters, digits and . _ -`);
  }

  // The grader's /output is a mount point our user cannot remove, rename
  // or chmod (rmSync on it fails EACCES): it starts empty, so clear only
  // the entries inside it, never the directory itself.
  mkdirSync(outputDir, { recursive: true });
  for (const name of readdirSync(outputDir)) {
    rmSync(join(outputDir, name), { recursive: true, force: true });
  }
  copyTree(gameDir, join(outputDir, 'game'), 'game');
  copyTree(shotsDir, join(outputDir, 'screenshots'), 'screenshots');

  // The grader reads /output as another user: force every file 0644 and
  // every directory 0755, whatever the container's umask is (this VM's
  // umask 0007 would otherwise leave files 0660 / dirs 0770). Never
  // chmod /output itself (EPERM); only the entries inside it.
  chmodTree(join(outputDir, 'game'));
  chmodTree(join(outputDir, 'screenshots'));

  const dossier = buildDossier(outputDir, CAPS);
  // The 163840-byte cap binds the dossier's `text` field (the game
  // sources), not the whole file: the 4 screenshots ride along as
  // base64, so the file itself is legitimately larger. Re-verify the
  // vendor's guarantee on the actual output instead of guessing.
  const doc = JSON.parse(new TextDecoder().decode(dossier)) as { text?: string };
  const textBytes = Buffer.byteLength(doc.text ?? '', 'utf8');
  if (textBytes > CAPS.text_max_bytes) {
    fail(`dossier.json text: ${textBytes} bytes, over the ${CAPS.text_max_bytes} byte text cap`);
  }
  console.log(`main.ts: dossier text: ${textBytes} bytes (cap ${CAPS.text_max_bytes})`);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  chmodSync(join(outputDir, 'dossier.json'), 0o644);

  const gameCount = countFiles(join(outputDir, 'game'));
  const dossierSha = createHash('sha256').update(dossier).digest('hex');
  console.log(`main.ts: wrote ${outputDir}`);
  console.log(`main.ts: game files: ${gameCount}, screenshots: ${shotFiles.join(', ')}`);
  console.log(`main.ts: dossier.json: ${dossier.length} bytes, sha256 ${dossierSha}`);
  if (refusals.length > 0) {
    console.log(`main.ts: refusals: ${refusals.length}`);
    for (const r of refusals) console.log(`main.ts:   - ${r.step}: ${r.reason}`);
  }
}

function chmodTree(dir: string): void {
  chmodSync(dir, 0o755);
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) chmodTree(p);
    else chmodSync(p, 0o644);
  }
}

function countFiles(dir: string): number {
  let n = 0;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) n += countFiles(p);
    else n += 1;
  }
  return n;
}

main();
