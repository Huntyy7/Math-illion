#!/usr/bin/env node
/**
 * Rebuilds js/realWords.js, the correctly spelled words "Did you mean…?" must never treat as typos.
 *
 * Only words that look like part of an accepted answer are kept, so the file stays small.
 * Run it again after adding answers:
 *   npm pack wordlist-english && tar xzf wordlist-english-*.tgz
 *   node scripts/build-real-words.mjs package
 */

import fs from 'node:fs';
import path from 'node:path';
import { editDistance, getMaxEditDistance, normalizeText } from '../js/scoring.js';

const sourceDir = process.argv[2];
if (!sourceDir) {
  console.error('Usage: node scripts/build-real-words.mjs <folder with the word lists>');
  process.exit(1);
}

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const root = new URL('../', import.meta.url);
const config = readJson(new URL('data/config.json', root));

// Every word used in an accepted answer counts as real, whichever question it belongs to
const answerWords = new Set();
for (const bank of config.banks) {
  for (const q of readJson(new URL(bank, root))) {
    if (q.inputMode !== 'text') continue;
    for (const answer of [...Object.values(q.tiers || {}).flat(), ...Object.keys(q.aliases || {})]) {
      for (const word of normalizeText(answer).split(' ')) {
        if (/^[a-z]+$/.test(word)) answerWords.add(word);
      }
    }
  }
}

const english = new Set();
for (const file of fs.readdirSync(sourceDir)) {
  if (!/^(?:english|british|american)-words-(?:10|20|35|40|50|55|60)\.json$/.test(file)) continue;
  for (const raw of readJson(path.join(sourceDir, file))) {
    const word = normalizeText(raw);
    if (/^[a-z]+$/.test(word)) english.add(word);
  }
}

/** The word plus every version with up to `count` letters removed. */
const withDeletions = (word, count) => {
  const found = new Set([word]);
  let current = [word];
  for (let n = 0; n < count; n++) {
    current = current.flatMap((w) => [...w].map((_, i) => w.slice(0, i) + w.slice(i + 1)));
    current.forEach((w) => found.add(w));
  }
  return found;
};

// Similar words always share a shortened version, so only those pairs need comparing
const index = new Map();
for (const word of answerWords) {
  for (const key of withDeletions(word, getMaxEditDistance(word.length + 1))) {
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(word);
  }
}

const looksLikeAnswer = (word) => {
  if (word.length < 4) return true;
  for (const key of withDeletions(word, getMaxEditDistance(word.length + 1))) {
    for (const other of index.get(key) || []) {
      const limit = getMaxEditDistance(Math.max(word.length, other.length));
      if (editDistance(word, other) <= limit) return true;
    }
  }
  return false;
};

const words = [...new Set([...answerWords, ...[...english].filter(looksLikeAnswer)])].sort();

const lines = [];
let line = '';
for (const word of words) {
  if (line.length + word.length + 1 > 110) {
    lines.push(line);
    line = '';
  }
  line += (line ? ' ' : '') + word;
}
lines.push(line);

fs.writeFileSync(
  new URL('js/realWords.js', root),
  `/**
 * Correctly spelled words that "Did you mean…?" must not treat as typos.
 * Built by scripts/build-real-words.mjs. Safe to add words by hand.
 *
 * English words come from SCOWL, Copyright 2000-2016 by Kevin Atkinson. Permission to use, copy,
 * modify, distribute and sell these word lists for any purpose is granted without fee, provided
 * that the copyright notice and this permission notice appear in all copies. Provided "as is"
 * without express or implied warranty.
 */
export const REAL_WORDS = new Set(
  \`
${lines.join('\n')}
\`
    .trim()
    .split(/\\s+/)
);
`
);
console.log(`${words.length} words written`);
