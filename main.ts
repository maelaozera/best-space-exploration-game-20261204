// FARLIGHT SURVEY — hand-in program.
//
// Copies the game and its screenshots into the output directory and writes
// the dossier there, using the kit's dossier builder. Runs on Node 22 with
// the standard library only; nothing is installed before it runs.
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Without MAKEFUN_OUTPUT_DIR the output directory is /output, as the grader
// provides it.
//
// The file is written in plain JavaScript syntax on purpose: the kit's
// checker runs `node --check` over it, and that check accepts no
// TypeScript-only syntax, so there are no type annotations here at all.

import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// The repository root is the directory this file lives in, so the program
// works no matter which directory it is started from.
const REPO_ROOT = dirname(fileURLToPath(import.meta.url));

// The grader's output directory, or the caller's override when run outside
// the grader.
const OUTPUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// The gate's caps from the competition's RULES: the dossier text is capped
// at 160 KiB, at most 4 screenshots of at most 256 KiB each, game/ holds at
// most 993 files and directories totalling at most 48 MiB, and no game path
// is longer than 1,000 UTF-8 bytes.
const CAPS = {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

// The two directories the dossier is built from and that the output carries.
const COPIED_DIRS = ['game', 'screenshots'];

// Copy one directory tree into another, creating directories as needed and
// copying plain files byte for byte. Anything that is neither a file nor a
// directory (a symlink, for instance) is skipped rather than followed.
function copyTree(sourceDir, targetDir) {
  mkdirSync(targetDir, { recursive: true });
  for (const entry of readdirSync(sourceDir, { withFileTypes: true })) {
    const from = join(sourceDir, entry.name);
    const to = join(targetDir, entry.name);
    if (entry.isDirectory()) {
      copyTree(from, to);
    } else if (entry.isFile()) {
      copyFileSync(from, to);
    }
  }
}

// Report a failure on stderr and leave with a non-zero exit code. A dossier
// refusal names the cap it ran past, when the builder blamed one.
function fail(error) {
  if (error instanceof DossierError) {
    const limit = error.limit === null ? '' : ` (limit: ${error.limit})`;
    console.error(`dossier refused: ${error.message}${limit}`);
  } else if (error instanceof Error) {
    console.error(`failed: ${error.message}`);
  } else {
    console.error(`failed: ${String(error)}`);
  }
  process.exit(1);
}

function main() {
  mkdirSync(OUTPUT_DIR, { recursive: true });

  // The dossier is built from the repository's own game/ and screenshots/,
  // so build it before copying, while the sources are still in place.
  let dossier;
  try {
    dossier = buildDossier(REPO_ROOT, CAPS);
  } catch (error) {
    fail(error);
  }

  for (const name of COPIED_DIRS) {
    copyTree(join(REPO_ROOT, name), join(OUTPUT_DIR, name));
  }

  writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossier);
}

try {
  main();
} catch (error) {
  fail(error);
}
