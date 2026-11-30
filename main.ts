// Ember Clash — entrypoint (Node 22, standard library only).
//
// The game itself is the static files in game/: an index.html and ES
// modules a desktop browser loads offline, with no library and no network
// request. This program hands them in. It copies game/ and screenshots/
// from beside this file into the output directory the grader reads
// (/output, or MAKEFUN_OUTPUT_DIR outside the grader's container) and
// writes /output/dossier.json, the summary the judge reads, with the
// vendored make.fun library.
//
// Run it locally first, exactly as the grader will:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Run it twice and compare the two outputs: they must be byte-identical.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The caps the scorer enforces: at most 4 screenshots, each under 256 KiB;
// the game tree under 993 files and 48 MiB in all; no path under game/
// longer than 1000 bytes; the dossier itself under 160 KiB of text.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(reportRefusals(out, caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals, in my own words ----
//
// buildDossier stops at the first problem it meets, so when it refuses I
// walk the same trees myself and list every problem, each with the cap it
// breaks. This only reads directory listings and the first 8 bytes of each
// screenshot; it never runs the game.

function readDir(path, shown, found) {
  try {
    return readdirSync(path, { withFileTypes: true });
  } catch {
    found.push(`dossier: ${shown} cannot be read`);
    return [];
  }
}

function dossierRefusals(dir, caps) {
  const found = [];
  const fmt = (v) => v.toLocaleString('en-US');

  // game/: every entry counts, files are summed, long paths are listed.
  const tree = join(dir, 'game');
  let isDir = false;
  try { isDir = lstatSync(tree).isDirectory(); } catch { /* handled below */ }
  if (!isDir) {
    found.push('dossier: game/ is missing or not a directory (it holds index.html and the files it loads)');
  } else {
    const files = [];
    let entries = 0;
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop();
      const listing = readDir(rel === '' ? tree : join(tree, rel), rel === '' ? 'game/' : `game/${rel}/`, found);
      for (const e of listing) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        entries++;
        if (Buffer.byteLength(path) > caps.game_path_max_bytes) {
          found.push(`dossier cap: game/${path} is a path of ${fmt(Buffer.byteLength(path))} bytes (max ${fmt(caps.game_path_max_bytes)})`);
        }
        const st = lstatSync(join(tree, path));
        if (st.isDirectory()) stack.push(path);
        else if (st.isFile()) files.push({ path, bytes: st.size });
        else found.push(`dossier: game/${path} is a link or special file (game/ holds plain files only)`);
      }
    }
    if (entries > caps.game_max_files) {
      found.push(`dossier cap: game/ has ${fmt(entries)} files and directories (max ${fmt(caps.game_max_files)})`);
    }
    const total = files.reduce((s, f) => s + f.bytes, 0);
    if (total > caps.game_max_bytes) {
      found.push(`dossier cap: game/'s files come to ${fmt(total)} bytes (max ${fmt(caps.game_max_bytes)})`);
    }
    const index = files.find((f) => f.path === 'index.html');
    if (!index) found.push('dossier: game/index.html is missing (the page a browser opens)');
    else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      found.push(`dossier cap: game/index.html is ${fmt(index.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  // screenshots/: plain PNG or JPEG files, at most 4, each under 256 KiB.
  const shotsDir = join(dir, 'screenshots');
  let shotsIsDir = false;
  try { shotsIsDir = lstatSync(shotsDir).isDirectory(); } catch { /* handled below */ }
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!shotsIsDir) {
    found.push('dossier: screenshots/ is missing or not a directory (it holds the PNG or JPEG screenshots)');
  } else {
    const shots = readDir(shotsDir, 'screenshots/', found)
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) {
      found.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)}): ${shots.join(', ')}`);
    }
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) {
        found.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(maxShotBytes)})`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try { readSync(fd, head, 0, 8, 0); } finally { closeSync(fd); }
      const isPng = head.equals(pngMagic);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  return found;
}

function reportRefusals(dir, caps, err) {
  let found = [];
  try { found = dossierRefusals(dir, caps); } catch { /* buildDossier's own words still follow */ }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}

// ---- determinism note ----
//
// This program writes no timestamps, no random values and no absolute
// paths into the output: it copies the game and screenshot files byte for
// byte and lets buildDossier summarize them. Two runs over the same commit
// therefore produce byte-identical output directories, which the grader
// requires (the entry must reproduce exactly). Verify it locally with:
//   rm -rf out1 out2 && MAKEFUN_OUTPUT_DIR=out1 node main.ts && \
//     MAKEFUN_OUTPUT_DIR=out2 node main.ts && diff -r out1 out2
