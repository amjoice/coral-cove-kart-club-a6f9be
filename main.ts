// main.ts — hands Coral Cove Kart Club in: copies game/ and screenshots/
// to the output directory and writes the dossier the judge reads.
// Runs on Node 22 with the standard library only; deterministic output.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The gate's caps for this bounty: dossier text, screenshots, game tree.
const CAPS = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  cpSync(join(repoDir, name), join(outputDir, name), {
    recursive: true,
    dereference: false,
    force: true,
  });
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });
  copyTree('game');
  copyTree('screenshots');
  const dossier = buildDossier(repoDir, CAPS);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`Coral Cove Kart Club handed in: game/, screenshots/, dossier.json (${dossier.length} bytes)`);
}

main();
