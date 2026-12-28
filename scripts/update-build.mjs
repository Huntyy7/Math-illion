/**
 * Saves a fingerprint of the game's code, so a browser holding old code can tell.
 * Run `npm run build-id` after changing index.html or anything in js/ or css/.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const BUILD_FILE = 'js/build.js';
const CONFIG_FILE = 'data/config.json';

const read = (path) => fs.readFileSync(new URL(path, ROOT), 'utf8');

/** What js/build.js should say, and the fingerprint for data/config.json. */
export function getBuild() {
  const files = ['js', 'css']
    .flatMap((dir) => fs.readdirSync(new URL(dir, ROOT)).map((name) => `${dir}/${name}`))
    .filter((path) => /\.(js|css)$/.test(path) && path !== BUILD_FILE)
    .sort();
  const hash = crypto.createHash('sha256');
  for (const path of ['index.html', ...files]) hash.update(`${path}\n${read(path)}\n`);
  const id = hash.digest('hex').slice(0, 12);
  const list = [...files, BUILD_FILE].map((path) => `  '${path}'`).join(',\n');
  return {
    id,
    source: `// Made by scripts/update-build.mjs. Run \`npm run build-id\` instead of editing this.\nexport const BUILD = '${id}';\nexport const CODE_FILES = [\n${list}\n];\n`
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { id, source } = getBuild();
  fs.writeFileSync(new URL(BUILD_FILE, ROOT), source);
  fs.writeFileSync(
    new URL(CONFIG_FILE, ROOT),
    read(CONFIG_FILE).replace(/"build": "\w*"/, `"build": "${id}"`)
  );
  console.log(`Build ${id}`);
}
