// Sunset Sprocket GP — hand-in program written for this entry.
//
// What it does, in order:
//   1. Sanity-checks the entry sitting next to this file (game/index.html
//      present and non-trivial, 3–4 screenshots, no symlinks in game/).
//   2. Stages game/ and screenshots/ into the output directory
//      (MAKEFUN_OUTPUT_DIR locally, /output in the grader).
//   3. Builds dossier.json with the vendored make.fun library under the
//      bounty's caps and writes it beside the staged folders.
//   4. Prints a short summary so a local run shows what was handed in.
//
// Run locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const root = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps published for this bounty; the dossier must be built under exactly
// these or the scorer's rebuild will not match ours.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`sunset-sprocket-gp: ${message}`);
  process.exit(1);
}

// --- 1. Check the entry before staging anything ---------------------------

const indexHtml = join(root, 'game', 'index.html');
if (!existsSync(indexHtml)) fail('game/index.html is missing — nothing to hand in');
const indexBytes = statSync(indexHtml).size;
if (indexBytes < 1024) fail(`game/index.html is only ${indexBytes} bytes; that cannot be the game`);

function walk(dir: string, rel: string, acc: string[]): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = rel ? `${rel}/${entry.name}` : entry.name;
    const full = join(dir, entry.name);
    if (lstatSync(full).isSymbolicLink()) fail(`game/${path} is a symlink; hand in plain files only`);
    if (entry.isDirectory()) walk(full, path, acc);
    else acc.push(path);
  }
  return acc;
}
const gameFiles = walk(join(root, 'game'), '', []);
const gameBytes = gameFiles.reduce((sum, p) => sum + statSync(join(root, 'game', p)).size, 0);

const shotsDir = join(root, 'screenshots');
const shots = existsSync(shotsDir)
  ? readdirSync(shotsDir).filter((n) => /\.(png|jpe?g)$/i.test(n)).sort()
  : [];
if (shots.length < 3 || shots.length > 4) fail(`expected 3–4 screenshots, found ${shots.length}`);
for (const name of shots) {
  const bytes = statSync(join(shotsDir, name)).size;
  if (bytes > CAPS.screenshots.max_bytes) fail(`screenshots/${name} is ${bytes} bytes, over the ${CAPS.screenshots.max_bytes} cap`);
}

// --- 2. Stage a clean copy into the output directory ----------------------

mkdirSync(outDir, { recursive: true });
for (const name of ['game', 'screenshots']) {
  rmSync(join(outDir, name), { recursive: true, force: true });
  cpSync(join(root, name), join(outDir, name), { recursive: true });
}

// --- 3. Dossier ------------------------------------------------------------

let dossier: Uint8Array;
try {
  dossier = buildDossier(outDir, CAPS);
} catch (err) {
  if (err instanceof DossierError) fail(`dossier refused: ${err.message}`);
  throw err;
}
writeFileSync(join(outDir, 'dossier.json'), dossier);

// --- 4. Summary --------------------------------------------------------------

console.log('Sunset Sprocket GP — hand-in staged');
console.log(`  game files : ${gameFiles.length} (${gameBytes} bytes, index.html ${indexBytes})`);
console.log(`  screenshots: ${shots.join(', ')}`);
console.log(`  dossier    : ${dossier.byteLength} bytes -> ${join(outDir, 'dossier.json')}`);
