// SOLARIS CUP 3D — Deterministic entry packager for make.fun program/v1.
import { chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTreeDeterministic(srcDir: string, dstDir: string): void {
  mkdirSync(dstDir, { recursive: true, mode: 0o755 });
  const entries = readdirSync(srcDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const srcPath = join(srcDir, entry.name);
    const dstPath = join(dstDir, entry.name);
    const stat = lstatSync(srcPath);
    if (stat.isDirectory()) {
      copyTreeDeterministic(srcPath, dstPath);
    } else if (stat.isFile()) {
      copyFileSync(srcPath, dstPath);
      chmodSync(dstPath, 0o644);
    }
  }
}

mkdirSync(outputDir, { recursive: true, mode: 0o755 });
copyTreeDeterministic(join(rootDir, 'game'), join(outputDir, 'game'));

const screenshotsSrc = join(rootDir, 'screenshots');
const screenshotsDst = join(outputDir, 'screenshots');
mkdirSync(screenshotsDst, { recursive: true, mode: 0o755 });
if (existsSync(screenshotsSrc)) {
  copyTreeDeterministic(screenshotsSrc, screenshotsDst);
}

const dossierJson = buildDossier(outputDir, CAPS);
const dossierPath = join(outputDir, 'dossier.json');
writeFileSync(dossierPath, dossierJson, { mode: 0o644 });
chmodSync(dossierPath, 0o644);
