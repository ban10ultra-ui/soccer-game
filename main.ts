// GOAL RUSH hand-in program (Node 22+, standard library only).
//
// The entry is this directory's game/ folder: a static top-down soccer game a desktop browser
// loads offline (game/index.html plus its ES modules, no library, no network request). This
// program copies game/ and screenshots/ to the output directory and writes dossier.json there,
// the summary the judge reads, using the vendored make.fun library in vendor/makefun-game.ts.
//
// Run it locally before submitting:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// In the grader's container /output is the target and MAKEFUN_OUTPUT_DIR is unset.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's caps: only text_max_bytes shapes the dossier bytes; the rest make this program refuse
// exactly what the scorer would refuse (a fifth screenshot, one over 256 KiB, an oversized game/).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyInto(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

/** One plain line per problem a person can fix: missing folders, wrong screenshot count or size. */
function localProblems(): string[] {
  const problems: string[] = [];
  if (!existsSync(join(repoRoot, 'game', 'index.html'))) problems.push('game/index.html is missing');
  const shotsDir = join(repoRoot, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
    if (shots.length < 3 || shots.length > 4) problems.push(`screenshots/ holds ${shots.length} files, the gate wants 3 or 4`);
    for (const name of shots) {
      const bytes = statSync(join(shotsDir, name)).size;
      if (bytes > 262144) problems.push(`screenshots/${name} is ${bytes} bytes, over the 262144 cap`);
      if (!/\.(png|jpe?g)$/i.test(name)) problems.push(`screenshots/${name} is not a PNG or JPEG name`);
    }
  }
  return problems;
}

copyInto(join(repoRoot, 'game'), join(outDir, 'game'));
if (existsSync(join(repoRoot, 'screenshots'))) copyInto(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'));

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  console.log('main.ts: game/, screenshots/ and dossier.json written to', outDir);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const problems = localProblems();
  console.error('main.ts: no dossier.json written:', err.message);
  for (const problem of problems) console.error('  fix:', problem);
  process.exitCode = 1;
}
