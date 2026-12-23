/**
 * Math-illion Scoring, Spell-Check, Equation & Expression Evaluator,
 * Number Rack Exact Rational Engine, Per-Day Stats & Discovery Tracker
 */

import { generateUsername } from './usernames.js';

const STATS_KEY = 'mathillion_stats_v3';
const TIER_ORDER = ['mathillion', 'epic', 'rare', 'uncommon', 'common'];

const NUMBER_RACK_DEFAULT_OPS = ['+', '−', '×', '÷', '^', '(', ')'];
const NUMBER_RACK_BINARY_OPS = ['+', '−', '×', '÷', '^'];
const NUMBER_RACK_RANK_TO_TIER = ['common', 'uncommon', 'rare', 'epic', 'mathillion'];

const SUPERSCRIPT_MAP = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  '⁺': '+', '⁻': '-'
};

function replaceSuperscripts(str) {
  return String(str ?? '').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+/g, (run) => {
    const converted = [...run].map((ch) => SUPERSCRIPT_MAP[ch]).join('');
    return converted.length === 1 && /^[0-9]$/.test(converted)
      ? `^${converted}`
      : `^(${converted})`;
  });
}

/* =========================================
   1. Input Normalisation, Rack & Letter Constraint Validation & Spell-Checking
   ========================================= */
export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’'`".]/g, '')
    .replace(/[-–—,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeInput(raw, inputMode) {
  const str = String(raw ?? '').trim();
  if (inputMode === 'fraction' || inputMode === 'math' || inputMode === 'exponent') {
    return replaceSuperscripts(str)
      .toLowerCase()
      .replace(/\s+/g, '')
      .replace(/÷/g, '/')
      .replace(/×/g, '*')
      .replace(/[−–—]/g, '-')
      .replace(/\^\(([+-]?[0-9a-z]+)\)/g, '^$1')
      .replace(/\(([0-9a-z]+)\)/g, '$1');
  }
  if (inputMode === 'numeric') {
    const cleaned = str
      .replace(/°|degrees?|deg/gi, '')
      .replace(/[−–—]/g, '-')
      .replace(/[\s,]+/g, '')
      .replace(/^\+/, '')
      .trim();
    if (/^-?\d+(?:\.\d+)?$/.test(cleaned)) {
      const num = Number(cleaned);
      return Object.is(num, -0) ? '0' : String(num);
    }
    return normalizeText(str);
  }
  return normalizeText(str);
}

export function validateLetterRackInput(question, rawInput) {
  const norm = normalizeText(rawInput);
  const chars = norm.replace(/[^a-z0-9]/g, '');

  const rack = Array.isArray(question?.rack)
    ? question.rack
        .map((ch) => normalizeText(ch).replace(/[^a-z0-9]/g, ''))
        .filter(Boolean)
    : [];

  const requiredLetter = question?.requiredLetter
    ? normalizeText(question.requiredLetter).replace(/[^a-z0-9]/g, '')
    : '';

  const allowReuse = question?.allowReuse !== false;
  const minLength = Number(question?.minLength) || 0;

  if (!chars) {
    return {
      valid: false,
      reason: 'empty',
      invalidLetters: [],
      overusedLetters: [],
      missingRequired: Boolean(requiredLetter),
      tooShort: minLength > 0,
      feedback: 'Enter a word using the rack letters.'
    };
  }

  const rackCounts = new Map();
  for (const ch of rack) {
    rackCounts.set(ch, (rackCounts.get(ch) || 0) + 1);
  }

  const usedCounts = new Map();
  const invalidSet = new Set();
  const overusedSet = new Set();

  for (const ch of chars) {
    if (rack.length && !rackCounts.has(ch)) {
      invalidSet.add(ch.toUpperCase());
    } else if (rack.length && !allowReuse) {
      const nextCount = (usedCounts.get(ch) || 0) + 1;
      usedCounts.set(ch, nextCount);
      if (nextCount > rackCounts.get(ch)) {
        overusedSet.add(ch.toUpperCase());
      }
    }
  }

  const invalidLetters = [...invalidSet];
  const overusedLetters = [...overusedSet];
  const missingRequired = Boolean(requiredLetter && !chars.includes(requiredLetter));
  const tooShort = minLength > 0 && chars.length < minLength;

  if (invalidLetters.length) {
    return {
      valid: false,
      reason: 'invalid_letters',
      invalidLetters,
      overusedLetters,
      missingRequired,
      tooShort,
      feedback: `Only use letters from the rack (not allowed: ${invalidLetters.join(', ')}).`
    };
  }

  if (overusedLetters.length) {
    return {
      valid: false,
      reason: 'overused_letters',
      invalidLetters,
      overusedLetters,
      missingRequired,
      tooShort,
      feedback: `Each rack tile can only be used once (too many: ${overusedLetters.join(', ')}).`
    };
  }

  if (missingRequired) {
    return {
      valid: false,
      reason: 'missing_required',
      invalidLetters,
      overusedLetters,
      missingRequired,
      tooShort,
      feedback: `Your answer must include the gold letter ${requiredLetter.toUpperCase()}.`
    };
  }

  if (tooShort) {
    return {
      valid: false,
      reason: 'too_short',
      invalidLetters,
      overusedLetters,
      missingRequired,
      tooShort,
      feedback: `Answer must be at least ${minLength} letters long.`
    };
  }

  return {
    valid: true,
    reason: null,
    invalidLetters: [],
    overusedLetters: [],
    missingRequired: false,
    tooShort: false,
    feedback: ''
  };
}

function toLetterArray(value) {
  if (!value) return [];
  const items = Array.isArray(value) ? value : [value];
  const out = [];
  for (const item of items) {
    const clean = normalizeText(item).replace(/[^a-z]/g, '');
    for (const ch of clean) {
      if (!out.includes(ch)) out.push(ch);
    }
  }
  return out;
}

function formatLetterList(letters, conjunction = 'or') {
  const upper = letters.map((ch) => ch.toUpperCase());
  if (upper.length <= 1) return upper[0] || '';
  if (upper.length === 2) return `${upper[0]} ${conjunction} ${upper[1]}`;
  return `${upper.slice(0, -1).join(', ')}, ${conjunction} ${upper[upper.length - 1]}`;
}

function hasNegationBefore(text, index) {
  const prefix = text.slice(Math.max(0, index - 24), index).toLowerCase();
  return /\b(?:not|never|no|without|cannot|can['’]?t|doesn['’]?t|don['’]?t|mustn['’]?t)\s+$/.test(prefix);
}

function parseLettersAfterPhrase(str, hadLetterKeyword, hadPluralLetters = false) {
  const letters = [];
  let rest = str;

  while (rest.length) {
    const allowLower =
      (letters.length === 0 && hadLetterKeyword) ||
      (letters.length > 0 && hadPluralLetters);
    const tokenRe = allowLower
      ? /^(?:['"“‘]([a-zA-Z])['"”’]|([a-zA-Z]))(?=$|[\s.,;:!?()\]/—–-])/
      : /^(?:['"“‘]([a-zA-Z])['"”’]|([A-Z]))(?=$|[\s.,;:!?()\]/—–-])/;

    const m = rest.match(tokenRe);
    if (!m) break;
    const ch = (m[1] || m[2]).toLowerCase();
    if (!letters.includes(ch)) letters.push(ch);
    rest = rest.slice(m[0].length);

    const sep = rest.match(/^(?:,\s*(?:(?:or|and)\s+)?|\s+(?:or|and)\s+)/i);
    if (!sep) break;
    rest = rest.slice(sep[0].length);
  }

  return letters;
}

function collectPhraseLetters(
  prompt,
  triggerRe,
  { ignoreNegated = false, ignoreStartEndWith = false } = {}
) {
  const found = [];
  let match;
  triggerRe.lastIndex = 0;

  while ((match = triggerRe.exec(prompt)) !== null) {
    if (ignoreNegated && hasNegationBefore(prompt, match.index)) continue;
    if (ignoreStartEndWith && /^with\b/i.test(match[0])) {
      const before = prompt.slice(Math.max(0, match.index - 24), match.index).toLowerCase();
      if (/\b(?:starts?|starting|begins?|beginning|ends?|ending)\s+$/.test(before)) {
        continue;
      }
    }
    const kw = (match.slice(1).find(Boolean) || '').toLowerCase();
    const hadLetterKeyword = kw.startsWith('letter');
    const hadPluralLetters = kw === 'letters';
    const rest = prompt.slice(match.index + match[0].length);
    for (const ch of parseLettersAfterPhrase(rest, hadLetterKeyword, hadPluralLetters)) {
      if (!found.includes(ch)) found.push(ch);
    }
  }

  return found;
}

function normalizeExplicitConstraint(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const cfg = {
    startsWith: toLetterArray(raw.startsWith),
    forbidStart: toLetterArray(raw.forbidStart),
    endsWith: toLetterArray(raw.endsWith),
    forbidEnd: toLetterArray(raw.forbidEnd),
    mustContain: toLetterArray(raw.mustContain ?? raw.contains),
    forbidLetters: toLetterArray(raw.forbidLetters ?? raw.forbid ?? raw.noLetter ?? raw.exclude),
    singleWord: Boolean(raw.singleWord),
    exactLength: Number(raw.exactLength ?? raw.length) || 0,
    minLength: Number(raw.minLength) || 0,
    maxLength: Number(raw.maxLength) || 0,
    doubleLetter: Boolean(raw.doubleLetter),
    forbidDoubleLetter: Boolean(raw.forbidDoubleLetter),
    noRepeatedLetters: Boolean(raw.noRepeatedLetters ?? raw.isogram),
    startsAndEndsSame: Boolean(raw.startsAndEndsSame),
    palindrome: Boolean(raw.palindrome),
    startsWithVowel: Boolean(raw.startsWithVowel),
    startsWithConsonant: Boolean(raw.startsWithConsonant),
    endsWithVowel: Boolean(raw.endsWithVowel),
    endsWithConsonant: Boolean(raw.endsWithConsonant),
    forbidVowels: Boolean(raw.forbidVowels ?? raw.noVowels)
  };

  if (raw.kind && raw.letter) {
    const letters = toLetterArray(raw.letter);
    if (raw.kind === 'no_letter') cfg.forbidLetters.push(...letters);
    else if (raw.kind === 'starts_with') cfg.startsWith.push(...letters);
    else if (raw.kind === 'forbid_start') cfg.forbidStart.push(...letters);
    else if (raw.kind === 'ends_with') cfg.endsWith.push(...letters);
    else if (raw.kind === 'forbid_end') cfg.forbidEnd.push(...letters);
    else if (raw.kind === 'contains') cfg.mustContain.push(...letters);
  }

  return cfg;
}

function inferLetterConstraint(question) {
  const prompt = String(question?.prompt ?? '').trim();
  if (!prompt) return null;

  const cfg = {
    startsWith: [],
    forbidStart: [],
    endsWith: [],
    forbidEnd: [],
    mustContain: [],
    forbidLetters: [],
    singleWord: /\b(?:single[\s-]word|one[\s-]word)\b/i.test(prompt),
    exactLength: 0,
    minLength: 0,
    maxLength: 0,
    doubleLetter: false,
    forbidDoubleLetter: /\b(?:no|without|never|not\s+contain(?:ing)?|doesn['’]?t\s+contain|does\s+not\s+contain)\s+(?:a\s+|any\s+)?double\s+letters?\b/i.test(prompt),
    noRepeatedLetters: /\b(?:no\s+repeated\s+letters?|without\s+(?:any\s+)?repeated\s+letters?|all\s+different\s+letters?|unique\s+letters?|isogram)\b/i.test(prompt),
    startsAndEndsSame: /\b(?:starts?|begins?)\s+and\s+ends?\s+with\s+the\s+same\s+letter\b/i.test(prompt),
    palindrome: /\bpalindrome\b/i.test(prompt),
    startsWithVowel: /\b(?:starts?|begin(?:s|ning)?)\s+with\s+a\s+vowel\b/i.test(prompt),
    startsWithConsonant: /\b(?:starts?|begin(?:s|ning)?)\s+with\s+a\s+consonant\b/i.test(prompt),
    endsWithVowel: /\b(?:ends?|ending)\s+(?:with|in)\s+a\s+vowel\b/i.test(prompt),
    endsWithConsonant: /\b(?:ends?|ending)\s+(?:with|in)\s+a\s+consonant\b/i.test(prompt),
    forbidVowels: /\b(?:no\s+vowels?|without\s+(?:any\s+)?vowels?)\b/i.test(prompt)
  };

  if (!cfg.forbidDoubleLetter && /\bdouble\s+letters?\b/i.test(prompt)) {
    cfg.doubleLetter = true;
  }

  cfg.forbidStart = collectPhraseLetters(
    prompt,
    /\b(?:cannot|can['’]?t|must\s+not|does\s+not|doesn['’]?t|do\s+not|don['’]?t|not|never)\s+(?:start|begin)(?:ing)?\s+with\s+(?:the\s+(letters?)\s+|an?\s+)?/gi
  );

  cfg.startsWith = collectPhraseLetters(
    prompt,
    /\b(?:starts?|starting|begins?|beginning)\s+with\s+(?:the\s+(letters?)\s+|an?\s+)?/gi,
    { ignoreNegated: true }
  );

  cfg.forbidEnd = collectPhraseLetters(
    prompt,
    /\b(?:cannot|can['’]?t|must\s+not|does\s+not|doesn['’]?t|do\s+not|don['’]?t|not|never)\s+end(?:ing)?\s+(?:with|in)\s+(?:the\s+(letters?)\s+|an?\s+)?/gi
  );

  cfg.endsWith = collectPhraseLetters(
    prompt,
    /\b(?:ends?|ending)\s+(?:with|in)\s+(?:the\s+(letters?)\s+|an?\s+)?/gi,
    { ignoreNegated: true }
  );

  cfg.forbidLetters = collectPhraseLetters(
    prompt,
    /\b(?:without|no|excluding|not\s+contain(?:ing)?|doesn['’]?t\s+contain|does\s+not\s+contain|cannot\s+contain|can['’]?t\s+contain|must\s+not\s+contain|not\s+includ(?:e|ing)|doesn['’]?t\s+include|does\s+not\s+include|cannot\s+include|can['’]?t\s+include)\s+(?:the\s+(letters?)\s+|an?\s+)?/gi
  );

  cfg.mustContain = collectPhraseLetters(
    prompt,
    /\b(?:contains?|containing|includes?|including|with\s+the\s+(letters?)|has\s+the\s+(letters?)|have\s+the\s+(letters?))\s+(?:the\s+(letters?)\s+|an?\s+)?/gi,
    { ignoreNegated: true, ignoreStartEndWith: true }
  );

  // Length constraints
  const exactMatch =
    prompt.match(/\bexactly\s+(\d+)\s+letters?\b/i) ||
    prompt.match(/\b(\d+)\s*-\s*letter\b/i) ||
    prompt.match(/\b(\d+)\s+letters?\s+long\b/i);
  if (exactMatch) {
    cfg.exactLength = Number(exactMatch[1]) || 0;
  }

  const minMatch =
    prompt.match(/\b(?:at\s+least|minimum\s+(?:of\s+)?)\s*(\d+)\s+letters?\b/i) ||
    prompt.match(/\b(\d+)\s+or\s+more\s+letters?\b/i);
  if (minMatch) {
    cfg.minLength = Number(minMatch[1]) || 0;
  } else {
    const gtMatch = prompt.match(/\b(?:more\s+than|over)\s+(\d+)\s+letters?\b/i);
    if (gtMatch) cfg.minLength = (Number(gtMatch[1]) || 0) + 1;
  }

  const maxMatch =
    prompt.match(/\b(?:at\s+most|no\s+more\s+than|maximum\s+(?:of\s+)?|up\s+to)\s*(\d+)\s+letters?\b/i) ||
    prompt.match(/\b(\d+)\s+or\s+fewer\s+letters?\b/i);
  if (maxMatch) {
    cfg.maxLength = Number(maxMatch[1]) || 0;
  } else {
    const ltMatch = prompt.match(/\b(?:fewer\s+than|less\s+than|under)\s+(\d+)\s+letters?\b/i);
    if (ltMatch) cfg.maxLength = Math.max(0, (Number(ltMatch[1]) || 0) - 1);
  }

  return cfg;
}

export function validateLetterConstraint(question, rawInput, normInput = null) {
  const pass = { valid: true, reason: null, feedback: '' };
  if (!question || question.inputMode !== 'text') return pass;

  const isLetterConstraint =
    Boolean(question.constraint) ||
    question.type === 'letter_constraint' ||
    /^LC\d+/i.test(String(question.id ?? ''));
  if (!isLetterConstraint) return pass;

  const cfg = question.constraint
    ? normalizeExplicitConstraint(question.constraint)
    : inferLetterConstraint(question);
  if (!cfg) return pass;

  const norm = normInput ?? normalizeText(rawInput);
  const words = norm.split(' ').filter(Boolean);
  const letters = norm.replace(/[^a-z]/g, '');
  if (!letters) return pass;

  if (cfg.singleWord && words.length > 1) {
    return {
      valid: false,
      reason: 'single_word',
      feedback: 'Your answer must be a single word.'
    };
  }

  if (cfg.forbidLetters.length) {
    const hits = cfg.forbidLetters.filter((ch) => letters.includes(ch));
    if (hits.length) {
      const label = hits.length === 1
        ? `the letter ${hits[0].toUpperCase()}`
        : `the letters ${formatLetterList(hits, 'or')}`;
      return {
        valid: false,
        reason: 'forbidden_letter',
        feedback: `Your answer cannot contain ${label}.`
      };
    }
  }

  if (cfg.forbidVowels && /[aeiou]/.test(letters)) {
    return {
      valid: false,
      reason: 'forbidden_vowel',
      feedback: 'Your answer cannot contain any vowels.'
    };
  }

  const first = letters[0];
  const last = letters[letters.length - 1];

  if (cfg.forbidStart.length && cfg.forbidStart.includes(first)) {
    return {
      valid: false,
      reason: 'forbidden_start',
      feedback: `Your answer cannot start with the letter ${first.toUpperCase()}.`
    };
  }

  if (cfg.startsWith.length && !cfg.startsWith.includes(first)) {
    const label = cfg.startsWith.length === 1
      ? `the letter ${cfg.startsWith[0].toUpperCase()}`
      : formatLetterList(cfg.startsWith, 'or');
    return {
      valid: false,
      reason: 'wrong_start',
      feedback: `Your answer must start with ${label}.`
    };
  }

  if (cfg.startsWithVowel && !/[aeiou]/.test(first)) {
    return {
      valid: false,
      reason: 'wrong_start_vowel',
      feedback: 'Your answer must start with a vowel.'
    };
  }

  if (cfg.startsWithConsonant && /[aeiou]/.test(first)) {
    return {
      valid: false,
      reason: 'wrong_start_consonant',
      feedback: 'Your answer must start with a consonant.'
    };
  }

  if (cfg.forbidEnd.length && cfg.forbidEnd.includes(last)) {
    return {
      valid: false,
      reason: 'forbidden_end',
      feedback: `Your answer cannot end with the letter ${last.toUpperCase()}.`
    };
  }

  if (cfg.endsWith.length && !cfg.endsWith.includes(last)) {
    const label = cfg.endsWith.length === 1
      ? `the letter ${cfg.endsWith[0].toUpperCase()}`
      : formatLetterList(cfg.endsWith, 'or');
    return {
      valid: false,
      reason: 'wrong_end',
      feedback: `Your answer must end with ${label}.`
    };
  }

  if (cfg.endsWithVowel && !/[aeiou]/.test(last)) {
    return {
      valid: false,
      reason: 'wrong_end_vowel',
      feedback: 'Your answer must end with a vowel.'
    };
  }

  if (cfg.endsWithConsonant && /[aeiou]/.test(last)) {
    return {
      valid: false,
      reason: 'wrong_end_consonant',
      feedback: 'Your answer must end with a consonant.'
    };
  }

  if (cfg.startsAndEndsSame && (letters.length < 2 || first !== last)) {
    return {
      valid: false,
      reason: 'start_end_mismatch',
      feedback: 'Your answer must start and end with the same letter.'
    };
  }

  if (cfg.mustContain.length) {
    const missing = cfg.mustContain.filter((ch) => !letters.includes(ch));
    if (missing.length) {
      const label = missing.length === 1
        ? `the letter ${missing[0].toUpperCase()}`
        : `the letters ${formatLetterList(missing, 'and')}`;
      return {
        valid: false,
        reason: 'missing_letter',
        feedback: `Your answer must contain ${label}.`
      };
    }
  }

  if (cfg.doubleLetter && !/(.)\1/.test(letters)) {
    return {
      valid: false,
      reason: 'missing_double_letter',
      feedback: 'Your answer must contain a double letter.'
    };
  }

  if (cfg.forbidDoubleLetter && /(.)\1/.test(letters)) {
    return {
      valid: false,
      reason: 'forbidden_double_letter',
      feedback: 'Your answer cannot contain a double letter.'
    };
  }

  if (cfg.noRepeatedLetters && new Set(letters).size !== letters.length) {
    return {
      valid: false,
      reason: 'repeated_letter',
      feedback: 'Your answer cannot repeat any letters.'
    };
  }

  if (cfg.palindrome && letters !== letters.split('').reverse().join('')) {
    return {
      valid: false,
      reason: 'not_palindrome',
      feedback: 'Your answer must be a palindrome.'
    };
  }

  if (cfg.exactLength > 0 && letters.length !== cfg.exactLength) {
    return {
      valid: false,
      reason: 'wrong_length',
      feedback: `Your answer must be exactly ${cfg.exactLength} letters long.`
    };
  }

  if (cfg.minLength > 0 && letters.length < cfg.minLength) {
    return {
      valid: false,
      reason: 'too_short',
      feedback: `Your answer must be at least ${cfg.minLength} letters long.`
    };
  }

  if (cfg.maxLength > 0 && letters.length > cfg.maxLength) {
    return {
      valid: false,
      reason: 'too_long',
      feedback: `Your answer must be at most ${cfg.maxLength} letters long.`
    };
  }

  return pass;
}

function isSvgMarkup(value) {
  return /<svg[\s>]/i.test(String(value ?? ''));
}

export function normalizeFoundKey(value) {
  const str = String(value ?? '').trim();
  if (isSvgMarkup(str)) {
    return str
      .toLowerCase()
      .replace(/\bid=(["'])([^"']+?)-\d+\1/g, 'id=$1$2$1')
      .replace(/url\(\s*(["']?)#([^)"']+?)-\d+\1\s*\)/g, 'url(#$2)')
      .replace(/\b((?:xlink:)?href)=(["'])#([^"']+?)-\d+\2/g, '$1=$2#$3$2')
      .replace(/\s+/g, ' ')
      .replace(/>\s+</g, '><')
      .trim();
  }
  return replaceSuperscripts(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’'`"]/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/\s+/g, '')
    .replace(/\^\(([+-]?[0-9a-z]+)\)/g, '^$1');
}

export function isAmbiguousAnswer(question, normInput) {
  if (!Array.isArray(question?.ambiguous) || !normInput) return false;
  return question.ambiguous.some(
    (term) => normalizeInput(term, question.inputMode) === normInput
  );
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  const curr = new Array(b.length + 1);

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function getMaxEditDistance(len) {
  if (len < 4) return 0;
  if (len <= 6) return 1;
  if (len <= 11) return 2;
  return 3;
}

function findSpellingSuggestion(question, normInput) {
  if (question.type === 'letter_rack' || question.type === 'number_rack') return null;
  if (question.inputMode !== 'text' || normInput.length < 4) return null;

  const candidates = [];
  for (const tierKey of [...TIER_ORDER].reverse()) {
    for (const ans of question.tiers?.[tierKey] || []) {
      candidates.push({ display: ans, norm: normalizeText(ans) });
    }
  }
  if (question.aliases) {
    for (const [alias, aliasEntry] of Object.entries(question.aliases)) {
      const isObj = aliasEntry && typeof aliasEntry === 'object';
      const display =
        (isObj && aliasEntry.display) ||
        alias.charAt(0).toUpperCase() + alias.slice(1);
      candidates.push({ display, norm: normalizeText(alias) });
    }
  }

  let best = null;
  let bestDist = Infinity;

  for (const cand of candidates) {
    if (!cand.norm || cand.norm.length < 4) continue;
    const maxDist = getMaxEditDistance(Math.max(normInput.length, cand.norm.length));
    if (Math.abs(normInput.length - cand.norm.length) > maxDist) continue;

    const dist = levenshtein(normInput, cand.norm);
    if (dist > 0 && dist <= maxDist && dist < bestDist) {
      bestDist = dist;
      best = cand.display;
    }
  }

  return best;
}

/* =========================================
   1b. Number Rack Exact BigInt Rational Engine, Anti-Padding & All-Ops Scorer
   ========================================= */
function bigAbs(n) {
  return n < 0n ? -n : n;
}

function bigGcd(a, b) {
  let x = bigAbs(a);
  let y = bigAbs(b);
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

function makeRational(num, den = 1n) {
  if (den === 0n) return null;
  if (num === 0n) return { num: 0n, den: 1n };
  let n = num;
  let d = den;
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = bigGcd(n, d);
  return { num: n / g, den: d / g };
}

function ratFromNumber(value) {
  if (typeof value === 'bigint') return { num: value, den: 1n };
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  if (Number.isSafeInteger(num)) return { num: BigInt(num), den: 1n };

  const str = String(value).trim();
  const match = str.match(/^([+-]?)(\d+)(?:\.(\d+))?$/);
  if (!match) return null;
  const sign = match[1] === '-' ? -1n : 1n;
  const intPart = match[2];
  const fracPart = match[3] || '';
  const den = 10n ** BigInt(fracPart.length);
  const combined = BigInt(intPart + fracPart) * sign;
  return makeRational(combined, den);
}

function getNumberRackTargetRational(question) {
  if (
    question?.target &&
    question.target.n !== undefined &&
    question.target.d !== undefined
  ) {
    const n = Number(question.target.n);
    const d = Number(question.target.d);
    if (Number.isSafeInteger(n) && Number.isSafeInteger(d) && d !== 0) {
      return makeRational(BigInt(n), BigInt(d));
    }
  }
  return ratFromNumber(question?.targetValue);
}

function ratAdd(a, b) {
  return makeRational(a.num * b.den + b.num * a.den, a.den * b.den);
}

function ratSub(a, b) {
  return makeRational(a.num * b.den - b.num * a.den, a.den * b.den);
}

function ratMul(a, b) {
  return makeRational(a.num * b.num, a.den * b.den);
}

function ratDiv(a, b) {
  if (b.num === 0n) return null;
  return makeRational(a.num * b.den, a.den * b.num);
}

function ratNeg(a) {
  return { num: -a.num, den: a.den };
}

function ratEqual(a, b) {
  return Boolean(a && b && a.num === b.num && a.den === b.den);
}

function ratIsZero(a) {
  return Boolean(a && a.num === 0n);
}

function ratIsOne(a) {
  return Boolean(a && a.num === 1n && a.den === 1n);
}

function exactNthRoot(val, q) {
  if (val < 0n || q < 2n) return null;
  if (val === 0n) return 0n;
  if (val === 1n) return 1n;

  let hi = 1n;
  while (hi ** q < val) {
    hi <<= 1n;
  }
  let lo = hi >> 1n;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1n;
    const p = mid ** q;
    if (p === val) return mid;
    if (p < val) lo = mid + 1n;
    else hi = mid - 1n;
  }
  return null;
}

function ratPowInt(base, expBig) {
  if (expBig === 0n) {
    if (base.num === 0n) return { value: null, error: '0⁰ is undefined' };
    return { value: { num: 1n, den: 1n }, error: null };
  }

  let curBase = base;
  let e = expBig;
  if (e < 0n) {
    if (curBase.num === 0n) return { value: null, error: 'Cannot divide by 0' };
    curBase = makeRational(curBase.den, curBase.num);
    e = -e;
  }

  if (curBase.num === 0n) return { value: { num: 0n, den: 1n }, error: null };
  if (curBase.den === 1n && curBase.num === 1n) {
    return { value: { num: 1n, den: 1n }, error: null };
  }
  if (curBase.den === 1n && curBase.num === -1n) {
    return { value: { num: e % 2n === 0n ? 1n : -1n, den: 1n }, error: null };
  }

  if (e > 64n) return { value: null, error: 'Power is too large' };
  const maxDigits = Math.max(
    bigAbs(curBase.num).toString().length,
    curBase.den.toString().length
  );
  if (maxDigits * Number(e) > 120) {
    return { value: null, error: 'Result is too large' };
  }

  return {
    value: makeRational(curBase.num ** e, curBase.den ** e),
    error: null
  };
}

function ratPow(base, exp) {
  if (exp.den === 1n) {
    return ratPowInt(base, exp.num);
  }

  const p = exp.num;
  const q = exp.den;
  if (q > 20n) return { value: null, error: 'Not an exact rational power' };

  if (base.num === 0n) {
    if (p > 0n) return { value: { num: 0n, den: 1n }, error: null };
    return { value: null, error: 'Cannot divide by 0' };
  }

  if (base.num < 0n && q % 2n === 0n) {
    return { value: null, error: 'Cannot take an even root of a negative number' };
  }

  const numRoot = exactNthRoot(bigAbs(base.num), q);
  const denRoot = exactNthRoot(base.den, q);
  if (numRoot === null || denRoot === null) {
    return { value: null, error: 'Not an exact rational power' };
  }

  const signedNum = base.num < 0n ? -numRoot : numRoot;
  return ratPowInt(makeRational(signedNum, denRoot), p);
}

function formatRationalDisplay(rat) {
  if (!rat) return '';
  const sign = rat.num < 0n ? '−' : '';
  const absNum = bigAbs(rat.num).toString();
  if (rat.den === 1n) return `${sign}${absNum}`;
  return `${sign}${absNum}/${rat.den.toString()}`;
}

function normalizeNrOpSymbol(op) {
  const s = String(op ?? '').trim();
  if (s === '*' || s === '×') return '×';
  if (s === '/' || s === '÷') return '÷';
  if (s === '-' || s === '−' || s === '–' || s === '—') return '−';
  if (s === '**' || s === '^') return '^';
  if (s === '+' || s === '(' || s === ')') return s;
  return s;
}

function normalizeNumberRackTokens(input) {
  if (Array.isArray(input)) {
    const tokens = [];
    for (const rawTok of input) {
      if (!rawTok || typeof rawTok !== 'object') {
        return { tokens: [], invalidChar: true };
      }
      if (rawTok.type === 'num') {
        const val = Number(rawTok.value);
        if (!Number.isFinite(val)) return { tokens: [], invalidChar: true };
        tokens.push({
          type: 'num',
          value: val,
          tileId: rawTok.tileId !== undefined && rawTok.tileId !== null ? rawTok.tileId : null
        });
      } else if (rawTok.type === 'op') {
        tokens.push({ type: 'op', value: normalizeNrOpSymbol(rawTok.value) });
      } else {
        return { tokens: [], invalidChar: true };
      }
    }
    return { tokens, invalidChar: false };
  }

  const str = String(input ?? '').trim();
  if (!str) return { tokens: [], invalidChar: false };

  const tokens = [];
  let i = 0;
  while (i < str.length) {
    const ch = str[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let numStr = '';
      while (i < str.length && /[0-9.]/.test(str[i])) numStr += str[i++];
      const val = Number(numStr);
      if (!Number.isFinite(val)) return { tokens: [], invalidChar: true };
      tokens.push({ type: 'num', value: val, tileId: null });
      continue;
    }
    if (ch === '*' && str[i + 1] === '*') {
      tokens.push({ type: 'op', value: '^' });
      i += 2;
      continue;
    }
    if ('+-−–—*×/÷^()'.includes(ch)) {
      tokens.push({ type: 'op', value: normalizeNrOpSymbol(ch) });
      i += 1;
      continue;
    }
    return { tokens: [], invalidChar: true };
  }

  return { tokens, invalidChar: false };
}

export function formatNumberRackTokens(input) {
  const { tokens } = normalizeNumberRackTokens(input);
  if (!tokens.length) return '';

  let out = '';
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const prev = i > 0 ? tokens[i - 1] : null;

    if (tok.type === 'num') {
      out += String(tok.value);
      continue;
    }

    const op = tok.value;
    if (op === '^' || op === '(' || op === ')') {
      out += op;
      continue;
    }

    const isUnaryMinus =
      op === '−' &&
      (!prev || (prev.type === 'op' && prev.value !== ')'));

    if (isUnaryMinus) {
      out += '−';
    } else {
      out += ` ${op} `;
    }
  }
  return out.trim();
}

function parseNumberRackAst(tokens) {
  if (!Array.isArray(tokens) || !tokens.length) {
    return { ast: null, error: 'Tap tiles below to build an expression.' };
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const eat = () => tokens[pos++];

  function parseExpr() {
    let node = parseTerm();
    if (!node) return null;
    while (peek()?.type === 'op' && (peek().value === '+' || peek().value === '−')) {
      const op = eat().value;
      const right = parseTerm();
      if (!right) return null;
      node = { type: 'bin', op, left: node, right };
    }
    return node;
  }

  function parseTerm() {
    let node = parseUnary();
    if (!node) return null;
    while (peek()?.type === 'op' && (peek().value === '×' || peek().value === '÷')) {
      const op = eat().value;
      const right = parseUnary();
      if (!right) return null;
      node = { type: 'bin', op, left: node, right };
    }
    return node;
  }

  function parseUnary() {
    if (peek()?.type === 'op' && peek().value === '−') {
      eat();
      const arg = parseUnary();
      if (!arg) return null;
      return { type: 'unary', op: '−', arg };
    }
    return parsePower();
  }

  function parsePower() {
    const base = parseAtom();
    if (!base) return null;
    if (peek()?.type === 'op' && peek().value === '^') {
      eat();
      const exp = parseUnary();
      if (!exp) return null;
      return { type: 'bin', op: '^', left: base, right: exp };
    }
    return base;
  }

  function parseAtom() {
    const tok = peek();
    if (!tok) return null;

    if (tok.type === 'num') {
      eat();
      return { type: 'num', value: tok.value, tileId: tok.tileId ?? null };
    }

    if (tok.type === 'op' && tok.value === '(') {
      eat();
      const inner = parseExpr();
      if (!inner || peek()?.type !== 'op' || peek().value !== ')') return null;
      eat();
      return inner;
    }

    return null;
  }

  const ast = parseExpr();
  if (!ast || pos !== tokens.length) {
    return {
      ast: null,
      error: 'Check your brackets and operators — expression is incomplete.'
    };
  }
  return { ast, error: null };
}

function evalNumberRackAst(node) {
  if (!node) return { value: null, error: 'Invalid expression' };

  switch (node.type) {
    case 'num': {
      const r = ratFromNumber(node.value);
      return r ? { value: r, error: null } : { value: null, error: 'Invalid number' };
    }
    case 'unary': {
      const inner = evalNumberRackAst(node.arg);
      if (!inner.value) return inner;
      return { value: ratNeg(inner.value), error: null };
    }
    case 'bin': {
      const l = evalNumberRackAst(node.left);
      if (!l.value) return l;
      const r = evalNumberRackAst(node.right);
      if (!r.value) return r;

      if (node.op === '+') return { value: ratAdd(l.value, r.value), error: null };
      if (node.op === '−') return { value: ratSub(l.value, r.value), error: null };
      if (node.op === '×') return { value: ratMul(l.value, r.value), error: null };
      if (node.op === '÷') {
        const res = ratDiv(l.value, r.value);
        return res
          ? { value: res, error: null }
          : { value: null, error: 'Cannot divide by 0' };
      }
      if (node.op === '^') return ratPow(l.value, r.value);
      return { value: null, error: 'Unsupported operator' };
    }
    default:
      return { value: null, error: 'Invalid expression' };
  }
}

function flattenNrAdditiveTop(node, out = []) {
  if (node.type === 'bin' && node.op === '+') {
    flattenNrAdditiveTop(node.left, out);
    flattenNrAdditiveTop(node.right, out);
  } else if (node.type === 'bin' && node.op === '−') {
    flattenNrAdditiveTop(node.left, out);
    out.push({ sign: -1, node: node.right });
  } else {
    out.push({ sign: 1, node });
  }
  return out;
}

function buildNrAdditive(terms) {
  if (!terms.length) return { type: 'num', value: 0, tileId: null };
  let acc = terms[0].sign === 1
    ? terms[0].node
    : { type: 'unary', op: '−', arg: terms[0].node };
  for (let i = 1; i < terms.length; i++) {
    acc = {
      type: 'bin',
      op: terms[i].sign === 1 ? '+' : '−',
      left: acc,
      right: terms[i].node
    };
  }
  return acc;
}

function flattenNrMultiplicativeTop(node, out = { num: [], den: [] }) {
  if (node.type === 'bin' && node.op === '×') {
    flattenNrMultiplicativeTop(node.left, out);
    flattenNrMultiplicativeTop(node.right, out);
  } else if (node.type === 'bin' && node.op === '÷') {
    flattenNrMultiplicativeTop(node.left, out);
    out.den.push(node.right);
  } else {
    out.num.push(node);
  }
  return out;
}

function buildNrMultiplicative({ num, den }) {
  let acc = num.length
    ? num.reduce((a, b) => ({ type: 'bin', op: '×', left: a, right: b }))
    : { type: 'num', value: 1, tileId: null };
  for (const d of den) {
    acc = { type: 'bin', op: '÷', left: acc, right: d };
  }
  return acc;
}

function stripZeroSumAdditiveSubsets(terms) {
  let list = [...terms];
  let removed = false;

  // Pairwise opposite cancellation first (handles any list length)
  let changed = true;
  while (changed && list.length > 2) {
    changed = false;
    for (let i = 0; i < list.length && !changed; i++) {
      for (let j = i + 1; j < list.length && !changed; j++) {
        if (ratIsZero(ratAdd(list[i].signedVal, list[j].signedVal))) {
          list.splice(j, 1);
          list.splice(i, 1);
          removed = true;
          changed = true;
        }
      }
    }
  }

  // Exact proper-subset zero-sum cancellation for up to 10 terms (e.g. +2 + 3 − 5)
  while (list.length >= 3 && list.length <= 10) {
    const n = list.length;
    const totalMasks = 1 << n;
    let foundMask = 0;

    for (let mask = 1; mask < totalMasks - 1; mask++) {
      let sum = { num: 0n, den: 1n };
      for (let bit = 0; bit < n; bit++) {
        if (mask & (1 << bit)) {
          sum = ratAdd(sum, list[bit].signedVal);
        }
      }
      if (ratIsZero(sum)) {
        foundMask = mask;
        break;
      }
    }

    if (!foundMask) break;
    list = list.filter((_, idx) => !(foundMask & (1 << idx)));
    removed = true;
  }

  return { terms: list, removed };
}

function stripUnitRatioMultiplicativeSubsets(numItems, denItems) {
  let nums = [...numItems];
  let dens = [...denItems];
  let removed = false;

  // Pairwise matching factor cancellation (only if at least one factor survives overall)
  let changed = true;
  while (changed && nums.length > 0 && dens.length > 0 && nums.length + dens.length > 2) {
    changed = false;
    for (let i = 0; i < nums.length && !changed; i++) {
      for (let j = 0; j < dens.length && !changed; j++) {
        if (ratEqual(nums[i].val, dens[j].val)) {
          nums.splice(i, 1);
          dens.splice(j, 1);
          removed = true;
          changed = true;
        }
      }
    }
  }

  // Exact proper-subset unit-ratio cancellation for up to 10 factors (e.g. ×2 ×3 ÷6)
  while (
    nums.length > 0 &&
    dens.length > 0 &&
    nums.length + dens.length > 2 &&
    nums.length + dens.length <= 10
  ) {
    const numProducts = new Map();
    const numTotal = 1 << nums.length;
    for (let mask = 1; mask < numTotal; mask++) {
      let prod = { num: 1n, den: 1n };
      for (let b = 0; b < nums.length; b++) {
        if (mask & (1 << b)) prod = ratMul(prod, nums[b].val);
      }
      const key = `${prod.num}/${prod.den}`;
      if (!numProducts.has(key)) numProducts.set(key, mask);
    }

    let matchNumMask = 0;
    let matchDenMask = 0;
    const denTotal = 1 << dens.length;
    for (let dMask = 1; dMask < denTotal && !matchNumMask; dMask++) {
      let prod = { num: 1n, den: 1n };
      for (let b = 0; b < dens.length; b++) {
        if (dMask & (1 << b)) prod = ratMul(prod, dens[b].val);
      }
      const key = `${prod.num}/${prod.den}`;
      const nMask = numProducts.get(key);
      if (nMask) {
        // Ensure at least one factor remains in num or den (proper subset)
        const leavesSomething =
          nMask !== numTotal - 1 || dMask !== denTotal - 1;
        if (leavesSomething) {
          matchNumMask = nMask;
          matchDenMask = dMask;
        }
      }
    }

    if (!matchNumMask) break;
    nums = nums.filter((_, idx) => !(matchNumMask & (1 << idx)));
    dens = dens.filter((_, idx) => !(matchDenMask & (1 << idx)));
    removed = true;
  }

  return { nums, dens, removed };
}

function stripNumberRackPadding(node) {
  if (!node) return { node, hadPadding: false };

  if (node.type === 'num') {
    return { node, hadPadding: false };
  }

  if (node.type === 'unary') {
    const inner = stripNumberRackPadding(node.arg);
    if (inner.node.type === 'unary' && inner.node.op === '−') {
      return { node: inner.node.arg, hadPadding: true };
    }
    // Cancel outer unary minus with an inner unary minus factor inside × / ÷
    // (e.g. −(4 × (−6)) -> 4 × 6, −(24 ÷ (−1)) -> 24)
    if (inner.node.type === 'bin' && (inner.node.op === '×' || inner.node.op === '÷')) {
      const { num, den } = flattenNrMultiplicativeTop(inner.node);
      const negNumIdx = num.findIndex((f) => f.type === 'unary' && f.op === '−');
      if (negNumIdx !== -1) {
        num[negNumIdx] = num[negNumIdx].arg;
        const rebuilt = buildNrMultiplicative({ num, den });
        return { node: stripNumberRackPadding(rebuilt).node, hadPadding: true };
      }
      const negDenIdx = den.findIndex((f) => f.type === 'unary' && f.op === '−');
      if (negDenIdx !== -1) {
        den[negDenIdx] = den[negDenIdx].arg;
        const rebuilt = buildNrMultiplicative({ num, den });
        return { node: stripNumberRackPadding(rebuilt).node, hadPadding: true };
      }
    }
    const innerVal = evalNumberRackAst(inner.node).value;
    if (innerVal && ratIsZero(innerVal)) {
      return { node: inner.node, hadPadding: true };
    }
    return {
      node: { type: 'unary', op: '−', arg: inner.node },
      hadPadding: inner.hadPadding
    };
  }

  if (node.type !== 'bin') return { node, hadPadding: false };

  if (node.op === '+' || node.op === '−') {
    const rawTerms = flattenNrAdditiveTop(node);
    let hadPadding = false;
    const cleaned = rawTerms.map((t) => {
      const c = stripNumberRackPadding(t.node);
      if (c.hadPadding) hadPadding = true;
      const val = evalNumberRackAst(c.node).value;
      const signedVal = val ? (t.sign === 1 ? val : ratNeg(val)) : null;
      return { sign: t.sign, node: c.node, val, signedVal };
    });

    if (cleaned.some((t) => !t.val)) {
      return { node, hadPadding };
    }

    let nodeModified = false;

    // Drop zero-valued terms (only if at least one term remains)
    const nonZero = cleaned.filter((t) => !ratIsZero(t.val));
    let working = cleaned;
    if (nonZero.length > 0 && nonZero.length < cleaned.length) {
      working = nonZero;
      hadPadding = true;
      nodeModified = true;
    }

    // Cancel proper zero-sum subsets (e.g. +5 − 5, +2 + 3 − 5)
    const subsetRes = stripZeroSumAdditiveSubsets(working);
    if (subsetRes.removed) {
      working = subsetRes.terms;
      hadPadding = true;
      nodeModified = true;
    }

    if (!nodeModified && !hadPadding) {
      return { node, hadPadding: false };
    }

    return {
      node: buildNrAdditive(working),
      hadPadding
    };
  }

  if (node.op === '×' || node.op === '÷') {
    const { num: rawNum, den: rawDen } = flattenNrMultiplicativeTop(node);
    let hadPadding = false;
    let nodeModified = false;

    const cleanNum = rawNum.map((f) => {
      const c = stripNumberRackPadding(f);
      if (c.hadPadding) hadPadding = true;
      return c.node;
    });
    const cleanDen = rawDen.map((f) => {
      const c = stripNumberRackPadding(f);
      if (c.hadPadding) hadPadding = true;
      return c.node;
    });

    // Cancel pairs of unary minuses across multiplicative factors (e.g. (−4) × (−6) -> 4 × 6)
    const negSlots = [];
    cleanNum.forEach((f, idx) => {
      if (f.type === 'unary' && f.op === '−') negSlots.push({ arr: cleanNum, idx });
    });
    cleanDen.forEach((f, idx) => {
      if (f.type === 'unary' && f.op === '−') negSlots.push({ arr: cleanDen, idx });
    });
    while (negSlots.length >= 2) {
      const a = negSlots.pop();
      const b = negSlots.pop();
      a.arr[a.idx] = a.arr[a.idx].arg;
      b.arr[b.idx] = b.arr[b.idx].arg;
      hadPadding = true;
      nodeModified = true;
    }

    const numItems = cleanNum.map((n) => ({ node: n, val: evalNumberRackAst(n).value }));
    const denItems = cleanDen.map((n) => ({ node: n, val: evalNumberRackAst(n).value }));

    if (numItems.some((f) => !f.val) || denItems.some((f) => !f.val)) {
      return { node, hadPadding };
    }

    // Anything multiplied by 0 collapses to that 0 factor
    const zeroItem = numItems.find((f) => ratIsZero(f.val));
    if (zeroItem && numItems.length + denItems.length > 1) {
      return { node: zeroItem.node, hadPadding: true };
    }

    // Drop unit factors (× 1, ÷ 1, × 2^0, ÷ (3 − 2)) while keeping at least one factor.
    // Preserve a sole numerator equal to 1 when dividing (e.g. 1 ÷ 2 or (4 − 3) ÷ 2).
    let keptNum = numItems.filter((f) => !ratIsOne(f.val));
    let keptDen = denItems.filter((f) => !ratIsOne(f.val));
    if (keptNum.length + keptDen.length === 0) {
      keptNum = numItems;
      keptDen = denItems;
    } else {
      if (keptNum.length === 0 && keptDen.length > 0 && numItems.length > 0) {
        keptNum = [numItems[0]];
      }
      if (keptNum.length < numItems.length || keptDen.length < denItems.length) {
        hadPadding = true;
        nodeModified = true;
      }
    }

    // Cancel proper unit-ratio subsets (e.g. ×5 ÷5, ×2 ×3 ÷6)
    const ratioRes = stripUnitRatioMultiplicativeSubsets(keptNum, keptDen);
    if (ratioRes.removed) {
      keptNum = ratioRes.nums;
      keptDen = ratioRes.dens;
      hadPadding = true;
      nodeModified = true;
    }

    if (!nodeModified && !hadPadding) {
      return { node, hadPadding: false };
    }

    return {
      node: buildNrMultiplicative({
        num: keptNum.map((f) => f.node),
        den: keptDen.map((f) => f.node)
      }),
      hadPadding
    };
  }

  if (node.op === '^') {
    const l = stripNumberRackPadding(node.left);
    const r = stripNumberRackPadding(node.right);
    let hadPadding = l.hadPadding || r.hadPadding;

    const baseVal = evalNumberRackAst(l.node).value;
    const expVal = evalNumberRackAst(r.node).value;

    // Strip x^1 -> x, 1^k -> 1, and 0^k (k > 0) -> 0
    if (expVal && ratIsOne(expVal)) {
      return { node: l.node, hadPadding: true };
    }
    if (baseVal && ratIsOne(baseVal)) {
      return { node: l.node, hadPadding: true };
    }
    if (baseVal && ratIsZero(baseVal) && expVal && expVal.num > 0n) {
      return { node: l.node, hadPadding: true };
    }

    return {
      node: { type: 'bin', op: '^', left: l.node, right: r.node },
      hadPadding
    };
  }

  return { node, hadPadding: false };
}

function collectNrOps(node, out = new Set()) {
  if (!node) return out;
  if (node.type === 'unary' && node.op === '−') {
    out.add('−');
    collectNrOps(node.arg, out);
  } else if (node.type === 'bin') {
    out.add(node.op);
    collectNrOps(node.left, out);
    collectNrOps(node.right, out);
  }
  return out;
}

function nrAstContainsNumber(node, targetNumber) {
  if (!node) return false;
  if (node.type === 'num') return Number(node.value) === Number(targetNumber);
  if (node.type === 'unary') return nrAstContainsNumber(node.arg, targetNumber);
  if (node.type === 'bin') {
    return (
      nrAstContainsNumber(node.left, targetNumber) ||
      nrAstContainsNumber(node.right, targetNumber)
    );
  }
  return false;
}

function nrAstToString(node) {
  if (!node) return '';
  if (node.type === 'num') return String(node.value);
  if (node.type === 'unary') {
    const inner = nrAstToString(node.arg);
    return node.arg.type === 'bin' ? `−(${inner})` : `−${inner}`;
  }
  if (node.type === 'bin') {
    const prec = (n) => {
      if (!n) return 5;
      if (n.type === 'bin') {
        if (n.op === '+' || n.op === '−') return 1;
        if (n.op === '×' || n.op === '÷') return 2;
        if (n.op === '^') return 4;
      }
      if (n.type === 'unary') return 3;
      return 5;
    };
    const p = prec(node);
    const lp = prec(node.left);
    const rp = prec(node.right);
    const needL = node.op === '^' ? lp <= p : lp < p;
    const needR = node.op === '−' || node.op === '÷' ? rp <= p : rp < p;
    const lStr = needL ? `(${nrAstToString(node.left)})` : nrAstToString(node.left);
    const rStr = needR ? `(${nrAstToString(node.right)})` : nrAstToString(node.right);
    if (node.op === '^') return `${lStr}^${rStr}`;
    return `${lStr} ${node.op} ${rStr}`;
  }
  return '';
}

export function validateNumberRackInput(question, input) {
  const { tokens, invalidChar } = normalizeNumberRackTokens(input);
  const rackNumbers = Array.isArray(question?.numbers)
    ? question.numbers.map(Number).filter(Number.isFinite)
    : [];
  const allowedOps =
    Array.isArray(question?.operators) && question.operators.length
      ? question.operators.map(normalizeNrOpSymbol)
      : NUMBER_RACK_DEFAULT_OPS;
  const allowReuse = Boolean(question?.allowReuse);
  const hasRequired =
    question?.requiredNumber !== undefined && question?.requiredNumber !== null;
  const requiredNumber = hasRequired ? Number(question.requiredNumber) : null;

  if (invalidChar) {
    return {
      valid: false,
      reason: 'invalid_char',
      tokens: [],
      invalidNumbers: [],
      overusedNumbers: [],
      invalidOps: [],
      missingRequired: hasRequired,
      feedback: 'Only use numbers and operators from the rack.'
    };
  }

  if (!tokens.length) {
    return {
      valid: false,
      reason: 'empty',
      tokens: [],
      invalidNumbers: [],
      overusedNumbers: [],
      invalidOps: [],
      missingRequired: hasRequired,
      feedback: 'Tap tiles below to build an expression.'
    };
  }

  const rackCounts = new Map();
  for (const n of rackNumbers) {
    rackCounts.set(n, (rackCounts.get(n) || 0) + 1);
  }

  const usedCounts = new Map();
  const usedTileIds = new Set();
  const invalidNumSet = new Set();
  const overusedNumSet = new Set();
  const invalidOpSet = new Set();
  let usedRequired = !hasRequired;

  for (const tok of tokens) {
    if (tok.type === 'op') {
      if (!allowedOps.includes(tok.value)) {
        invalidOpSet.add(tok.value);
      }
      continue;
    }

    if (tok.type === 'num') {
      const val = Number(tok.value);
      if (hasRequired && val === requiredNumber) {
        usedRequired = true;
      }

      if (rackNumbers.length && !rackCounts.has(val)) {
        invalidNumSet.add(val);
      } else if (rackNumbers.length && !allowReuse) {
        const nextCount = (usedCounts.get(val) || 0) + 1;
        usedCounts.set(val, nextCount);
        const dupTile = tok.tileId !== null && usedTileIds.has(tok.tileId);
        if (tok.tileId !== null) usedTileIds.add(tok.tileId);
        if (nextCount > rackCounts.get(val) || dupTile) {
          overusedNumSet.add(val);
        }
      }
    }
  }

  const invalidNumbers = [...invalidNumSet];
  const overusedNumbers = [...overusedNumSet];
  const invalidOps = [...invalidOpSet];
  const missingRequired = !usedRequired;

  if (invalidNumbers.length) {
    return {
      valid: false,
      reason: 'invalid_numbers',
      tokens,
      invalidNumbers,
      overusedNumbers,
      invalidOps,
      missingRequired,
      feedback: `Only use numbers from the rack (not allowed: ${invalidNumbers.join(', ')}).`
    };
  }

  if (overusedNumbers.length) {
    return {
      valid: false,
      reason: 'overused_numbers',
      tokens,
      invalidNumbers,
      overusedNumbers,
      invalidOps,
      missingRequired,
      feedback: `Each number tile can only be used once (too many: ${overusedNumbers.join(', ')}).`
    };
  }

  if (invalidOps.length) {
    return {
      valid: false,
      reason: 'invalid_ops',
      tokens,
      invalidNumbers,
      overusedNumbers,
      invalidOps,
      missingRequired,
      feedback: `Operator not allowed on this board: ${invalidOps.join(', ')}.`
    };
  }

  if (missingRequired) {
    return {
      valid: false,
      reason: 'missing_required',
      tokens,
      invalidNumbers,
      overusedNumbers,
      invalidOps,
      missingRequired,
      feedback: `Your expression must include the gold number ${requiredNumber}.`
    };
  }

  return {
    valid: true,
    reason: null,
    tokens,
    invalidNumbers: [],
    overusedNumbers: [],
    invalidOps: [],
    missingRequired: false,
    feedback: ''
  };
}

export function evalNumberRackPreview(question, input) {
  const allowedOps =
    Array.isArray(question?.operators) && question.operators.length
      ? question.operators.map(normalizeNrOpSymbol)
      : NUMBER_RACK_DEFAULT_OPS;
  const checklistOps = NUMBER_RACK_BINARY_OPS.filter((op) => allowedOps.includes(op));
  const hasRequired =
    question?.requiredNumber !== undefined && question?.requiredNumber !== null;
  const requiredNumber = hasRequired ? Number(question.requiredNumber) : null;
  const targetRat = getNumberRackTargetRational(question);

  const validation = validateNumberRackInput(question, input);
  const { tokens } = validation;
  const display = formatNumberRackTokens(tokens);

  const rawOpSet = new Set();
  for (const tok of tokens) {
    if (tok.type === 'op' && checklistOps.includes(tok.value)) {
      rawOpSet.add(tok.value);
    }
  }
  const rawOps = checklistOps.filter((op) => rawOpSet.has(op));

  if (!tokens.length) {
    return {
      tokens: [],
      display: '',
      validTiles: true,
      validSyntax: false,
      hasValue: false,
      value: null,
      displayValue: '',
      equalsTarget: false,
      rawOps: [],
      activeOps: [],
      paddedOps: [],
      checklistOps: [],
      hadPadding: false,
      hasRequired: !hasRequired,
      missingRequired: hasRequired,
      requiredSurvived: !hasRequired,
      evalError: null,
      feedback: ''
    };
  }

  const parsed = parseNumberRackAst(tokens);
  if (!parsed.ast) {
    return {
      tokens,
      display,
      validTiles: validation.valid || validation.reason === 'missing_required',
      validSyntax: false,
      hasValue: false,
      value: null,
      displayValue: '',
      equalsTarget: false,
      rawOps,
      activeOps: [],
      paddedOps: [],
      checklistOps: rawOps,
      hadPadding: false,
      hasRequired: !validation.missingRequired,
      missingRequired: validation.missingRequired,
      requiredSurvived: !validation.missingRequired,
      evalError: null,
      feedback: validation.valid ? parsed.error : validation.feedback
    };
  }

  const evaluated = evalNumberRackAst(parsed.ast);
  if (!evaluated.value) {
    return {
      tokens,
      display,
      validTiles: validation.valid || validation.reason === 'missing_required',
      validSyntax: true,
      hasValue: false,
      value: null,
      displayValue: '',
      equalsTarget: false,
      rawOps,
      activeOps: [],
      paddedOps: [],
      checklistOps: rawOps,
      hadPadding: false,
      hasRequired: !validation.missingRequired,
      missingRequired: validation.missingRequired,
      requiredSurvived: !validation.missingRequired,
      evalError: evaluated.error,
      feedback: evaluated.error
    };
  }

  const { node: cleanAst, hadPadding } = stripNumberRackPadding(parsed.ast);
  const cleanOpSet = collectNrOps(cleanAst);
  const activeOps = checklistOps.filter(
    (op) => cleanOpSet.has(op) && rawOpSet.has(op)
  );
  const paddedOps = rawOps.filter((op) => !activeOps.includes(op));
  const equalsTarget = Boolean(targetRat && ratEqual(evaluated.value, targetRat));
  const requiredSurvived = !hasRequired || nrAstContainsNumber(cleanAst, requiredNumber);

  return {
    tokens,
    display,
    validTiles: validation.valid || validation.reason === 'missing_required',
    validSyntax: true,
    hasValue: true,
    value: evaluated.value,
    displayValue: formatRationalDisplay(evaluated.value),
    equalsTarget,
    rawOps,
    activeOps,
    paddedOps,
    checklistOps: activeOps,
    hadPadding,
    hasRequired: !validation.missingRequired,
    missingRequired: validation.missingRequired,
    requiredSurvived,
    evalError: null,
    feedback: validation.valid ? '' : validation.feedback
  };
}

function scoreNumberRack(question, rawInput) {
  const validation = validateNumberRackInput(question, rawInput);
  const display = formatNumberRackTokens(validation.tokens);

  if (!validation.valid) {
    return { rarity: 'miss', feedback: validation.feedback, display };
  }

  const parsed = parseNumberRackAst(validation.tokens);
  if (!parsed.ast) {
    return { rarity: 'miss', feedback: parsed.error, display };
  }

  const evaluated = evalNumberRackAst(parsed.ast);
  if (!evaluated.value) {
    return { rarity: 'miss', feedback: evaluated.error, display };
  }

  const targetRat = getNumberRackTargetRational(question);
  if (!targetRat || !ratEqual(evaluated.value, targetRat)) {
    const targetLabel =
      question.targetDisplay ?? formatRationalDisplay(targetRat) ?? question.targetValue;
    return {
      rarity: 'miss',
      feedback: `Your expression equals ${formatRationalDisplay(evaluated.value)}, not ${targetLabel}.`,
      display
    };
  }

  const { node: cleanAst } = stripNumberRackPadding(parsed.ast);

  const isBareNumber =
    cleanAst.type === 'num' ||
    (cleanAst.type === 'unary' && cleanAst.arg.type === 'num');
  if (isBareNumber) {
    return {
      rarity: 'miss',
      feedback: 'Use at least one operation rather than just the target number itself.',
      display
    };
  }

  const hasRequired =
    question.requiredNumber !== undefined && question.requiredNumber !== null;
  if (hasRequired && !nrAstContainsNumber(cleanAst, Number(question.requiredNumber))) {
    return {
      rarity: 'miss',
      feedback: `The gold number ${question.requiredNumber} was cancelled out — use it meaningfully.`,
      display
    };
  }

  const rawNorm = normalizeEquationString(display);
  const cleanNorm = normalizeEquationString(nrAstToString(cleanAst));
  if (matchesMathillionPattern(question, rawNorm, cleanNorm)) {
    return {
      rarity: 'mathillion',
      feedback: question.mathillionNote || 'One in a Math-illion!',
      display
    };
  }

  const allowedOps =
    Array.isArray(question.operators) && question.operators.length
      ? question.operators.map(normalizeNrOpSymbol)
      : NUMBER_RACK_DEFAULT_OPS;
  const checklistOps = NUMBER_RACK_BINARY_OPS.filter((op) => allowedOps.includes(op));
  const rawOpSet = collectNrOps(parsed.ast);
  const cleanOpSet = collectNrOps(cleanAst);
  const activeOps = checklistOps.filter(
    (op) => cleanOpSet.has(op) && rawOpSet.has(op)
  );

  const opCount = activeOps.length;
  const hasPower = activeOps.includes('^');
  const totalAvailableOps = checklistOps.length;

  if (opCount === 0) {
    return {
      rarity: 'miss',
      feedback: 'Use at least one operation rather than just the target number itself.',
      display
    };
  }

  // All-Ops mastery: using every available binary operator (default all 5: + − × ÷ ^)
  if (totalAvailableOps >= 2 && opCount >= totalAvailableOps) {
    return {
      rarity: 'mathillion',
      feedback:
        question.mathillionNote ||
        (totalAvailableOps === 5
          ? 'All 5 operations (+ − × ÷ xʸ) — One in a Math-illion!'
          : `All ${totalAvailableOps} operations combined — One in a Math-illion!`),
      display
    };
  }

  // Base ladder: 1 op -> Common (0), 2 -> Uncommon (1), 3 -> Rare (2), 4 -> Epic (3)
  // Power Boost: surviving ^ bumps +1 tier (up to Epic)
  let rank = Math.min(3, opCount - 1);
  if (hasPower) {
    rank = Math.min(3, rank + 1);
  }

  const rarity = NUMBER_RACK_RANK_TO_TIER[rank] || 'common';
  let feedback = 'Single-operation expression.';

  if (rarity === 'epic') {
    feedback = hasPower
      ? 'Multi-operation expression with a Power Boost.'
      : 'All 4 arithmetic operations combined.';
  } else if (rarity === 'rare') {
    feedback = hasPower
      ? 'Operations combined with a Power Boost.'
      : 'Three distinct operations combined.';
  } else if (rarity === 'uncommon') {
    feedback = hasPower
      ? 'Power Boost applied.'
      : 'Two distinct operations combined.';
  }

  return { rarity, feedback, display };
}

/* =========================================
   2. Rule-Based Epic Evaluators
   ========================================= */
function isPrime(n) {
  if (!Number.isInteger(n) || n < 2) return false;
  if (n === 2) return true;
  if (n % 2 === 0) return false;
  for (let i = 3; i * i <= n; i += 2) {
    if (n % i === 0) return false;
  }
  return true;
}

function digitSum(n) {
  return String(n)
    .split('')
    .reduce((sum, ch) => sum + Number(ch), 0);
}

function reverseNumber(n) {
  return Number(String(n).split('').reverse().join(''));
}

function isPalindrome(n) {
  const s = String(n);
  return s === s.split('').reverse().join('');
}

const NO_E_THOUSANDS = new Set([0, 2, 4, 6]);
const NO_E_REMAINDERS = new Set([
  0, 2, 4, 6,
  30, 32, 34, 36,
  40, 42, 44, 46,
  50, 52, 54, 56,
  60, 62, 64, 66
]);

const NAMED_EVEN_POLYGONS_GTE_14 = new Set([
  'tetradecagon', 'tetrakaidecagon', 'hexadecagon', 'hexakaidecagon',
  'octadecagon', 'octakaidecagon', 'icosagon', 'triacontagon',
  'pentacontagon', 'hectogon', 'hecatontagon', 'chiliagon',
  'myriagon', 'megagon'
]);

function checkEpicRule(ruleName, normValue) {
  const num = /^\d+$/.test(normValue) ? Number(normValue) : NaN;

  switch (ruleName) {
    case 'prime_lt_500':
      return Number.isInteger(num) && num >= 2 && num < 500 && isPrime(num);

    case 'square_lt_2000':
      return Number.isInteger(num) && num >= 1 && num < 2000 && Number.isInteger(Math.sqrt(num));

    case 'triangular_lt_10000':
      return Number.isInteger(num) && num >= 1 && num < 10000 && Number.isInteger(Math.sqrt(8 * num + 1));

    case 'linear_7n_plus_1_lt_500':
      return Number.isInteger(num) && num >= 8 && num < 500 && (num - 1) % 7 === 0;

    case 'quadratic_n2_plus_n_lt_5000': {
      if (!Number.isInteger(num) || num < 2 || num >= 5000) return false;
      const disc = 4 * num + 1;
      const root = Math.round(Math.sqrt(disc));
      return root * root === disc;
    }

    case 'cube_surface_area_lt_10000': {
      if (!Number.isInteger(num) || num < 6 || num >= 10000 || num % 6 !== 0) return false;
      const s2 = num / 6;
      const s = Math.round(Math.sqrt(s2));
      return s * s === s2;
    }

    case 'multiple_of_12_lt_500':
      return Number.isInteger(num) && num >= 12 && num < 500 && num % 12 === 0;

    case 'no_letter_e_lt_10000':
      return (
        Number.isInteger(num) &&
        num >= 1 &&
        num < 10000 &&
        NO_E_THOUSANDS.has(Math.floor(num / 1000)) &&
        NO_E_REMAINDERS.has(num % 1000)
      );

    case 'regular_even_polygon_gte_14': {
      const m = normValue.match(/^regular (\d+)\s*(?:gon|sided polygon)$/);
      if (m) {
        const sides = Number(m[1]);
        return sides >= 14 && sides % 2 === 0;
      }
      const named = normValue.match(/^regular ([a-z]+)$/);
      return Boolean(named && NAMED_EVEN_POLYGONS_GTE_14.has(named[1]));
    }

    case 'composite_ends_3_lt_1000':
      return Number.isInteger(num) && num > 1 && num < 1000 && num % 10 === 3 && !isPrime(num);

    case 'mult9_digitsum_gt_9_lt_1000':
      return Number.isInteger(num) && num >= 1 && num < 1000 && num % 9 === 0 && digitSum(num) > 9;

    case 'square_lt_1000':
      return Number.isInteger(num) && num >= 1 && num < 1000 && Number.isInteger(Math.sqrt(num));

    case 'prime_reverse_composite_lt_1000': {
      if (!Number.isInteger(num) || num < 2 || num >= 1000 || !isPrime(num)) {
        return false;
      }
      const rev = reverseNumber(num);
      return rev > 1 && !isPrime(rev);
    }

    case 'mult11_not_palindrome_lt_1000':
      return Number.isInteger(num) && num >= 1 && num < 1000 && num % 11 === 0 && !isPalindrome(num);

    default:
      return false;
  }
}

/* =========================================
   3. Safe Scientific Math Parser, Anti-Cheese AST Cleaner & Concept-Combo Evaluator
   ========================================= */
function factorial(n) {
  // Cap at 18 so every factorial stays exact inside Number.MAX_SAFE_INTEGER
  if (!Number.isInteger(n) || n < 0 || n > 18) return NaN;
  let acc = 1;
  for (let i = 2; i <= n; i++) acc *= i;
  return acc;
}

const FUNC_NAMES = new Set(['sin', 'cos', 'tan', 'sqrt', 'cbrt', 'log', 'ln', 'abs']);
const TRIG_FUNCS = new Set(['sin', 'cos', 'tan']);
const LOG_FUNCS = new Set(['log', 'ln']);
const TRIG_OR_LOG_FUNCS = new Set(['sin', 'cos', 'tan', 'log', 'ln']);
const MATH_WORD_SYMBOLS = [
  'sqrt', 'cbrt', 'sin', 'cos', 'tan', 'log', 'abs', 'ln', 'pi', 'x', 'e'
];

function tokenizeMath(expr) {
  const tokens = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) { i++; continue; }

    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) numStr += expr[i++];
      const val = Number(numStr);
      if (Number.isNaN(val)) return null;
      tokens.push({ type: 'num', value: val });
      continue;
    }

    if (ch === '√') {
      tokens.push({ type: 'func', value: 'sqrt' });
      i++;
      continue;
    }

    if (ch === '∛') {
      tokens.push({ type: 'func', value: 'cbrt' });
      i++;
      continue;
    }

    if (ch === 'π') {
      tokens.push({ type: 'num', value: Math.PI, isConst: true });
      i++;
      continue;
    }

    if (/[a-z]/.test(ch)) {
      let word = '';
      while (i < expr.length && /[a-z]/.test(expr[i])) word += expr[i++];
      let wPos = 0;
      while (wPos < word.length) {
        const sym = MATH_WORD_SYMBOLS.find((s) => word.startsWith(s, wPos));
        if (!sym) return null;
        if (sym === 'x') {
          tokens.push({ type: 'var', value: 'x' });
        } else if (sym === 'pi') {
          tokens.push({ type: 'num', value: Math.PI, isConst: true });
        } else if (sym === 'e') {
          tokens.push({ type: 'num', value: Math.E, isConst: true });
        } else {
          tokens.push({ type: 'func', value: sym });
        }
        wPos += sym.length;
      }
      continue;
    }

    if ('+-*/^!()'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    return null;
  }

  const expanded = [];
  for (let idx = 0; idx < tokens.length; idx++) {
    const cur = tokens[idx];
    const prev = expanded[expanded.length - 1];
    if (prev) {
      const prevEndsVal =
        prev.type === 'num' ||
        prev.type === 'var' ||
        (prev.type === 'op' && (prev.value === ')' || prev.value === '!'));
      const curStartsVal =
        cur.type === 'var' ||
        cur.type === 'func' ||
        (cur.type === 'op' && cur.value === '(') ||
        (cur.type === 'num' && (prev.type !== 'num' || prev.isConst || cur.isConst));
      if (prevEndsVal && curStartsVal) {
        expanded.push({ type: 'op', value: '*', implicit: true });
      }
    }
    expanded.push(cur);
  }
  return expanded;
}

function parseAst(rawExpr) {
  const tokens = tokenizeMath(rawExpr);
  if (!tokens || tokens.length === 0) return null;
  let pos = 0;

  const peek = () => tokens[pos];
  const eat = () => tokens[pos++];

  function parseExpr() {
    let node = parseTerm();
    if (!node) return null;
    while (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = eat().value;
      const right = parseTerm();
      if (!right) return null;
      node = { type: 'bin', op, left: node, right };
    }
    return node;
  }

  function parseTerm() {
    let node = parseUnary();
    if (!node) return null;
    while (
      peek()?.type === 'op' &&
      ((peek().value === '*' && !peek().implicit) || peek().value === '/')
    ) {
      const op = eat().value;
      const right = parseUnary();
      if (!right) return null;
      node = { type: 'bin', op, left: node, right };
    }
    return node;
  }

  function parseUnary() {
    if (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = eat().value;
      const arg = parseUnary();
      if (!arg) return null;
      if (op === '+') return arg;
      if (arg.type === 'num') return { type: 'num', value: -arg.value };
      return { type: 'unary', op: '-', arg };
    }
    return parseImplicitMul();
  }

  function parseImplicitMul() {
    let node = parsePower();
    if (!node) return null;
    while (peek()?.type === 'op' && peek().value === '*' && peek().implicit) {
      eat();
      const right = parsePower();
      if (!right) return null;
      node = { type: 'bin', op: '*', left: node, right };
    }
    return node;
  }

  function parseUnaryPower() {
    if (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = eat().value;
      const arg = parseUnaryPower();
      if (!arg) return null;
      if (op === '+') return arg;
      if (arg.type === 'num') return { type: 'num', value: -arg.value };
      return { type: 'unary', op: '-', arg };
    }
    return parsePower();
  }

  function parsePower() {
    const base = parsePostfix();
    if (!base) return null;
    if (peek()?.type === 'op' && peek().value === '^') {
      eat();
      const exp = parseUnaryPower();
      if (!exp) return null;
      return { type: 'bin', op: '^', left: base, right: exp };
    }
    return base;
  }

  function parsePostfix() {
    let node = parseAtom();
    if (!node) return null;
    while (peek()?.type === 'op' && peek().value === '!') {
      eat();
      node = { type: 'postfix', op: '!', arg: node };
    }
    return node;
  }

  function parseAtom() {
    const tok = peek();
    if (!tok) return null;

    if (tok.type === 'num') { eat(); return { type: 'num', value: tok.value }; }
    if (tok.type === 'var') { eat(); return { type: 'var', value: 'x' }; }

    if (tok.type === 'func') {
      eat();
      let arg;
      if (peek()?.type === 'op' && peek().value === '(') {
        eat();
        arg = parseExpr();
        if (!arg || peek()?.value !== ')') return null;
        eat();
      } else {
        arg = parseAtom();
        if (!arg) return null;
      }
      return { type: 'func', name: tok.value, arg };
    }

    if (tok.type === 'op' && tok.value === '(') {
      eat();
      const inner = parseExpr();
      if (!inner || peek()?.value !== ')') return null;
      eat();
      return inner;
    }

    return null;
  }

  const ast = parseExpr();
  return ast && pos === tokens.length ? ast : null;
}

function evalRealPower(base, exp) {
  if (!Number.isFinite(base) || !Number.isFinite(exp)) return NaN;
  if (Math.abs(base) < 1e-12 && Math.abs(exp) < 1e-12) return NaN;
  if (base >= 0 || Number.isInteger(exp)) {
    return Math.pow(base, exp);
  }
  // Support real odd-denominator rational powers of negative numbers (e.g. (-8)^(1/3), (-8)^(2/3))
  for (let q = 3; q <= 99; q += 2) {
    const p = Math.round(exp * q);
    if (Math.abs(exp - p / q) < 1e-9) {
      let a = Math.abs(p);
      let b = q;
      while (b !== 0) {
        const t = a % b;
        a = b;
        b = t;
      }
      const redP = Math.abs(p) / a;
      const mag = Math.pow(Math.abs(base), exp);
      return redP % 2 === 0 ? mag : -mag;
    }
  }
  return NaN;
}

function evalAst(node, xVal) {
  if (!node) return NaN;
  switch (node.type) {
    case 'num':
      return node.value;
    case 'var':
      return xVal;
    case 'unary':
      return node.op === '-' ? -evalAst(node.arg, xVal) : evalAst(node.arg, xVal);
    case 'postfix':
      return factorial(evalAst(node.arg, xVal));
    case 'bin': {
      const l = evalAst(node.left, xVal);
      const r = evalAst(node.right, xVal);
      if (node.op === '+') return l + r;
      if (node.op === '-') return l - r;
      if (node.op === '*') return l * r;
      if (node.op === '/') return l / r;
      if (node.op === '^') return evalRealPower(l, r);
      return NaN;
    }
    case 'func': {
      const arg = evalAst(node.arg, xVal);
      if (node.name === 'sqrt') return arg < 0 ? NaN : Math.sqrt(arg);
      if (node.name === 'cbrt') return Math.cbrt(arg);
      if (node.name === 'log') return arg <= 0 ? NaN : Math.log10(arg);
      if (node.name === 'ln') return arg <= 0 ? NaN : Math.log(arg);
      if (node.name === 'abs') return Math.abs(arg);

      const rad = (arg * Math.PI) / 180;
      if (node.name === 'sin') return Math.sin(rad);
      if (node.name === 'cos') return Math.cos(rad);
      if (node.name === 'tan') {
        if (Math.abs(Math.cos(rad)) < 1e-12) return NaN;
        return Math.tan(rad);
      }
      return NaN;
    }
    default:
      return NaN;
  }
}

function nodeHasVar(node) {
  if (!node) return false;
  if (node.type === 'var') return true;
  if (node.type === 'bin') return nodeHasVar(node.left) || nodeHasVar(node.right);
  if (node.arg) return nodeHasVar(node.arg);
  return false;
}

function astMatches(node, predicate) {
  if (!node) return false;
  if (predicate(node)) return true;
  if (node.type === 'bin') return astMatches(node.left, predicate) || astMatches(node.right, predicate);
  if (node.arg) return astMatches(node.arg, predicate);
  return false;
}

function countAstOps(node) {
  if (!node) return 0;
  if (node.type === 'bin') return 1 + countAstOps(node.left) + countAstOps(node.right);
  if (node.type === 'func' || node.type === 'postfix') return 1 + countAstOps(node.arg);
  if (node.type === 'unary') return countAstOps(node.arg);
  return 0;
}

function isConstValue(node, expected, tol = 1e-12) {
  if (nodeHasVar(node)) return false;
  const v = evalAst(node, 0);
  return Number.isFinite(v) && Math.abs(v - expected) < tol;
}

function flattenAdditive(node, sign = 1, out = []) {
  if (node.type === 'bin' && node.op === '+') {
    flattenAdditive(node.left, sign, out);
    flattenAdditive(node.right, sign, out);
  } else if (node.type === 'bin' && node.op === '-') {
    flattenAdditive(node.left, sign, out);
    flattenAdditive(node.right, -sign, out);
  } else if (node.type === 'unary' && node.op === '-') {
    flattenAdditive(node.arg, -sign, out);
  } else if (node.type === 'num' && node.value < 0) {
    out.push({ sign: -sign, node: { type: 'num', value: -node.value } });
  } else {
    out.push({ sign, node });
  }
  return out;
}

function buildAdditiveAst(terms) {
  if (!terms.length) return { type: 'num', value: 0 };
  const first = terms[0];
  let acc = first.sign === 1
    ? first.node
    : first.node.type === 'num'
      ? { type: 'num', value: -first.node.value }
      : { type: 'unary', op: '-', arg: first.node };

  for (let i = 1; i < terms.length; i++) {
    acc = {
      type: 'bin',
      op: terms[i].sign === 1 ? '+' : '-',
      left: acc,
      right: terms[i].node
    };
  }
  return acc;
}

function flattenMulOnly(node, out = []) {
  if (node.type === 'bin' && node.op === '*') {
    flattenMulOnly(node.left, out);
    flattenMulOnly(node.right, out);
  } else {
    out.push(node);
  }
  return out;
}

function flattenMultiplicative(node, inDen = false, out = { num: [], den: [] }) {
  if (node.type === 'bin' && node.op === '*') {
    flattenMultiplicative(node.left, inDen, out);
    flattenMultiplicative(node.right, inDen, out);
  } else if (node.type === 'bin' && node.op === '/') {
    flattenMultiplicative(node.left, inDen, out);
    flattenMultiplicative(node.right, !inDen, out);
  } else {
    (inDen ? out.den : out.num).push(node);
  }
  return out;
}

function buildMultiplicativeAst({ num, den }) {
  const numNode = num.length
    ? num.reduce((acc, item) => ({ type: 'bin', op: '*', left: acc, right: item }))
    : { type: 'num', value: 1 };
  if (!den.length) return numNode;
  const denNode = den.reduce((acc, item) => ({ type: 'bin', op: '*', left: acc, right: item }));
  return { type: 'bin', op: '/', left: numNode, right: denNode };
}

function astEqual(a, b) {
  if (!a || !b) return false;
  if (a.type === 'num' && b.type === 'num') {
    return Math.abs(a.value - b.value) < 1e-9;
  }
  if (a.type === 'var' && b.type === 'var') return true;
  if (a.type === 'unary' && b.type === 'unary') {
    return a.op === b.op && astEqual(a.arg, b.arg);
  }
  if (a.type === 'postfix' && b.type === 'postfix') {
    return a.op === b.op && astEqual(a.arg, b.arg);
  }
  if (a.type === 'func' && b.type === 'func') {
    return a.name === b.name && astEqual(a.arg, b.arg);
  }
  if (
    (a.type === 'bin' && (a.op === '+' || a.op === '-')) ||
    (b.type === 'bin' && (b.op === '+' || b.op === '-'))
  ) {
    const termsA = flattenAdditive(a);
    const termsB = flattenAdditive(b);
    if (termsA.length !== termsB.length) return false;
    const used = new Array(termsB.length).fill(false);
    for (const tA of termsA) {
      const idx = termsB.findIndex(
        (tB, j) => !used[j] && tA.sign === tB.sign && astEqual(tA.node, tB.node)
      );
      if (idx === -1) return false;
      used[idx] = true;
    }
    return true;
  }
  if (a.type === 'bin' && b.type === 'bin' && a.op === '*' && b.op === '*') {
    const facA = flattenMulOnly(a);
    const facB = flattenMulOnly(b);
    if (facA.length !== facB.length) return false;
    const used = new Array(facB.length).fill(false);
    for (const fA of facA) {
      const idx = facB.findIndex((fB, j) => !used[j] && astEqual(fA, fB));
      if (idx === -1) return false;
      used[idx] = true;
    }
    return true;
  }
  if (a.type === 'bin' && b.type === 'bin' && a.op === b.op) {
    return astEqual(a.left, b.left) && astEqual(a.right, b.right);
  }
  return false;
}

function sameNodeOrConstVal(a, b) {
  if (astEqual(a, b)) return true;
  if (!nodeHasVar(a) && !nodeHasVar(b)) {
    const va = evalAst(a, 0);
    const vb = evalAst(b, 0);
    return Number.isFinite(va) && Number.isFinite(vb) && Math.abs(va - vb) < 1e-9;
  }
  return false;
}

function isPositiveOnNonZeroProbes(node) {
  if (!nodeHasVar(node)) {
    const v = evalAst(node, 0);
    return Number.isFinite(v) && v > 1e-9;
  }
  const probes = [-4.3, -1.7, 0.7, 2.3, 4.1, 8.9];
  return probes.every((pt) => {
    const v = evalAst(node, pt);
    return Number.isFinite(v) && v > 1e-9;
  });
}

function isSimpleZeroPowerBase(node) {
  return !astMatches(
    node,
    (n) =>
      n.type === 'func' ||
      (n.type === 'postfix' && n.op === '!') ||
      (n.type === 'bin' && n.op === '^' && nodeHasVar(n.right)) ||
      (n.type === 'bin' && n.op === '/' && nodeHasVar(n.right)) ||
      isFractionalOrNegativeExponentNode(n)
  );
}

function stripNoOpPadding(node, opts = {}) {
  if (!node) return node;

  if (node.type === 'unary') {
    const arg = stripNoOpPadding(node.arg, opts);
    if (node.op === '-') {
      if (arg.type === 'num') return { type: 'num', value: -arg.value };
      if (arg.type === 'unary' && arg.op === '-') return arg.arg;
    }
    return { type: 'unary', op: node.op, arg };
  }

  if (node.type === 'postfix') {
    return { type: 'postfix', op: node.op, arg: stripNoOpPadding(node.arg, opts) };
  }

  if (node.type === 'func') {
    const arg = stripNoOpPadding(node.arg, opts);

    // Collapse inverse root/power stacking: √(a^2) -> |a| (or -a / a for constants) and ∛(a^3) -> a
    if (node.name === 'sqrt' && arg.type === 'bin' && arg.op === '^' && isConstValue(arg.right, 2)) {
      if (!nodeHasVar(arg.left)) {
        const baseVal = evalAst(arg.left, 0);
        if (Number.isFinite(baseVal) && baseVal < 0) {
          return stripNoOpPadding({ type: 'unary', op: '-', arg: arg.left }, opts);
        }
        return arg.left;
      }
      return { type: 'func', name: 'abs', arg: arg.left };
    }
    if (node.name === 'cbrt' && arg.type === 'bin' && arg.op === '^' && isConstValue(arg.right, 3)) {
      return arg.left;
    }

    return { type: 'func', name: node.name, arg };
  }

  if (node.type !== 'bin') return node;

  if (node.op === '+' || node.op === '-') {
    const terms = flattenAdditive(node).map((t) => ({
      sign: t.sign,
      node: stripNoOpPadding(t.node, opts)
    }));

    // Drop constant zero terms (e.g. + 0, + sin(0), + log(1), + 0*sin(x))
    const filtered = terms.filter((t) => !isConstValue(t.node, 0));

    // Cancel opposite pairs (e.g. + sin(9) - sin(9), + sin(x) - sin(x))
    const kept = [];
    for (const t of filtered) {
      const oppIdx = kept.findIndex(
        (k) => k.sign === -t.sign && sameNodeOrConstVal(k.node, t.node)
      );
      if (oppIdx !== -1) {
        kept.splice(oppIdx, 1);
      } else {
        kept.push(t);
      }
    }

    // Cancel proper zero-sum subsets of 3..10 constant terms (e.g. +1 + 2 - 3)
    while (kept.length >= 3) {
      const constIndices = [];
      for (let i = 0; i < kept.length; i++) {
        if (!nodeHasVar(kept[i].node)) {
          const v = evalAst(kept[i].node, 0);
          if (Number.isFinite(v)) {
            constIndices.push({ idx: i, val: kept[i].sign * v });
          }
        }
      }
      if (constIndices.length < 3 || constIndices.length > 10) break;

      const m = constIndices.length;
      const totalMasks = 1 << m;
      let removeMask = 0;
      for (let mask = 1; mask < totalMasks; mask++) {
        let count = 0;
        let sum = 0;
        for (let b = 0; b < m; b++) {
          if (mask & (1 << b)) {
            count++;
            sum += constIndices[b].val;
          }
        }
        if (count >= 3 && count < kept.length && Math.abs(sum) < 1e-9) {
          removeMask = mask;
          break;
        }
      }
      if (!removeMask) break;

      const dropSet = new Set();
      for (let b = 0; b < m; b++) {
        if (removeMask & (1 << b)) dropSet.add(constIndices[b].idx);
      }
      const nextKept = kept.filter((_, idx) => !dropSet.has(idx));
      kept.length = 0;
      kept.push(...nextKept);
    }

    return buildAdditiveAst(kept);
  }

  if (node.op === '*' || node.op === '/') {
    const { num, den } = flattenMultiplicative(node);
    const cleanNum = num.map((f) => stripNoOpPadding(f, opts));
    const cleanDen = den.map((f) => stripNoOpPadding(f, opts));

    // Anything multiplied by constant 0 becomes 0
    if (cleanNum.some((f) => isConstValue(f, 0))) {
      return { type: 'num', value: 0 };
    }

    // Cancel pairs of unary minus / constant -1 factors (e.g. (-1) * (-x) -> x)
    const negSlots = [];
    cleanNum.forEach((f, idx) => {
      if ((f.type === 'unary' && f.op === '-') || isConstValue(f, -1)) {
        negSlots.push({ arr: cleanNum, idx });
      }
    });
    cleanDen.forEach((f, idx) => {
      if ((f.type === 'unary' && f.op === '-') || isConstValue(f, -1)) {
        negSlots.push({ arr: cleanDen, idx });
      }
    });
    while (negSlots.length >= 2) {
      const a = negSlots.pop();
      const b = negSlots.pop();
      for (const slot of [a, b]) {
        const cur = slot.arr[slot.idx];
        slot.arr[slot.idx] =
          cur.type === 'unary' && cur.op === '-' ? cur.arg : { type: 'num', value: 1 };
      }
    }

    // Drop unit factors (* 1, * cos(0), * 1!, / 1)
    const keptNum = cleanNum.filter((f) => !isConstValue(f, 1));
    const keptDen = cleanDen.filter((f) => !isConstValue(f, 1));

    // Cancel matching numerator and denominator factors (e.g. x * sin(x) / sin(x))
    for (let i = keptNum.length - 1; i >= 0; i--) {
      const dIdx = keptDen.findIndex(
        (d) => !isConstValue(d, 0) && sameNodeOrConstVal(keptNum[i], d)
      );
      if (dIdx !== -1) {
        keptNum.splice(i, 1);
        keptDen.splice(dIdx, 1);
      }
    }

    // Cancel proper constant unit-product / unit-ratio subsets
    // (e.g. x * 2 * sin(30), x * 3! / 6, x * cos(180) * cos(180))
    while (keptNum.length + keptDen.length >= 2) {
      const constFactors = [];
      for (let i = 0; i < keptNum.length; i++) {
        if (!nodeHasVar(keptNum[i])) {
          const val = evalAst(keptNum[i], 0);
          if (Number.isFinite(val) && Math.abs(val) > 1e-12) {
            constFactors.push({ side: 'num', idx: i, val });
          }
        }
      }
      for (let i = 0; i < keptDen.length; i++) {
        if (!nodeHasVar(keptDen[i])) {
          const val = evalAst(keptDen[i], 0);
          if (Number.isFinite(val) && Math.abs(val) > 1e-12) {
            constFactors.push({ side: 'den', idx: i, val });
          }
        }
      }

      if (constFactors.length < 2 || constFactors.length > 10) break;

      const totalFactors = keptNum.length + keptDen.length;
      const m = constFactors.length;
      const totalMasks = 1 << m;
      let removeMask = 0;

      for (let mask = 1; mask < totalMasks; mask++) {
        let count = 0;
        let prod = 1;
        for (let b = 0; b < m; b++) {
          if (mask & (1 << b)) {
            count++;
            prod =
              constFactors[b].side === 'num'
                ? prod * constFactors[b].val
                : prod / constFactors[b].val;
          }
        }
        if (count >= 2 && count < totalFactors && Math.abs(prod - 1) < 1e-9) {
          removeMask = mask;
          break;
        }
      }

      if (!removeMask) break;

      const dropNum = new Set();
      const dropDen = new Set();
      for (let b = 0; b < m; b++) {
        if (removeMask & (1 << b)) {
          if (constFactors[b].side === 'num') dropNum.add(constFactors[b].idx);
          else dropDen.add(constFactors[b].idx);
        }
      }
      const nextNum = keptNum.filter((_, idx) => !dropNum.has(idx));
      const nextDen = keptDen.filter((_, idx) => !dropDen.has(idx));
      keptNum.length = 0;
      keptNum.push(...nextNum);
      keptDen.length = 0;
      keptDen.push(...nextDen);
    }

    return buildMultiplicativeAst({ num: keptNum, den: keptDen });
  }

  if (node.op === '^') {
    const left = stripNoOpPadding(node.left, opts);
    const right = stripNoOpPadding(node.right, opts);

    if (isConstValue(left, 1)) {
      return { type: 'num', value: 1 };
    }
    if (isConstValue(left, 0) && isPositiveOnNonZeroProbes(right)) {
      return { type: 'num', value: 0 };
    }
    if (isConstValue(right, 0)) {
      if (!nodeHasVar(left)) {
        if (!isConstValue(left, 0)) return { type: 'num', value: 1 };
      } else if (opts.preserveZeroPower && isSimpleZeroPowerBase(left)) {
        return { type: 'bin', op: '^', left, right: { type: 'num', value: 0 } };
      } else {
        return { type: 'num', value: 1 };
      }
    }
    if (isConstValue(right, 1)) return left;

    // Collapse inverse root/power stacking: (√a)^2 -> a and (∛a)^3 -> a
    if (left.type === 'func' && left.name === 'sqrt' && isConstValue(right, 2)) {
      return left.arg;
    }
    if (left.type === 'func' && left.name === 'cbrt' && isConstValue(right, 3)) {
      return left.arg;
    }

    // Collapse stacked reciprocal exponents: (a^k)^(1/k) -> |a| (even k) or a (odd/other k)
    if (left.type === 'bin' && left.op === '^' && !nodeHasVar(left.right) && !nodeHasVar(right)) {
      const p1 = evalAst(left.right, 0);
      const p2 = evalAst(right, 0);
      if (Number.isFinite(p1) && Number.isFinite(p2) && Math.abs(p1 * p2 - 1) < 1e-9) {
        if (Math.abs(p1 % 2) < 1e-9) {
          if (!nodeHasVar(left.left)) {
            const baseVal = evalAst(left.left, 0);
            if (Number.isFinite(baseVal) && baseVal < 0) {
              return stripNoOpPadding({ type: 'unary', op: '-', arg: left.left }, opts);
            }
            return left.left;
          }
          return { type: 'func', name: 'abs', arg: left.left };
        }
        return left.left;
      }
    }

    return { type: 'bin', op: '^', left, right };
  }

  return node;
}

function cancelSharedSideTerms(lhs, rhs) {
  let a = lhs;
  let b = rhs;

  const termsA = flattenAdditive(a);
  const termsB = flattenAdditive(b);
  let changedAdd = false;
  for (let i = termsA.length - 1; i >= 0; i--) {
    const j = termsB.findIndex(
      (tB) => tB.sign === termsA[i].sign && sameNodeOrConstVal(termsA[i].node, tB.node)
    );
    if (j !== -1) {
      termsA.splice(i, 1);
      termsB.splice(j, 1);
      changedAdd = true;
    }
  }
  if (changedAdd) {
    a = buildAdditiveAst(termsA);
    b = buildAdditiveAst(termsB);
  }

  if (a.type === 'unary' && a.op === '-' && b.type === 'unary' && b.op === '-') {
    a = a.arg;
    b = b.arg;
  }

  if (
    (a.type === 'bin' && (a.op === '*' || a.op === '/')) ||
    (b.type === 'bin' && (b.op === '*' || b.op === '/'))
  ) {
    const facA = flattenMultiplicative(a);
    const facB = flattenMultiplicative(b);
    let changedMul = false;

    for (let i = facA.num.length - 1; i >= 0; i--) {
      if (isConstValue(facA.num[i], 0) || isConstValue(facA.num[i], 1)) continue;
      const j = facB.num.findIndex((f) => sameNodeOrConstVal(facA.num[i], f));
      if (j !== -1) {
        facA.num.splice(i, 1);
        facB.num.splice(j, 1);
        changedMul = true;
      }
    }

    for (let i = facA.den.length - 1; i >= 0; i--) {
      if (isConstValue(facA.den[i], 0) || isConstValue(facA.den[i], 1)) continue;
      const j = facB.den.findIndex((f) => sameNodeOrConstVal(facA.den[i], f));
      if (j !== -1) {
        facA.den.splice(i, 1);
        facB.den.splice(j, 1);
        changedMul = true;
      }
    }

    if (changedMul) {
      a = buildMultiplicativeAst(facA);
      b = buildMultiplicativeAst(facB);
    }
  }

  return [a, b];
}

function substituteAst(node, target) {
  if (!node) return node;
  if (node.type === 'var') return { type: 'num', value: target };
  if (node.type === 'unary') {
    const arg = substituteAst(node.arg, target);
    if (node.op === '-' && arg.type === 'num') return { type: 'num', value: -arg.value };
    return { type: 'unary', op: node.op, arg };
  }
  if (node.type === 'postfix') {
    return { type: 'postfix', op: node.op, arg: substituteAst(node.arg, target) };
  }
  if (node.type === 'func') {
    return { type: 'func', name: node.name, arg: substituteAst(node.arg, target) };
  }
  if (node.type === 'bin') {
    return {
      type: 'bin',
      op: node.op,
      left: substituteAst(node.left, target),
      right: substituteAst(node.right, target)
    };
  }
  return node;
}

function subOrMirror(u, v, target) {
  const uHasX = nodeHasVar(u);
  const vHasX = nodeHasVar(v);
  if (!uHasX && !vHasX) {
    const vu = evalAst(u, target);
    const vv = evalAst(v, target);
    return Number.isFinite(vu) && Number.isFinite(vv) && Math.abs(vu - vv) < 1e-6;
  }
  if (uHasX && !vHasX) {
    return isTrivialMirrorPair(u, v, target);
  }
  return false;
}

function isTrivialMirrorPair(withX, withoutX, target) {
  if (!nodeHasVar(withX) || nodeHasVar(withoutX)) return false;

  if (astEqual(substituteAst(withX, target), withoutX)) {
    return true;
  }

  if (withX.type === 'func' && withoutX.type === 'func' && withX.name === withoutX.name) {
    const a = evalAst(withX.arg, target);
    const b = evalAst(withoutX.arg, target);
    if (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 1e-6) {
      return true;
    }
  }

  if (withX.type === 'postfix' && withoutX.type === 'postfix' && withX.op === withoutX.op) {
    const a = evalAst(withX.arg, target);
    const b = evalAst(withoutX.arg, target);
    if (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 1e-6) {
      return true;
    }
  }

  if (withX.type === 'bin' && withoutX.type === 'bin' && withX.op === '^' && withoutX.op === '^') {
    const baseA = evalAst(withX.left, target);
    const baseB = evalAst(withoutX.left, target);
    const expA = evalAst(withX.right, target);
    const expB = evalAst(withoutX.right, target);
    if (
      Number.isFinite(baseA) && Number.isFinite(baseB) && Math.abs(baseA - baseB) < 1e-6 &&
      Number.isFinite(expA) && Number.isFinite(expB) && Math.abs(expA - expB) < 1e-6
    ) {
      return true;
    }
  }

  if (withX.type === 'bin' && withoutX.type === 'bin' && withX.op === withoutX.op) {
    if (withX.op === '-' || withX.op === '/') {
      return (
        subOrMirror(withX.left, withoutX.left, target) &&
        subOrMirror(withX.right, withoutX.right, target)
      );
    }
    if (withX.op === '+' || withX.op === '*') {
      return (
        (subOrMirror(withX.left, withoutX.left, target) && subOrMirror(withX.right, withoutX.right, target)) ||
        (subOrMirror(withX.left, withoutX.right, target) && subOrMirror(withX.right, withoutX.left, target))
      );
    }
  }

  return false;
}

function isTrivialMirrorEquation(lhs, rhs, target) {
  const lhsHasX = nodeHasVar(lhs);
  const rhsHasX = nodeHasVar(rhs);

  if (lhsHasX && !rhsHasX && isTrivialMirrorPair(lhs, rhs, target)) return true;
  if (rhsHasX && !lhsHasX && isTrivialMirrorPair(rhs, lhs, target)) return true;

  const checkZeroDiff = (nonZero) => {
    const terms = flattenAdditive(nonZero);
    if (terms.length !== 2 || terms[0].sign === terms[1].sign) return false;
    const [t0, t1] = terms;
    return (
      isTrivialMirrorPair(t0.node, t1.node, target) ||
      isTrivialMirrorPair(t1.node, t0.node, target)
    );
  };
  if (isConstValue(rhs, 0) && checkZeroDiff(lhs)) return true;
  if (isConstValue(lhs, 0) && checkZeroDiff(rhs)) return true;

  const checkUnitRatio = (nonOne) => {
    if (nonOne.type !== 'bin' || nonOne.op !== '/') return false;
    return (
      isTrivialMirrorPair(nonOne.left, nonOne.right, target) ||
      isTrivialMirrorPair(nonOne.right, nonOne.left, target)
    );
  };
  if (isConstValue(rhs, 1) && checkUnitRatio(lhs)) return true;
  if (isConstValue(lhs, 1) && checkUnitRatio(rhs)) return true;

  return false;
}

function unwrapOnce(a, b, target) {
  if (!nodeHasVar(a) && !nodeHasVar(b)) return null;

  if (a.type === 'func' && b.type === 'func' && a.name === b.name) {
    const va = evalAst(a.arg, target);
    const vb = evalAst(b.arg, target);
    if (Number.isFinite(va) && Number.isFinite(vb) && Math.abs(va - vb) < 1e-6) {
      return [a.arg, b.arg];
    }
  }

  if (a.type === 'postfix' && b.type === 'postfix' && a.op === b.op) {
    const va = evalAst(a.arg, target);
    const vb = evalAst(b.arg, target);
    if (Number.isFinite(va) && Number.isFinite(vb) && Math.abs(va - vb) < 1e-6) {
      return [a.arg, b.arg];
    }
  }

  if (a.type === 'bin' && b.type === 'bin' && a.op === '^' && b.op === '^') {
    const baseA = evalAst(a.left, target);
    const baseB = evalAst(b.left, target);
    const expA = evalAst(a.right, target);
    const expB = evalAst(b.right, target);
    const basesEqual = Number.isFinite(baseA) && Number.isFinite(baseB) && Math.abs(baseA - baseB) < 1e-6;
    const expsEqual = Number.isFinite(expA) && Number.isFinite(expB) && Math.abs(expA - expB) < 1e-6;

    if (basesEqual && expsEqual) {
      if (!nodeHasVar(a.right) && !nodeHasVar(b.right)) {
        return [a.left, b.left];
      }
      if (!nodeHasVar(a.left) && !nodeHasVar(b.left)) {
        return [a.right, b.right];
      }
    }
  }

  return null;
}

function normalizeEquationSides(lhs, rhs, target) {
  let a = lhs;
  let b = rhs;

  for (let pass = 0; pass < 8; pass++) {
    a = stripNoOpPadding(a);
    b = stripNoOpPadding(b);
    [a, b] = cancelSharedSideTerms(a, b);

    const unwrapZeroDiff = (nonZero) => {
      const terms = flattenAdditive(nonZero);
      if (terms.length !== 2 || terms[0].sign === terms[1].sign) return null;
      const [t0, t1] = cancelSharedSideTerms(terms[0].node, terms[1].node);
      return unwrapOnce(t0, t1, target);
    };
    if (isConstValue(b, 0)) {
      const next = unwrapZeroDiff(a);
      if (next) { [a, b] = next; continue; }
    }
    if (isConstValue(a, 0)) {
      const next = unwrapZeroDiff(b);
      if (next) { [a, b] = next; continue; }
    }

    const unwrapUnitRatio = (nonOne) => {
      if (nonOne.type !== 'bin' || nonOne.op !== '/') return null;
      const [num, den] = cancelSharedSideTerms(nonOne.left, nonOne.right);
      return unwrapOnce(num, den, target);
    };
    if (isConstValue(b, 1)) {
      const next = unwrapUnitRatio(a);
      if (next) { [a, b] = next; continue; }
    }
    if (isConstValue(a, 1)) {
      const next = unwrapUnitRatio(b);
      if (next) { [a, b] = next; continue; }
    }

    const unwrapped = unwrapOnce(a, b, target);
    if (unwrapped) {
      [a, b] = unwrapped;
      continue;
    }

    break;
  }

  return [a, b];
}

function getAstPrec(node) {
  if (!node) return 6;
  if (node.type === 'bin') {
    if (node.op === '+' || node.op === '-') return 1;
    if (node.op === '*' || node.op === '/') return 2;
    if (node.op === '^') return 4;
  }
  if (node.type === 'unary') return 3;
  if (node.type === 'postfix') return 5;
  return 6;
}

function astToString(node) {
  if (!node) return '';
  switch (node.type) {
    case 'num':
      return String(node.value);
    case 'var':
      return 'x';
    case 'unary': {
      const inner = astToString(node.arg);
      return getAstPrec(node.arg) < 3 ? `-(${inner})` : `-${inner}`;
    }
    case 'postfix': {
      const inner = astToString(node.arg);
      return getAstPrec(node.arg) < 5 ? `(${inner})!` : `${inner}!`;
    }
    case 'func':
      return `${node.name}(${astToString(node.arg)})`;
    case 'bin': {
      const p = getAstPrec(node);
      const lp = getAstPrec(node.left);
      const rp = getAstPrec(node.right);
      const needLeftParens =
        node.op === '^'
          ? lp <= p || (node.left.type === 'num' && node.left.value < 0)
          : lp < p;
      const needRightParens =
        node.op === '-' || node.op === '/'
          ? rp <= p
          : node.op === '^'
            ? rp < p || (node.right.type === 'num' && node.right.value < 0)
            : rp < p;
      const lStr = needLeftParens ? `(${astToString(node.left)})` : astToString(node.left);
      const rStr = needRightParens ? `(${astToString(node.right)})` : astToString(node.right);
      return `${lStr}${node.op}${rStr}`;
    }
    default:
      return '';
  }
}

function normalizeEquationString(raw, { keepSpaces = false } = {}) {
  const out = replaceSuperscripts(String(raw ?? '').toLowerCase())
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/°/g, '');
  return keepSpaces ? out.replace(/\s+/g, ' ').trim() : out.replace(/\s+/g, '');
}

function buildDomainProbes(baseProbes, anchor = null) {
  const probes = [...baseProbes];
  if (Number.isFinite(anchor)) {
    const offsets = [-3.4, -1.7, -0.6, 0, 0.6, 1.7, 3.4, 6.1];
    for (const d of offsets) {
      probes.push(anchor + d);
    }
    if (Number.isInteger(anchor)) {
      probes.push(anchor - 1, anchor + 1, anchor + 2);
    }
  }
  const unique = [];
  for (const pt of probes) {
    if (!Number.isFinite(pt)) continue;
    if (!unique.some((u) => Math.abs(u - pt) < 1e-6)) {
      unique.push(pt);
    }
  }
  return unique;
}

function sideDependsOnX(sideAst, anchor = null) {
  const probes = buildDomainProbes([-2.5, 1, 1.2, 2, 3, 3.7, 4, 5, 8.4], anchor);
  const vals = probes
    .map((v) => evalAst(sideAst, v))
    .filter(Number.isFinite);
  if (vals.length < 2) return false;
  return Math.max(...vals) - Math.min(...vals) > 1e-6;
}

function isLinearFunction(fn, anchor = null) {
  const probes = buildDomainProbes([-2.3, 0.7, 3.1, 7.9], anchor);
  const pts = probes
    .map((x) => ({ x, y: fn(x) }))
    .filter((p) => Number.isFinite(p.y));
  if (pts.length < 3) return false;
  const slope0 = (pts[1].y - pts[0].y) / (pts[1].x - pts[0].x);
  for (let i = 2; i < pts.length; i++) {
    const slope = (pts[i].y - pts[0].y) / (pts[i].x - pts[0].x);
    if (Math.abs(slope - slope0) > 1e-5) return false;
  }
  return true;
}

function getLinearSlopeAndOffset(fn, anchor = null) {
  const probes = buildDomainProbes([0, 1, 2, 3.1, 7.9], anchor);
  const pts = [];
  for (const x of probes) {
    const y = fn(x);
    if (Number.isFinite(y)) {
      pts.push({ x, y });
      if (pts.length === 2) break;
    }
  }
  if (pts.length < 2) return null;
  const slope = (pts[1].y - pts[0].y) / (pts[1].x - pts[0].x);
  const offset = pts[0].y - slope * pts[0].x;
  return { slope, offset };
}

function matchesMathillionPattern(question, normStr, cleanStr = '') {
  const patterns = (question.mathillionPatterns || []).map(normalizeEquationString);
  if (!patterns.length) return false;

  const candidates = new Set([
    normStr,
    normStr.replace(/\(([^()]+)\)/g, '$1'),
    cleanStr,
    cleanStr.replace(/\(([^()]+)\)/g, '$1')
  ]);

  for (const cand of candidates) {
    if (cand && patterns.includes(cand)) return true;
  }
  return false;
}

/* =========================================
   3b. Concept-Combo, Fractional/Negative Index & Zero/Unit Trig/Log Helpers
   ========================================= */
function isFractionalOrNegativeExponentNode(node) {
  if (!node || node.type !== 'bin' || node.op !== '^') return false;
  if (nodeHasVar(node.right)) return false;
  const expVal = evalAst(node.right, 0);
  if (!Number.isFinite(expVal)) return false;
  const isNegative = expVal < -1e-9;
  const isFractional = Math.abs(expVal - Math.round(expVal)) > 1e-9;
  return isNegative || isFractional;
}

function isSimpleMonomial(node) {
  if (!node) return false;
  if (node.type === 'var') return true;
  if (node.type === 'unary' && node.op === '-') return isSimpleMonomial(node.arg);
  if (node.type === 'bin' && node.op === '^') {
    if (node.left.type !== 'var' || nodeHasVar(node.right)) return false;
    const exp = evalAst(node.right, 0);
    return Number.isInteger(exp) && exp >= 1;
  }
  if (node.type === 'bin' && node.op === '*') {
    const lOk = !nodeHasVar(node.left)
      ? Number.isFinite(evalAst(node.left, 0))
      : isSimpleMonomial(node.left);
    const rOk = !nodeHasVar(node.right)
      ? Number.isFinite(evalAst(node.right, 0))
      : isSimpleMonomial(node.right);
    return lOk && rOk && (nodeHasVar(node.left) || nodeHasVar(node.right));
  }
  return false;
}

function isMonomialDivisionCombo(nodes, activeConcepts) {
  if (
    activeConcepts.length !== 2 ||
    !activeConcepts.includes('Powers & Roots') ||
    !activeConcepts.includes('Algebraic Fractions')
  ) {
    return false;
  }
  const list = Array.isArray(nodes) ? nodes : [nodes];
  const isRoot = (n) => n.type === 'func' && (n.name === 'sqrt' || n.name === 'cbrt');
  if (list.some((node) => astMatches(node, isRoot))) {
    return false;
  }

  const xDivNodes = [];
  function collect(n) {
    if (!n) return;
    if (n.type === 'bin') {
      if (n.op === '/' && nodeHasVar(n.right)) xDivNodes.push(n);
      collect(n.left);
      collect(n.right);
    } else if (n.arg) {
      collect(n.arg);
    }
  }
  for (const node of list) collect(node);

  return xDivNodes.length > 0 && xDivNodes.every((n) => isSimpleMonomial(n.right));
}

function detectActiveConcepts(nodes) {
  const list = Array.isArray(nodes) ? nodes : [nodes];
  const found = new Set();

  function walk(n) {
    if (!n) return;
    if (n.type === 'bin' && n.op === '^') {
      if (
        isConstValue(n.right, 0) ||
        isConstValue(n.left, 1) ||
        isConstValue(n.left, 0)
      ) {
        return;
      }
      if (nodeHasVar(n.right)) {
        found.add('Exponentials'); // Change to 'Powers & Roots' if you also want 2^x grouped with powers & roots
      } else {
        found.add('Powers & Roots');
      }
      walk(n.left);
      walk(n.right);
      return;
    }
    if (n.type === 'func') {
      if (n.name === 'sqrt' || n.name === 'cbrt') found.add('Powers & Roots');
      else if (TRIG_FUNCS.has(n.name)) found.add('Trigonometry');
      else if (LOG_FUNCS.has(n.name)) found.add('Logarithms');
      walk(n.arg);
      return;
    }
    if (n.type === 'postfix' && n.op === '!') {
      found.add('Factorials');
      walk(n.arg);
      return;
    }
    if (n.type === 'bin') {
      if (n.op === '/' && nodeHasVar(n.right)) {
        found.add('Algebraic Fractions');
      }
      walk(n.left);
      walk(n.right);
      return;
    }
    if (n.arg) walk(n.arg);
  }

  for (const node of list) walk(node);

  const order = [
    'Powers & Roots',
    'Algebraic Fractions',
    'Trigonometry',
    'Logarithms',
    'Factorials',
    'Exponentials'
  ];
  return order.filter((c) => found.has(c));
}

function hasZeroOrUnitTrigOrLog(node) {
  return astMatches(node, (n) => {
    if (n.type !== 'func' || !TRIG_OR_LOG_FUNCS.has(n.name)) return false;
    if (nodeHasVar(n.arg)) return false;
    const v = evalAst(n, 0);
    return Number.isFinite(v) && (Math.abs(v) < 1e-9 || Math.abs(Math.abs(v) - 1) < 1e-9);
  });
}

function applyTrigLogIdentityFloor(result, hadZeroOrUnitTrigLog) {
  if (!hadZeroOrUnitTrigLog) return result;
  if (result.rarity === 'common' || result.rarity === 'uncommon') {
    return {
      rarity: 'rare',
      feedback: 'Valid zero/unit trig or log identity (upgraded to Rare).'
    };
  }
  return result;
}

function collectRootsWithX(node, out = []) {
  if (!node) return out;
  if (node.type === 'func' && (node.name === 'sqrt' || node.name === 'cbrt') && nodeHasVar(node.arg)) {
    out.push(node);
    return out;
  }
  if (node.type === 'bin') {
    collectRootsWithX(node.left, out);
    collectRootsWithX(node.right, out);
  } else if (node.arg) {
    collectRootsWithX(node.arg, out);
  }
  return out;
}

function scoreEquation(question, rawInput) {
  const norm = normalizeEquationString(rawInput);
  const parseNorm = normalizeEquationString(rawInput, { keepSpaces: true });
  if (!parseNorm.includes('=')) {
    return { rarity: 'miss', feedback: 'Include an = sign to form an equation.' };
  }

  const parts = parseNorm.split('=');
  if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) {
    return { rarity: 'miss', feedback: 'Write a valid equation with one = sign.' };
  }

  const [lhs, rhs] = parts;
  if (!norm.includes('x')) {
    return { rarity: 'miss', feedback: 'Your equation must contain the variable x.' };
  }

  const lhsAst = parseAst(lhs);
  const rhsAst = parseAst(rhs);
  if (!lhsAst || !rhsAst) {
    return { rarity: 'miss', feedback: 'Could not evaluate that equation — check brackets and operators.' };
  }

  const targets = Array.isArray(question.targetValues) && question.targetValues.length
    ? question.targetValues
    : [question.targetValue ?? 5];
  const primaryTarget = targets[0];

  for (const t of targets) {
    const lhsVal = evalAst(lhsAst, t);
    const rhsVal = evalAst(rhsAst, t);
    if (!Number.isFinite(lhsVal) || !Number.isFinite(rhsVal)) {
      return { rarity: 'miss', feedback: 'Could not evaluate that equation — check brackets and operators.' };
    }
    if (Math.abs(lhsVal - rhsVal) > 1e-6) {
      return { rarity: 'miss', feedback: `That equation is not true when x = ${t}.` };
    }
  }

  const baseTestPoints = [
    -3.7, -1.3, 0.5, 2.3, 7.1, 11.4,
    0, 1, 2, 3, 4, 6, 7, 8, 9,
    primaryTarget - 1.9,
    primaryTarget - 0.7,
    primaryTarget + 0.7,
    primaryTarget + 1.9,
    primaryTarget + 3.3,
    primaryTarget + 5.1,
    primaryTarget + 8.7
  ];
  if (Number.isInteger(primaryTarget)) {
    baseTestPoints.push(
      primaryTarget - 2,
      primaryTarget - 1,
      primaryTarget + 1,
      primaryTarget + 2,
      primaryTarget + 3
    );
  }
  const testPoints = [];
  for (const pt of baseTestPoints) {
    if (targets.some((t) => Math.abs(t - pt) < 1e-6)) continue;
    if (testPoints.some((existing) => Math.abs(existing - pt) < 1e-6)) continue;
    testPoints.push(pt);
  }
  let validPts = 0;
  let equalPts = 0;
  for (const pt of testPoints) {
    const lv = evalAst(lhsAst, pt);
    const rv = evalAst(rhsAst, pt);
    if (Number.isFinite(lv) && Number.isFinite(rv)) {
      validPts++;
      if (Math.abs(lv - rv) < 1e-6) equalPts++;
    }
  }
  if (validPts >= 2 && equalPts === validPts) {
    return { rarity: 'miss', feedback: 'Identities (true for every x) are not allowed.' };
  }

  const hadZeroOrUnitTrigLog = hasZeroOrUnitTrigOrLog(lhsAst) || hasZeroOrUnitTrigOrLog(rhsAst);
  const [cleanLhs, cleanRhs] = normalizeEquationSides(lhsAst, rhsAst, primaryTarget);
  // Reject identities like x! = x! or √(x² − 24) = √(x² − 24) that bypassed testPoints
  if (!nodeHasVar(cleanLhs) && !nodeHasVar(cleanRhs)) {
    return { rarity: 'miss', feedback: 'Identities (true for every x) are not allowed.' };
  }

  const cleanLhsStr = astToString(cleanLhs);
  const cleanRhsStr = astToString(cleanRhs);
  const cleanNorm = `${cleanLhsStr}=${cleanRhsStr}`;

  if (matchesMathillionPattern(question, norm, cleanNorm)) {
    return {
      rarity: 'mathillion',
      feedback: question.mathillionNote || 'Signature Math-illion equation!'
    };
  }

  if (targets.length === 1 && isTrivialMirrorEquation(cleanLhs, cleanRhs, primaryTarget)) {
    return applyTrigLogIdentityFloor(
      { rarity: 'common', feedback: 'Direct substitution or mirror equation.' },
      hadZeroOrUnitTrigLog
    );
  }

  // Concept-Combo rule: combining 2 or more active non-linear GCSE concepts earns Math-illion
  const activeConcepts = detectActiveConcepts([cleanLhs, cleanRhs]);
  if (activeConcepts.length >= 2 && !isMonomialDivisionCombo([cleanLhs, cleanRhs], activeConcepts)) {
    return {
      rarity: 'mathillion',
      feedback: `Concept Combo (${activeConcepts.join(' + ')}) — One in a Math-illion!`
    };
  }

  const isTrigOrLogNode = (n) => n.type === 'func' && TRIG_OR_LOG_FUNCS.has(n.name);
  const isFactorialNode = (n) => n.type === 'postfix' && n.op === '!';
  const isExpWithXNode = (n) => n.type === 'bin' && n.op === '^' && nodeHasVar(n.right);

  const hasTrigOrLog = astMatches(cleanLhs, isTrigOrLogNode) || astMatches(cleanRhs, isTrigOrLogNode);
  const hasFactorial = astMatches(cleanLhs, isFactorialNode) || astMatches(cleanRhs, isFactorialNode);
  const hasExpX = astMatches(cleanLhs, isExpWithXNode) || astMatches(cleanRhs, isExpWithXNode);

  if (hasTrigOrLog || hasFactorial || hasExpX) {
    return { rarity: 'epic', feedback: 'Advanced scientific, trig, log, or factorial equation.' };
  }

  const hasFracOrNegIndex =
    astMatches(cleanLhs, isFractionalOrNegativeExponentNode) ||
    astMatches(cleanRhs, isFractionalOrNegativeExponentNode);

  if (hasFracOrNegIndex) {
    return { rarity: 'epic', feedback: 'Fractional or negative index equation.' };
  }

  const lhsUsesX = sideDependsOnX(cleanLhs, primaryTarget);
  const rhsUsesX = sideDependsOnX(cleanRhs, primaryTarget);
  const hasBracketsWithX = /\([^()]*x[^()]*\)/.test(cleanNorm);
  const hasDiv = cleanNorm.includes('/');
  const diffFn = (x) => evalAst(cleanLhs, x) - evalAst(cleanRhs, x);

  if (isLinearFunction(diffFn, primaryTarget)) {
    if (lhsUsesX && rhsUsesX && hasBracketsWithX && hasDiv) {
      return { rarity: 'epic', feedback: 'Multi-feature linear equation.' };
    }
    if ((lhsUsesX && rhsUsesX) || hasBracketsWithX) {
      return { rarity: 'rare', feedback: 'Linear equation with brackets or unknowns on both sides.' };
    }
    const xSideAst = lhsUsesX ? cleanLhs : cleanRhs;
    const params = getLinearSlopeAndOffset((x) => evalAst(xSideAst, x), primaryTarget);
    const slope = params ? params.slope : evalAst(xSideAst, 2) - evalAst(xSideAst, 1);
    const offset = params ? params.offset : evalAst(xSideAst, 0);
    if (Math.abs(Math.abs(slope) - 1) < 1e-6 || Math.abs(offset) < 1e-6) {
      if (activeConcepts.includes('Powers & Roots')) {
        return applyTrigLogIdentityFloor(
          { rarity: 'uncommon', feedback: 'One-step linear equation with a power or root.' },
          hadZeroOrUnitTrigLog
        );
      }
      return applyTrigLogIdentityFloor(
        { rarity: 'common', feedback: 'Direct or one-step linear equation.' },
        hadZeroOrUnitTrigLog
      );
    }
    return applyTrigLogIdentityFloor(
      { rarity: 'uncommon', feedback: 'Two-step linear equation.' },
      hadZeroOrUnitTrigLog
    );
  }

  const isFactorisedProduct = /\)\s*\*?\s*\(/.test(cleanNorm) && !/x\^/.test(cleanNorm);
  if (isFactorisedProduct) {
    return { rarity: 'rare', feedback: 'Factorised polynomial equation.' };
  }

  const xCount = (cleanNorm.match(/x/g) || []).length;
  const hasXInDenom =
    astMatches(cleanLhs, (n) => n.type === 'bin' && n.op === '/' && nodeHasVar(n.right)) ||
    astMatches(cleanRhs, (n) => n.type === 'bin' && n.op === '/' && nodeHasVar(n.right));

  if (hasXInDenom && xCount >= 2) {
    return { rarity: 'epic', feedback: 'Advanced algebraic fraction equation.' };
  }

  const xSideAst = lhsUsesX ? cleanLhs : cleanRhs;
  const xSideStr = lhsUsesX ? cleanLhsStr : cleanRhsStr;

  if (lhsUsesX !== rhsUsesX && /^(?:√x|∛x|sqrt\(x\)|cbrt\(x\))$/.test(xSideStr)) {
    return applyTrigLogIdentityFloor(
      { rarity: 'uncommon', feedback: 'Single-step root equation.' },
      hadZeroOrUnitTrigLog
    );
  }

  const rootsWithX = [
    ...collectRootsWithX(cleanLhs),
    ...collectRootsWithX(cleanRhs)
  ];
  if (rootsWithX.length > 0) {
    const rootXCount = rootsWithX.reduce(
      (sum, r) => sum + (astToString(r.arg).match(/x/g) || []).length,
      0
    );
    if ((lhsUsesX && rhsUsesX) || xCount > rootXCount || rootsWithX.length >= 2) {
      return { rarity: 'epic', feedback: 'Radical equation with x outside the root or multiple roots.' };
    }
    const innerFn = (x) => evalAst(rootsWithX[0].arg, x);
    if (!isLinearFunction(innerFn, primaryTarget)) {
      return { rarity: 'epic', feedback: 'Multi-step radical equation.' };
    }
    const innerParams = getLinearSlopeAndOffset(innerFn, primaryTarget);
    const a = innerParams ? innerParams.slope : innerFn(2) - innerFn(1);
    const b = innerParams ? innerParams.offset : innerFn(0);
    if (Math.abs(Math.abs(a) - 1) > 1e-6 && Math.abs(b) > 1e-6) {
      return { rarity: 'epic', feedback: 'Multi-step radical equation.' };
    }
    return { rarity: 'rare', feedback: 'Multi-step root equation.' };
  }

  if (/x\^/.test(cleanNorm) && xCount >= 2) {
    return { rarity: 'epic', feedback: 'Expanded polynomial equation.' };
  }

  if (hasXInDenom && xCount === 1) {
    const p2 = evalAst(xSideAst, 2) * 2;
    const p3 = evalAst(xSideAst, 3) * 3;
    if (Math.abs(p2 - p3) < 1e-6) {
      return applyTrigLogIdentityFloor(
        { rarity: 'uncommon', feedback: 'Single-step reciprocal equation.' },
        hadZeroOrUnitTrigLog
      );
    }
    return { rarity: 'rare', feedback: 'Multi-step reciprocal equation.' };
  }

  const simplePower = xSideStr.match(/^x\^\(?(\d+(?:\.\d+)?)\)?$/);
  if (simplePower) {
    const power = Number(simplePower[1]);
    return power <= 3
      ? applyTrigLogIdentityFloor(
          { rarity: 'uncommon', feedback: 'Single-step square or cube equation.' },
          hadZeroOrUnitTrigLog
        )
      : { rarity: 'rare', feedback: 'Higher power equation.' };
  }

  return { rarity: 'rare', feedback: 'Multi-step power, root, or reciprocal equation.' };
}

function classifyCleanExpression(cleanExpr, cleanStr, { hadZeroOrUnitTrigLog = false } = {}) {
  const activeConcepts = detectActiveConcepts([cleanExpr]);
  if (activeConcepts.length >= 2 && !isMonomialDivisionCombo([cleanExpr], activeConcepts)) {
    return {
      rarity: 'mathillion',
      feedback: `Concept Combo (${activeConcepts.join(' + ')}) — One in a Math-illion!`
    };
  }

  const isTrigOrLogNode = (n) => n.type === 'func' && TRIG_OR_LOG_FUNCS.has(n.name);
  const isFactorialNode = (n) => n.type === 'postfix' && n.op === '!';
  const isExpWithXNode = (n) => n.type === 'bin' && n.op === '^' && nodeHasVar(n.right);
  const isPowerNode = (n) => n.type === 'bin' && n.op === '^';
  const isRootNode = (n) => n.type === 'func' && (n.name === 'sqrt' || n.name === 'cbrt');

  const hasTrigOrLog = astMatches(cleanExpr, isTrigOrLogNode);
  const hasFactorial = astMatches(cleanExpr, isFactorialNode);
  const hasExpX = astMatches(cleanExpr, isExpWithXNode);

  if (hasTrigOrLog || hasFactorial || hasExpX) {
    return { rarity: 'epic', feedback: 'Advanced scientific, trig, log, or factorial expression.' };
  }

  if (astMatches(cleanExpr, isFractionalOrNegativeExponentNode)) {
    return { rarity: 'epic', feedback: 'Fractional or negative index expression.' };
  }

  const opCount = countAstOps(cleanExpr);
  const hasPower = astMatches(cleanExpr, isPowerNode);
  const hasRoot = astMatches(cleanExpr, isRootNode);
  const hasBrackets = cleanStr.includes('(');
  const hasDiv = cleanStr.includes('/');
  const xCount = (cleanStr.match(/x/g) || []).length;
  const hasXInDenom = astMatches(
    cleanExpr,
    (n) => n.type === 'bin' && n.op === '/' && nodeHasVar(n.right)
  );

  if ((hasXInDenom && xCount >= 2) || (hasPower && hasRoot) || ((hasPower || hasRoot) && hasDiv && opCount >= 3)) {
    return { rarity: 'epic', feedback: 'Multi-layer algebraic or radical expression.' };
  }

  const isFactorisedProduct = /\)\s*\*?\s*\(/.test(cleanStr) && !/x\^/.test(cleanStr);
  if (isFactorisedProduct) {
    return { rarity: 'rare', feedback: 'Factorised algebraic expression.' };
  }

  const highPowerMatch = cleanStr.match(/\^\(?(\d+(?:\.\d+)?)\)?/);
  if (highPowerMatch && Number(highPowerMatch[1]) > 3) {
    return { rarity: 'rare', feedback: 'Higher-power expression.' };
  }

  if (((hasPower || hasRoot) && opCount >= 2) || (hasBrackets && opCount >= 2) || hasXInDenom) {
    return { rarity: 'rare', feedback: 'Multi-step expression with powers, roots, or brackets.' };
  }

  if (hasPower || hasRoot || opCount >= 2) {
    return applyTrigLogIdentityFloor(
      { rarity: 'uncommon', feedback: 'Two-step or power/root expression.' },
      hadZeroOrUnitTrigLog
    );
  }

  return applyTrigLogIdentityFloor(
    { rarity: 'common', feedback: 'Direct single-step expression.' },
    hadZeroOrUnitTrigLog
  );
}

/* =========================================
   3c. Surd Expression Evaluator (e.g. Q033: √18)
   ========================================= */
function stripSurdPadding(node) {
  if (!node) return { node, hadPadding: false };

  if (node.type === 'unary') {
    const inner = stripSurdPadding(node.arg);
    if (node.op === '-' && inner.node.type === 'num') {
      return { node: { type: 'num', value: -inner.node.value }, hadPadding: inner.hadPadding };
    }
    if (node.op === '-' && inner.node.type === 'unary' && inner.node.op === '-') {
      return { node: inner.node.arg, hadPadding: true };
    }
    return { node: { ...node, arg: inner.node }, hadPadding: inner.hadPadding };
  }

  if (node.type === 'postfix') {
    const inner = stripSurdPadding(node.arg);
    return { node: { ...node, arg: inner.node }, hadPadding: inner.hadPadding };
  }

  if (node.type === 'func') {
    const inner = stripSurdPadding(node.arg);
    const arg = inner.node;

    // Collapse inverse root/power stacking: √(a^2) -> |a| and ∛(a^3) -> a
    if (node.name === 'sqrt' && arg.type === 'bin' && arg.op === '^' && isConstValue(arg.right, 2)) {
      const baseVal = evalAst(arg.left, 0);
      if (Number.isFinite(baseVal) && baseVal < 0) {
        const negated = stripSurdPadding({ type: 'unary', op: '-', arg: arg.left });
        return { node: negated.node, hadPadding: true };
      }
      return { node: arg.left, hadPadding: true };
    }
    if (node.name === 'cbrt' && arg.type === 'bin' && arg.op === '^' && isConstValue(arg.right, 3)) {
      return { node: arg.left, hadPadding: true };
    }

    return { node: { ...node, arg }, hadPadding: inner.hadPadding };
  }

  if (node.type !== 'bin') return { node, hadPadding: false };

  if (node.op === '+' || node.op === '-') {
    const rawTerms = flattenAdditive(node);
    let hadPadding = false;
    let modified = false;

    const cleanedTerms = rawTerms.map((t) => {
      const inner = stripSurdPadding(t.node);
      if (inner.hadPadding) hadPadding = true;
      return { sign: t.sign, node: inner.node };
    });

    const nonZero = cleanedTerms.filter((t) => !isConstValue(t.node, 0));
    if (nonZero.length < cleanedTerms.length) {
      hadPadding = true;
      modified = true;
    }

    const kept = [];
    for (const t of nonZero) {
      const oppIdx = kept.findIndex(
        (k) => k.sign === -t.sign && sameNodeOrConstVal(k.node, t.node)
      );
      if (oppIdx !== -1) {
        kept.splice(oppIdx, 1);
        hadPadding = true;
        modified = true;
      } else {
        kept.push(t);
      }
    }

    // Cancel proper zero-sum subsets of 3..10 terms (e.g. +1 + 2 - 3)
    while (kept.length >= 3 && kept.length <= 10) {
      const vals = kept.map((t) => {
        const v = evalAst(t.node, 0);
        return Number.isFinite(v) ? t.sign * v : NaN;
      });
      if (vals.some((v) => !Number.isFinite(v))) break;

      const m = kept.length;
      const totalMasks = 1 << m;
      let removeMask = 0;
      for (let mask = 1; mask < totalMasks - 1; mask++) {
        let count = 0;
        let sum = 0;
        for (let b = 0; b < m; b++) {
          if (mask & (1 << b)) {
            count++;
            sum += vals[b];
          }
        }
        if (count >= 3 && count < m && Math.abs(sum) < 1e-9) {
          removeMask = mask;
          break;
        }
      }
      if (!removeMask) break;

      const nextKept = kept.filter((_, idx) => !(removeMask & (1 << idx)));
      kept.length = 0;
      kept.push(...nextKept);
      hadPadding = true;
      modified = true;
    }

    if (!modified && !hadPadding) {
      return { node, hadPadding: false };
    }
    return { node: buildAdditiveAst(kept), hadPadding };
  }

  if (node.op === '*' || node.op === '/') {
    const { num, den } = flattenMultiplicative(node);
    let hadPadding = false;
    let modified = false;

    const cleanNum = num.map((f) => {
      const inner = stripSurdPadding(f);
      if (inner.hadPadding) hadPadding = true;
      return inner.node;
    });
    const cleanDen = den.map((f) => {
      const inner = stripSurdPadding(f);
      if (inner.hadPadding) hadPadding = true;
      return inner.node;
    });

    if (cleanNum.some((f) => isConstValue(f, 0))) {
      return { node: { type: 'num', value: 0 }, hadPadding: true };
    }

    let keptNum = cleanNum.filter((f) => !isConstValue(f, 1));
    let keptDen = cleanDen.filter((f) => !isConstValue(f, 1));
    if (keptNum.length < cleanNum.length || keptDen.length < cleanDen.length) {
      hadPadding = true;
      modified = true;
    }

    for (let i = keptNum.length - 1; i >= 0; i--) {
      const dIdx = keptDen.findIndex(
        (d) => !isConstValue(d, 0) && sameNodeOrConstVal(keptNum[i], d)
      );
      if (dIdx !== -1) {
        keptNum.splice(i, 1);
        keptDen.splice(dIdx, 1);
        hadPadding = true;
        modified = true;
      }
    }

    // Cancel proper unit-product / unit-ratio subsets (e.g. * 2 * sin(30), / sin(30) / 2, * 2 * 3 / 6)
    while (keptNum.length + keptDen.length >= 3 && keptNum.length + keptDen.length <= 10) {
      const factors = [
        ...keptNum.map((n, idx) => ({ side: 'num', idx, val: evalAst(n, 0) })),
        ...keptDen.map((n, idx) => ({ side: 'den', idx, val: evalAst(n, 0) }))
      ];
      if (factors.some((f) => !Number.isFinite(f.val) || Math.abs(f.val) < 1e-12)) break;

      const m = factors.length;
      const totalMasks = 1 << m;
      let removeMask = 0;

      for (let mask = 1; mask < totalMasks - 1; mask++) {
        let count = 0;
        let prod = 1;
        for (let b = 0; b < m; b++) {
          if (mask & (1 << b)) {
            count++;
            prod = factors[b].side === 'num' ? prod * factors[b].val : prod / factors[b].val;
          }
        }
        if (count >= 2 && count < m && Math.abs(prod - 1) < 1e-9) {
          removeMask = mask;
          break;
        }
      }

      if (!removeMask) break;

      const dropNum = new Set();
      const dropDen = new Set();
      for (let b = 0; b < m; b++) {
        if (removeMask & (1 << b)) {
          if (factors[b].side === 'num') dropNum.add(factors[b].idx);
          else dropDen.add(factors[b].idx);
        }
      }
      keptNum = keptNum.filter((_, idx) => !dropNum.has(idx));
      keptDen = keptDen.filter((_, idx) => !dropDen.has(idx));
      hadPadding = true;
      modified = true;
    }

    if (!modified && !hadPadding) {
      return { node, hadPadding: false };
    }
    return { node: buildMultiplicativeAst({ num: keptNum, den: keptDen }), hadPadding };
  }

  if (node.op === '^') {
    const l = stripSurdPadding(node.left);
    const r = stripSurdPadding(node.right);
    const hadPadding = l.hadPadding || r.hadPadding;

    if (isConstValue(l.node, 1)) {
      return { node: { type: 'num', value: 1 }, hadPadding: true };
    }
    if (isConstValue(l.node, 0) && isPositiveOnNonZeroProbes(r.node)) {
      return { node: { type: 'num', value: 0 }, hadPadding: true };
    }
    if (isConstValue(r.node, 0) && !isConstValue(l.node, 0)) {
      return { node: { type: 'num', value: 1 }, hadPadding: true };
    }
    if (isConstValue(r.node, 1)) {
      return { node: l.node, hadPadding: true };
    }

    // Collapse inverse root/power stacking: (√a)^2 -> a and (∛a)^3 -> a
    if (l.node.type === 'func' && l.node.name === 'sqrt' && isConstValue(r.node, 2)) {
      return { node: l.node.arg, hadPadding: true };
    }
    if (l.node.type === 'func' && l.node.name === 'cbrt' && isConstValue(r.node, 3)) {
      return { node: l.node.arg, hadPadding: true };
    }

    // Collapse stacked reciprocal exponents: (a^k)^(1/k) -> |a| (even k) or a (odd/other k)
    if (l.node.type === 'bin' && l.node.op === '^' && !nodeHasVar(l.node.right) && !nodeHasVar(r.node)) {
      const p1 = evalAst(l.node.right, 0);
      const p2 = evalAst(r.node, 0);
      if (Number.isFinite(p1) && Number.isFinite(p2) && Math.abs(p1 * p2 - 1) < 1e-9) {
        if (Math.abs(p1 % 2) < 1e-9) {
          const baseVal = evalAst(l.node.left, 0);
          if (Number.isFinite(baseVal) && baseVal < 0) {
            const negated = stripSurdPadding({ type: 'unary', op: '-', arg: l.node.left });
            return { node: negated.node, hadPadding: true };
          }
        }
        return { node: l.node.left, hadPadding: true };
      }
    }

    return {
      node: { type: 'bin', op: '^', left: l.node, right: r.node },
      hadPadding
    };
  }

  return { node, hadPadding: false };
}

function getSquareFreePart(n) {
  let rem = Math.round(n);
  for (let d = 2; d * d <= rem; d++) {
    while (rem % (d * d) === 0) rem /= d * d;
  }
  return rem;
}

function scoreSurdExpression(
  question,
  rawInput,
  exprAst,
  targetAst,
  norm,
  { hadZeroOrUnitTrigLog = false } = {}
) {
  const targetN = Math.round(evalAst(targetAst.arg, 0));
  const sqFree = getSquareFreePart(targetN);
  const { node: coreAst, hadPadding } = stripSurdPadding(exprAst);
  const coreStr = astToString(coreAst);

  // Reject exact copy of √N with no padding/operations
  const isBareTargetRoot = (n) =>
    n.type === 'func' &&
    n.name === 'sqrt' &&
    n.arg.type === 'num' &&
    Math.abs(n.arg.value - targetN) < 1e-9;

  if (isBareTargetRoot(coreAst)) {
    if (hadZeroOrUnitTrigLog) {
      return { rarity: 'common', feedback: 'Valid zero/unit trig or log identity.' };
    }
    return { rarity: 'miss', feedback: 'Write an equivalent expression in a different form.' };
  }

  if (!hadPadding && matchesMathillionPattern(question, norm, coreStr)) {
    return { rarity: 'mathillion', feedback: question.mathillionNote || 'One in a Math-illion!' };
  }

  const isRoot = (n) => n.type === 'func' && (n.name === 'sqrt' || n.name === 'cbrt');
  const isIrrationalRoot = (n) => {
    if (!isRoot(n)) return false;
    const v = evalAst(n.arg, 0);
    if (!Number.isFinite(v)) return false;
    if (n.name === 'sqrt' && v < 0) return false;
    const r = n.name === 'cbrt' ? Math.cbrt(v) : Math.sqrt(v);
    return Math.abs(r - Math.round(r)) > 1e-9;
  };
  const isLog = (n) => n.type === 'func' && LOG_FUNCS.has(n.name);
  const isTrig = (n) => n.type === 'func' && TRIG_FUNCS.has(n.name);
  const isFact = (n) => n.type === 'postfix' && n.op === '!';

  const hasLog = astMatches(coreAst, isLog);
  const hasTrig = astMatches(coreAst, isTrig);
  const hasFact = astMatches(coreAst, isFact);

  const hasReciprocalTrig = astMatches(
    coreAst,
    (n) => n.type === 'bin' && n.op === '/' && astMatches(n.right, isTrig)
  );
  const hasSurdConjugateDenom = astMatches(
    coreAst,
    (n) =>
      n.type === 'bin' &&
      n.op === '/' &&
      n.right.type === 'bin' &&
      (n.right.op === '+' || n.right.op === '-') &&
      astMatches(n.right, isIrrationalRoot)
  );
  const hasNestedRoot = astMatches(
    coreAst,
    (n) => isRoot(n) && astMatches(n.arg, isRoot)
  );
  const hasRootInDenom = astMatches(
    coreAst,
    (n) => n.type === 'bin' && n.op === '/' && astMatches(n.right, isIrrationalRoot)
  );
  const hasHigherRootOrIndex = astMatches(coreAst, (n) => {
    if (n.type === 'func' && n.name === 'cbrt') return isIrrationalRoot(n);
    if (n.type === 'bin' && n.op === '^') {
      const exp = evalAst(n.right, 0);
      if (Number.isFinite(exp)) {
        const isHalf = Math.abs(exp - 0.5) < 1e-9;
        const isFrac = Math.abs(exp - Math.round(exp)) > 1e-9;
        return isFrac && !isHalf;
      }
    }
    return false;
  });

  // Check for sum/difference of surds (e.g. √8 + √2 vs 2√2 + √2)
  let hasUnsimplifiedSurdSum = false;
  let hasLikeSurdSum = false;
  if (coreAst.type === 'bin' && (coreAst.op === '+' || coreAst.op === '-')) {
    const terms = flattenAdditive(coreAst);
    const rootTerms = terms.filter((t) => astMatches(t.node, isRoot));
    if (rootTerms.length >= 2) {
      const hasNonBaseSurd = rootTerms.some((t) =>
        astMatches(t.node, (n) => {
          if (n.type !== 'func' || n.name !== 'sqrt') return false;
          const v = evalAst(n.arg, 0);
          return Number.isFinite(v) && Math.abs(v - sqFree) > 1e-6 && !Number.isInteger(Math.sqrt(v));
        })
      );
      if (hasNonBaseSurd) hasUnsimplifiedSurdSum = true;
      else hasLikeSurdSum = true;
    }
  }

  // Check for simplified surd form (k√sqFree), scaled fraction (6√2/2), or k * sqFree^(1/2)
  const usesBaseRadicand = astMatches(coreAst, (n) => {
    if (n.type === 'func' && n.name === 'sqrt') {
      return Math.abs(evalAst(n.arg, 0) - sqFree) < 1e-6;
    }
    if (n.type === 'bin' && n.op === '^') {
      const base = evalAst(n.left, 0);
      const exp = evalAst(n.right, 0);
      return Math.abs(base - sqFree) < 1e-6 && Math.abs(exp - 0.5) < 1e-6;
    }
    return false;
  });

  const hasSplitRoots =
    coreAst.type === 'bin' &&
    coreAst.op === '*' &&
    coreAst.left.type === 'func' &&
    coreAst.left.name === 'sqrt' &&
    coreAst.right.type === 'func' &&
    coreAst.right.name === 'sqrt';

  const hasPowerInsideRoot =
    coreAst.type === 'func' &&
    coreAst.name === 'sqrt' &&
    astMatches(coreAst.arg, (n) => n.type === 'bin' && n.op === '^');

  let tier = 'common';
  let feedback = 'Equivalent surd or single-root rewrite.';

  if (hasLog || hasReciprocalTrig || hasSurdConjugateDenom) {
    tier = 'mathillion';
    feedback = 'Cross-topic exact surd identity — One in a Math-illion!';
  } else if (hasNestedRoot || hasFact || hasTrig) {
    tier = 'epic';
    feedback = 'Nested root, factorial, or exact trig surd expression.';
  } else if (hasRootInDenom || hasHigherRootOrIndex || hasUnsimplifiedSurdSum) {
    tier = 'rare';
    feedback = 'Reverse rationalising, higher root, or unsimplified surd sum.';
  } else if (
    !isBareTargetRoot(coreAst) &&
    !hasSplitRoots &&
    (usesBaseRadicand || hasLikeSurdSum || hasPowerInsideRoot)
  ) {
    tier = 'uncommon';
    feedback = 'Simplified surd form or structured power/surd expression.';
  }

  // Cap padded expressions (e.g. 3√2 + 0 -> Uncommon, √18 + 0 -> Common)
  if (hadPadding && ['rare', 'epic', 'mathillion'].includes(tier)) {
    tier = 'uncommon';
    feedback = 'Identity padding detected — capped at Uncommon.';
  }

  return { rarity: tier, feedback };
}

/* =========================================
   3d. Linear Equivalence Evaluator (e.g. Q034: 2x + 6)
   ========================================= */
function isScaledBracketLinearNode(node) {
  if (!node || node.type !== 'bin' || (node.op !== '*' && node.op !== '/')) return false;
  const isAdditiveWithX = (n) =>
    n && n.type === 'bin' && (n.op === '+' || n.op === '-') && nodeHasVar(n);
  return isAdditiveWithX(node.left) || isAdditiveWithX(node.right);
}

function classifyLinearEquivalence(cleanExpr, cleanStr, { hadZeroOrUnitTrigLog = false } = {}) {
  const activeConcepts = detectActiveConcepts([cleanExpr]);
  if (activeConcepts.length >= 2 && !isMonomialDivisionCombo([cleanExpr], activeConcepts)) {
    return {
      rarity: 'mathillion',
      feedback: `Concept Combo (${activeConcepts.join(' + ')}) — One in a Math-illion!`
    };
  }

  const isTrigOrLogNode = (n) => n.type === 'func' && TRIG_OR_LOG_FUNCS.has(n.name);
  const isFactorialNode = (n) => n.type === 'postfix' && n.op === '!';
  const isExpWithXNode = (n) => n.type === 'bin' && n.op === '^' && nodeHasVar(n.right);
  const isPowerOrRootNode = (n) =>
    (n.type === 'bin' && n.op === '^') ||
    (n.type === 'func' && (n.name === 'sqrt' || n.name === 'cbrt'));
  const isPowerOrRootWithXNode = (n) => isPowerOrRootNode(n) && nodeHasVar(n);
  const isXInDenomNode = (n) => n.type === 'bin' && n.op === '/' && nodeHasVar(n.right);

  if (
    astMatches(cleanExpr, isTrigOrLogNode) ||
    astMatches(cleanExpr, isFactorialNode) ||
    astMatches(cleanExpr, isExpWithXNode) ||
    astMatches(cleanExpr, isFractionalOrNegativeExponentNode)
  ) {
    return { rarity: 'epic', feedback: 'Advanced scientific, trig, log, index, or factorial equivalence.' };
  }

  if (astMatches(cleanExpr, isXInDenomNode) || astMatches(cleanExpr, isPowerOrRootWithXNode)) {
    return { rarity: 'epic', feedback: 'Non-linear algebraic cancellation or algebraic fraction equivalence.' };
  }

  // Expand-and-simplify: bracketed linear factor combined with external additive terms (e.g. 2(x + 1) + 4, 3(x + 2) - x)
  if (
    cleanExpr.type === 'bin' &&
    (cleanExpr.op === '+' || cleanExpr.op === '-') &&
    astMatches(cleanExpr, isScaledBracketLinearNode)
  ) {
    return { rarity: 'rare', feedback: 'Expand-and-simplify bracketed linear expression.' };
  }

  // Embedded numeric power or root (e.g. 2x + √36, 2x + 2^3 - 2)
  if (astMatches(cleanExpr, isPowerOrRootNode)) {
    return { rarity: 'rare', feedback: 'Linear expression with an embedded power or root.' };
  }

  // Factorised or scaled form (e.g. 2(x + 3), (4x + 12)/2)
  if (isScaledBracketLinearNode(cleanExpr)) {
    return applyTrigLogIdentityFloor(
      { rarity: 'uncommon', feedback: 'Factorised or scaled linear expression.' },
      hadZeroOrUnitTrigLog
    );
  }

  // Additive simplification: 1-step (<= 3 terms, e.g. 3x - x + 6) vs 2+-step (4+ terms, e.g. 5x + 10 - 3x - 4)
  const terms = flattenAdditive(cleanExpr);
  if (terms.length >= 4) {
    return applyTrigLogIdentityFloor(
      { rarity: 'uncommon', feedback: 'Multi-step linear simplification.' },
      hadZeroOrUnitTrigLog
    );
  }

  return applyTrigLogIdentityFloor(
    { rarity: 'common', feedback: 'Single-step linear simplification.' },
    hadZeroOrUnitTrigLog
  );
}

function scoreExpression(question, rawInput) {
  const norm = normalizeEquationString(rawInput);
  const parseNorm = normalizeEquationString(rawInput, { keepSpaces: true });
  if (norm.includes('=')) {
    return { rarity: 'miss', feedback: 'Write an expression without an = sign.' };
  }

  const exprAst = parseAst(parseNorm);
  if (!exprAst) {
    return { rarity: 'miss', feedback: 'Could not evaluate that expression — check brackets and operators.' };
  }

  const hadZeroOrUnitTrigLog = hasZeroOrUnitTrigOrLog(exprAst);
  const cleanExpr = stripNoOpPadding(exprAst);
  const cleanStr = astToString(cleanExpr);
  const hasTargetExpr = Boolean(question.targetExpression);
  const targetAst = hasTargetExpr
    ? parseAst(normalizeEquationString(question.targetExpression, { keepSpaces: true }))
    : null;

  // Mode 1: Equivalent Algebraic Expression (e.g. targetExpression: "2x + 6" or "x^2 - 9")
  if (hasTargetExpr && targetAst && nodeHasVar(targetAst)) {
    if (!nodeHasVar(exprAst)) {
      return { rarity: 'miss', feedback: 'Your expression must contain the variable x.' };
    }

    const basePoints = question.testPoints || [-4.3, -1.7, 0.4, 2.1, 4.8, 9.2];
    const probePoints = [...basePoints];
    if (!question.testPoints) {
      const baseFinite = basePoints.filter((pt) => Number.isFinite(evalAst(targetAst, pt))).length;
      if (baseFinite < 4) {
        for (const extra of [0.1, 1.3, 6.7, 12.5, 25.3, 50.7, -12.5, -25.3]) {
          if (!probePoints.some((p) => Math.abs(p - extra) < 1e-6)) {
            probePoints.push(extra);
          }
        }
      }
    }

    let targetValidPts = 0;
    let exprMissingPts = 0;
    let missingNeg = false;

    for (const pt of probePoints) {
      const tv = evalAst(targetAst, pt);
      if (!Number.isFinite(tv)) continue;
      targetValidPts++;

      const ev = evalAst(exprAst, pt);
      if (!Number.isFinite(ev)) {
        exprMissingPts++;
        if (pt < 0) missingNeg = true;
        continue;
      }
      if (Math.abs(ev - tv) > 1e-6) {
        return { rarity: 'miss', feedback: 'That expression is not equivalent for all values of x.' };
      }
    }

    if (targetValidPts < 2) {
      return { rarity: 'miss', feedback: 'Could not evaluate that expression across the target domain.' };
    }
    if (exprMissingPts > 0) {
      return {
        rarity: 'miss',
        feedback: missingNeg
          ? 'Your expression must be defined for all values of x (including negative numbers).'
          : 'Your expression is not defined for all valid values of x.'
      };
    }

    const cleanTarget = stripNoOpPadding(targetAst);
    if (astEqual(cleanExpr, cleanTarget)) {
      if (hadZeroOrUnitTrigLog) {
        return { rarity: 'rare', feedback: 'Valid zero/unit trig or log identity (upgraded to Rare).' };
      }
      return { rarity: 'miss', feedback: 'Write an equivalent expression in a different form.' };
    }

    if (matchesMathillionPattern(question, norm, cleanStr)) {
      return { rarity: 'mathillion', feedback: question.mathillionNote || 'One in a Math-illion!' };
    }

    // Route linear targets (e.g. Q034: 2x + 6) to the dedicated linear equivalence classifier
    if (isLinearFunction((x) => evalAst(targetAst, x))) {
      return classifyLinearEquivalence(cleanExpr, cleanStr, { hadZeroOrUnitTrigLog });
    }

    return classifyCleanExpression(cleanExpr, cleanStr, { hadZeroOrUnitTrigLog });
  }

  // Mode 2: Function Output at a Given x (e.g. evalAt: 3, targetValue: 10)
  if (question.evalAt !== undefined && question.evalAt !== null) {
    if (!nodeHasVar(cleanExpr) || !sideDependsOnX(cleanExpr, question.evalAt)) {
      return { rarity: 'miss', feedback: 'Your expression must depend on x (constants are not allowed).' };
    }

    const valAtX = evalAst(exprAst, question.evalAt);
    if (!Number.isFinite(valAtX)) {
      return { rarity: 'miss', feedback: `Could not evaluate that expression at x = ${question.evalAt}.` };
    }
    if (Math.abs(valAtX - question.targetValue) > 1e-6) {
      return {
        rarity: 'miss',
        feedback: `When x = ${question.evalAt}, your expression equals ${Number(valAtX.toFixed(4))}, not ${question.targetValue}.`
      };
    }

    if (matchesMathillionPattern(question, norm, cleanStr)) {
      return { rarity: 'mathillion', feedback: question.mathillionNote || 'One in a Math-illion!' };
    }

    return classifyCleanExpression(cleanExpr, cleanStr, { hadZeroOrUnitTrigLog });
  }

  // Mode 3: Algebraic Identity / Constant Cancellation (e.g. requireVariable: true, targetValue: 1)
  if (question.requireVariable) {
    if (!nodeHasVar(exprAst)) {
      return { rarity: 'miss', feedback: 'Your expression must contain the variable x.' };
    }

    const testPoints = question.testPoints || [-4.3, -1.7, 0.7, 2.3, 4.1, 8.9];
    let validPts = 0;
    for (const pt of testPoints) {
      const ev = evalAst(exprAst, pt);
      if (Number.isFinite(ev)) {
        validPts++;
        if (Math.abs(ev - question.targetValue) > 1e-6) {
          return {
            rarity: 'miss',
            feedback: `Your expression must always equal ${question.targetValue} (it failed at x = ${pt}).`
          };
        }
      }
    }
    if (validPts < testPoints.length) {
      return {
        rarity: 'miss',
        feedback: 'Your expression must be defined for all values of x (including negative numbers).'
      };
    }

    const mode3CleanExpr = stripNoOpPadding(exprAst, { preserveZeroPower: true });
    const mode3CleanStr = astToString(mode3CleanExpr);

    if (matchesMathillionPattern(question, norm, mode3CleanStr)) {
      return { rarity: 'mathillion', feedback: question.mathillionNote || 'One in a Math-illion!' };
    }

    if (!nodeHasVar(mode3CleanExpr)) {
      const rawOps = countAstOps(exprAst);
      if (norm.includes('(') || norm.includes('^') || rawOps >= 3) {
        return applyTrigLogIdentityFloor(
          { rarity: 'uncommon', feedback: 'Bracketed or powered self-cancelling identity.' },
          hadZeroOrUnitTrigLog
        );
      }
      return applyTrigLogIdentityFloor(
        { rarity: 'common', feedback: 'Direct self-cancelling identity.' },
        hadZeroOrUnitTrigLog
      );
    }

    return classifyCleanExpression(mode3CleanExpr, mode3CleanStr, { hadZeroOrUnitTrigLog });
  }

  // Mode 4: Target Number or Surd Builder (e.g. targetValue: 64 or targetExpression: "√(18)")
  if (nodeHasVar(exprAst)) {
    return { rarity: 'miss', feedback: 'Write a numerical expression without x.' };
  }

  const targetVal = targetAst ? evalAst(targetAst, 0) : question.targetValue;
  const val = evalAst(exprAst, 0);

  if (!Number.isFinite(val)) {
    return { rarity: 'miss', feedback: 'Could not evaluate that expression — check brackets and operators.' };
  }
  if (Math.abs(val - targetVal) > 1e-6) {
    return { rarity: 'miss', feedback: 'That expression does not equal the target value.' };
  }

  // Route irrational square-root targets (e.g. Q033: √(18)) to the dedicated surd evaluator
  if (targetAst && targetAst.type === 'func' && targetAst.name === 'sqrt') {
    const innerVal = evalAst(targetAst.arg, 0);
    if (Number.isInteger(innerVal) && innerVal > 1 && !Number.isInteger(Math.sqrt(innerVal))) {
      return scoreSurdExpression(question, rawInput, exprAst, targetAst, norm, { hadZeroOrUnitTrigLog });
    }
  }

  if (cleanExpr.type === 'num') {
    if (hadZeroOrUnitTrigLog) {
      return { rarity: 'rare', feedback: 'Valid zero/unit trig or log identity (upgraded to Rare).' };
    }
    return { rarity: 'miss', feedback: 'Use an operation, power, or root rather than just the number itself.' };
  }
  if (targetAst && astEqual(cleanExpr, stripNoOpPadding(targetAst))) {
    if (hadZeroOrUnitTrigLog) {
      return { rarity: 'rare', feedback: 'Valid zero/unit trig or log identity (upgraded to Rare).' };
    }
    return { rarity: 'miss', feedback: 'Write an equivalent expression in a different form.' };
  }

  if (matchesMathillionPattern(question, norm, cleanStr)) {
    return { rarity: 'mathillion', feedback: question.mathillionNote || 'One in a Math-illion!' };
  }

  return classifyCleanExpression(cleanExpr, cleanStr, { hadZeroOrUnitTrigLog });
}

/* =========================================
   4. Master Answer Scorer
   ========================================= */
function buildResult(
  rarity,
  rarityMeta,
  feedback = '',
  suggestion = null,
  mathillionNote = '',
  matchedDisplay = '',
  ambiguous = false,
  matchedId = null
) {
  const validRarity = rarity && rarityMeta[rarity] ? rarity : 'miss';
  const meta = rarityMeta[validRarity] || rarityMeta.miss;
  return {
    rarity: validRarity,
    points: meta.points,
    label: meta.label,
    css: meta.css,
    feedback,
    suggestion,
    ambiguous,
    mathillionNote: validRarity === 'mathillion' ? mathillionNote : '',
    matchedDisplay,
    matchedId
  };
}

export function scoreAnswer(question, rawInput, rarityMeta) {
  const defaultNote = question.mathillionNote || '';

  if (question.type === 'grid_hunt' || question.type === 'visual_grid_hunt') {
    const tile = rawInput;
    if (!tile || typeof tile !== 'object') {
      return buildResult('miss', rarityMeta, 'No answer submitted.');
    }
    const rarity = tile.rarity || 'miss';
    const tileNote = tile.mathillionNote || defaultNote;
    const tileFeedback = tile.feedback || '';
    const isVisual = question.type === 'visual_grid_hunt';
    const display = isVisual
      ? (tile.svg || tile.html || tile.label || '')
      : (tile.html || tile.label || '');
    const tileId = isVisual && tile.id ? String(tile.id).trim() : null;
    return buildResult(rarity, rarityMeta, tileFeedback, null, tileNote, display, false, tileId);
  }

  if (question.type === 'number_rack') {
    if (
      !rawInput ||
      (Array.isArray(rawInput) && rawInput.length === 0) ||
      (typeof rawInput === 'string' && !rawInput.trim())
    ) {
      return buildResult('miss', rarityMeta, 'No answer submitted.');
    }
    const nrResult = scoreNumberRack(question, rawInput);
    const note =
      nrResult.rarity === 'mathillion'
        ? (nrResult.feedback || defaultNote)
        : defaultNote;
    return buildResult(
      nrResult.rarity,
      rarityMeta,
      nrResult.feedback,
      null,
      note,
      nrResult.display || ''
    );
  }

  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) {
    return buildResult('miss', rarityMeta, 'No answer submitted.');
  }

  if (question.type === 'dynamic_eval') {
    const evalResult =
      question.inputMode === 'expression'
        ? scoreExpression(question, trimmed)
        : scoreEquation(question, trimmed);
    const note =
      evalResult.rarity === 'mathillion'
        ? (evalResult.feedback || defaultNote)
        : defaultNote;
    return buildResult(evalResult.rarity, rarityMeta, evalResult.feedback, null, note);
  }

  if (question.type === 'letter_rack') {
    const rackCheck = validateLetterRackInput(question, trimmed);
    if (!rackCheck.valid) {
      return buildResult('miss', rarityMeta, rackCheck.feedback);
    }
  }

  const norm = normalizeInput(trimmed, question.inputMode);

  for (const tierKey of TIER_ORDER) {
    const list = question.tiers?.[tierKey] || [];
    const matched = list.find((ans) => normalizeInput(ans, question.inputMode) === norm);
    if (matched !== undefined) {
      return buildResult(tierKey, rarityMeta, '', null, defaultNote, matched);
    }
  }

  if (question.aliases) {
    for (const [alias, aliasEntry] of Object.entries(question.aliases)) {
      if (normalizeInput(alias, question.inputMode) === norm) {
        const isObj = aliasEntry && typeof aliasEntry === 'object';
        const tierKey = isObj ? (aliasEntry.tier || aliasEntry.rarity) : aliasEntry;
        const fallbackDisplay =
          question.inputMode === 'text'
            ? alias.charAt(0).toUpperCase() + alias.slice(1)
            : alias;
        const matchedDisplay = (isObj && aliasEntry.display) || fallbackDisplay;
        return buildResult(tierKey, rarityMeta, '', null, defaultNote, matchedDisplay);
      }
    }
  }

  if (question.epicRule && checkEpicRule(question.epicRule, norm)) {
    return buildResult('epic', rarityMeta, '', null, '', norm);
  }

  if (isAmbiguousAnswer(question, norm)) {
    return buildResult('miss', rarityMeta, 'Be more specific.', null, '', '', true);
  }

  if (question.inputMode === 'fraction' && question.properOnly) {
    const fracMatch = norm.replace(/\s+/g, '').match(/^\(?(-?\d+)\)?\/\(?(-?\d+)\)?$/);
    if (fracMatch) {
      const num = Number(fracMatch[1]);
      const den = Number(fracMatch[2]);
      if (den === 0) {
        return buildResult('miss', rarityMeta, 'Denominator cannot be 0.');
      }
      if (num <= 0 || den < 0) {
        return buildResult('miss', rarityMeta, 'Enter a positive proper fraction.');
      }
      if (Math.abs(num) >= Math.abs(den)) {
        return buildResult(
          'miss',
          rarityMeta,
          'Improper fraction — enter a proper fraction (numerator less than denominator).'
        );
      }
      let a = Math.abs(num);
      let b = Math.abs(den);
      while (b !== 0) {
        [a, b] = [b, a % b];
      }
      if (a > 1) {
        return buildResult(
          'miss',
          rarityMeta,
          'Not fully simplified — simplify your fraction first.'
        );
      }
    }
  }

  const constraintCheck = validateLetterConstraint(question, trimmed, norm);
  if (!constraintCheck.valid) {
    return buildResult('miss', rarityMeta, constraintCheck.feedback);
  }

  const suggestion = findSpellingSuggestion(question, norm);
  return buildResult(
    'miss',
    rarityMeta,
    'Not in the accepted answer bank.',
    suggestion
  );
}

/* =========================================
   5. Per-Day Stats, Streaks, Raw Question Tracking & Stats Aggregation
   ========================================= */
const STAT_RARITIES = ['mathillion', 'epic', 'rare', 'uncommon', 'common', 'miss'];

const STAT_TYPE_LABELS = {
  category_recall: 'Category Recall',
  number_gen: 'Number Gen',
  letter_constraint: 'Letter Constraint',
  letter_rack: 'Letter Rack',
  number_rack: 'Number Rack',
  counterexample: 'Counterexample',
  grid_hunt: 'Grid Hunt',
  visual_grid_hunt: 'Visual Grid Hunt',
  venn: 'Venn Diagram',
  dynamic_eval: 'Dynamic Eval'
};

export function getTodayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function generatePlayerId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function createEmptyStatBucket() {
  return {
    played: 0,
    answered: 0,
    skipped: 0,
    timedOut: 0,
    totalPoints: 0,
    totalTimeSec: 0,
    timedCount: 0,
    rarities: {
      mathillion: 0,
      epic: 0,
      rare: 0,
      uncommon: 0,
      common: 0,
      miss: 0
    }
  };
}

function createEmptyQuestionStats() {
  return {
    totals: createEmptyStatBucket(),
    firstRuns: createEmptyStatBucket(),
    byType: {},
    byStrand: {},
    byTier: {}
  };
}

function createEmptyStats() {
  return {
    version: 3,
    playerId: generatePlayerId(),
    playerName: generateUsername(),
    authMode: 'guest',
    sessionToken: null,
    lastSyncedAt: null,
    currentStreak: 0,
    bestStreak: 0,
    lastStreakDay: null,
    mathillionCount: 0,
    days: {},
    foundAnswers: {},
    questionStats: createEmptyQuestionStats()
  };
}

function toSafeNonNegInt(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function toSafeNonNegNum(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function toFiniteNumberOrNull(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function normalizeStatBucket(raw) {
  const base = createEmptyStatBucket();
  if (!raw || typeof raw !== 'object') return base;
  base.played = toSafeNonNegInt(raw.played);
  base.answered = toSafeNonNegInt(raw.answered);
  base.skipped = toSafeNonNegInt(raw.skipped);
  base.timedOut = toSafeNonNegInt(raw.timedOut);
  base.totalPoints = toSafeNonNegNum(raw.totalPoints);
  base.totalTimeSec = toSafeNonNegNum(raw.totalTimeSec);
  base.timedCount = toSafeNonNegInt(raw.timedCount);
  for (const key of STAT_RARITIES) {
    base.rarities[key] = toSafeNonNegInt(raw.rarities?.[key]);
  }
  return base;
}

function normalizeGroupedStatMap(rawMap) {
  const out = {};
  if (!rawMap || typeof rawMap !== 'object') return out;
  for (const [key, entry] of Object.entries(rawMap)) {
    const cleanKey = String(key ?? '').trim();
    if (!cleanKey || !entry || typeof entry !== 'object') continue;
    out[cleanKey] = {
      all: normalizeStatBucket(entry.all),
      first: normalizeStatBucket(entry.first)
    };
  }
  return out;
}

function normalizeQuestionStats(raw) {
  const base = createEmptyQuestionStats();
  if (!raw || typeof raw !== 'object') return base;
  base.totals = normalizeStatBucket(raw.totals);
  base.firstRuns = normalizeStatBucket(raw.firstRuns);
  base.byType = normalizeGroupedStatMap(raw.byType);
  base.byStrand = normalizeGroupedStatMap(raw.byStrand);
  base.byTier = normalizeGroupedStatMap(raw.byTier);
  return base;
}

function migrateStats(saved) {
  if (!saved || typeof saved !== 'object') {
    return { stats: createEmptyStats(), migrated: true };
  }

  // Only treat as valid existing stats if it has recognizable structure
  const hasKnownShape =
    saved.version >= 2 ||
    (saved.days && typeof saved.days === 'object') ||
    (saved.foundAnswers && typeof saved.foundAnswers === 'object');

  if (!hasKnownShape) {
    return { stats: createEmptyStats(), migrated: true };
  }

  let migrated = false;
  const stats = { ...saved };

  if (stats.version !== 3) {
    stats.version = 3;
    migrated = true;
  }
  if (!stats.playerId || typeof stats.playerId !== 'string') {
    stats.playerId = generatePlayerId();
    migrated = true;
  }
  if (!stats.playerName || typeof stats.playerName !== 'string' || !stats.playerName.trim()) {
    stats.playerName = generateUsername();
    migrated = true;
  }
  if (stats.authMode !== 'guest' && stats.authMode !== 'account') {
    stats.authMode = 'guest';
    migrated = true;
  }
  if (stats.sessionToken === undefined) {
    stats.sessionToken = null;
    migrated = true;
  }
  if (stats.lastSyncedAt === undefined) {
    stats.lastSyncedAt = null;
    migrated = true;
  }
  if (!Number.isFinite(Number(stats.currentStreak))) {
    stats.currentStreak = 0;
    migrated = true;
  }
  if (!Number.isFinite(Number(stats.bestStreak))) {
    stats.bestStreak = 0;
    migrated = true;
  }
  if (stats.lastStreakDay === undefined) {
    stats.lastStreakDay = null;
    migrated = true;
  }
  if (!Number.isFinite(Number(stats.mathillionCount))) {
    stats.mathillionCount = 0;
    migrated = true;
  }
  if (!stats.days || typeof stats.days !== 'object' || Array.isArray(stats.days)) {
    stats.days = {};
    migrated = true;
  }
  if (
    !stats.foundAnswers ||
    typeof stats.foundAnswers !== 'object' ||
    Array.isArray(stats.foundAnswers)
  ) {
    stats.foundAnswers = {};
    migrated = true;
  }
  if (!stats.questionStats || typeof stats.questionStats !== 'object') {
    stats.questionStats = createEmptyQuestionStats();
    migrated = true;
  } else {
    stats.questionStats = normalizeQuestionStats(stats.questionStats);
  }

  return { stats, migrated };
}

function toDayNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function ensureDayRecord(stats, day, date) {
  const dayNum = toDayNumber(day) ?? day;
  const key = String(dayNum);
  if (!stats.days[key]) {
    stats.days[key] = {
      day: dayNum,
      date,
      attempts: 0,
      completedRuns: 0,
      completed: false,
      firstScore: null,
      bestScore: 0,
      bestScoreAttempt: null,
      hitMathillion: false,
      firstRunBreakdown: null,
      firstRunTimeSec: null,
      lastPlayedAt: null
    };
  } else {
    if (stats.days[key].firstRunBreakdown === undefined) {
      stats.days[key].firstRunBreakdown = null;
    }
    if (stats.days[key].firstRunTimeSec === undefined) {
      stats.days[key].firstRunTimeSec = null;
    }
  }
  return stats.days[key];
}

function saveStats(stats) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore quota/storage restrictions silently
  }
}

export function loadStats() {
  try {
    const raw = JSON.parse(localStorage.getItem(STATS_KEY));
    if (raw && typeof raw === 'object') {
      const { stats, migrated } = migrateStats(raw);
      if (migrated) saveStats(stats);
      return stats;
    }
  } catch {
    // Ignore storage read errors
  }
  const fresh = createEmptyStats();
  saveStats(fresh);
  return fresh;
}

export function saveStatsSnapshot(rawStats) {
  const { stats } = migrateStats(rawStats);
  saveStats(stats);
  return stats;
}

export function updatePlayerIdentity(patch = {}) {
  const stats = loadStats();
  if (typeof patch.playerId === 'string' && patch.playerId.trim()) {
    stats.playerId = patch.playerId.trim();
  }
  if (typeof patch.playerName === 'string' && patch.playerName.trim()) {
    stats.playerName = patch.playerName.trim();
  }
  if (patch.authMode === 'guest' || patch.authMode === 'account') {
    stats.authMode = patch.authMode;
  }
  if (patch.sessionToken !== undefined) {
    stats.sessionToken = patch.sessionToken;
  }
  if (patch.lastSyncedAt !== undefined) {
    stats.lastSyncedAt = patch.lastSyncedAt;
  }
  saveStats(stats);
  return stats;
}

export function rerollPlayerName() {
  const stats = loadStats();
  const current = stats.playerName || '';
  let nextName = current;

  for (let i = 0; i < 10 && nextName === current; i++) {
    nextName = generateUsername();
  }

  updatePlayerIdentity({ playerName: nextName });
  return nextName;
}

export function resetLocalStats() {
  const fresh = createEmptyStats();
  saveStats(fresh);
  return fresh;
}

export function getDayRecord(stats, day) {
  return stats.days?.[String(day)] || null;
}

export function getDisplayStreak(stats, latestDayNumber) {
  const lastDay = toDayNumber(stats?.lastStreakDay);
  const latestDay = toDayNumber(latestDayNumber);
  if (lastDay === null || latestDay === null) return 0;
  if (lastDay >= latestDay - 1) {
    return Math.max(0, Number(stats.currentStreak) || 0);
  }
  return 0;
}

function applyEntryToBucket(bucket, item) {
  bucket.played += 1;
  if (item.skipped) {
    bucket.skipped += 1;
  } else if (item.timedOut) {
    bucket.timedOut += 1;
  } else {
    bucket.answered += 1;
  }

  const rarity = STAT_RARITIES.includes(item.rarity) ? item.rarity : 'miss';
  bucket.rarities[rarity] = (bucket.rarities[rarity] || 0) + 1;
  bucket.totalPoints += toSafeNonNegNum(item.points);

  if (Number.isFinite(item.timeTakenSec) && item.timeTakenSec >= 0) {
    bucket.totalTimeSec = Number((bucket.totalTimeSec + item.timeTakenSec).toFixed(2));
    bucket.timedCount += 1;
  }
}

function recordGroupStat(groupMap, key, item, isFirstCompletion) {
  const cleanKey = String(key ?? '').trim();
  if (!cleanKey) return;
  if (!groupMap[cleanKey]) {
    groupMap[cleanKey] = {
      all: createEmptyStatBucket(),
      first: createEmptyStatBucket()
    };
  }
  applyEntryToBucket(groupMap[cleanKey].all, item);
  if (isFirstCompletion) {
    applyEntryToBucket(groupMap[cleanKey].first, item);
  }
}

function normalizeHistoryItem(entry) {
  const q = entry?.question || {};
  const result = entry?.result || {};
  const rarity = STAT_RARITIES.includes(result.rarity) ? result.rarity : 'miss';
  const rawTime = toFiniteNumberOrNull(entry?.timeTakenSec);
  const timeTakenSec =
    rawTime !== null && rawTime >= 0 ? Number(rawTime.toFixed(1)) : null;

  return {
    questionId: q.id || entry?.questionId || null,
    type: q.type || entry?.type || 'unknown',
    strand: q.strand || entry?.strand || 'General',
    tier: q.tier || entry?.tier || 'Crossover',
    rarity,
    points: toSafeNonNegNum(result.points ?? entry?.points),
    timedOut: Boolean(entry?.timedOut),
    skipped: Boolean(entry?.skipped),
    timeTakenSec
  };
}

function collectQuestionVisualTiles(question) {
  const tiles = [];
  if (Array.isArray(question?.tiles)) {
    for (const tile of question.tiles) {
      if (tile && typeof tile === 'object') tiles.push(tile);
    }
  }

  const pool = question?.pool || question?.tiers || question?.answers;
  if (pool && typeof pool === 'object') {
    for (const tierKey of [...TIER_ORDER, 'miss']) {
      const entries = Array.isArray(pool[tierKey]) ? pool[tierKey] : [];
      for (let idx = 0; idx < entries.length; idx++) {
        const item = entries[idx];
        const normalized =
          typeof item === 'object' && item !== null
            ? { id: `${tierKey}-${idx}`, rarity: tierKey, ...item }
            : { id: `${tierKey}-${idx}`, label: String(item), rarity: tierKey };
        tiles.push(normalized);
      }
    }
  }

  return tiles;
}

function buildVisualSvgLookup(question, resolveTileSvg) {
  const lookup = new Map();
  if (question?.type !== 'visual_grid_hunt') return lookup;

  const tiles = collectQuestionVisualTiles(question);
  const currentVersion = Number(question.archetypeVersion ?? 0);

  for (const tile of tiles) {
    const id = tile?.id ? String(tile.id).trim() : '';
    if (!id) continue;

    if (tile.svg && isSvgMarkup(tile.svg)) {
      lookup.set(normalizeFoundKey(tile.svg), id);
    }
    if (tile.html && isSvgMarkup(tile.html)) {
      lookup.set(normalizeFoundKey(tile.html), id);
    }

    if (tile.archetype && typeof resolveTileSvg === 'function') {
      const maxVer = Number.isInteger(currentVersion) && currentVersion >= 0 ? currentVersion : 0;
      for (let ver = 0; ver <= maxVer; ver++) {
        try {
          const generated = resolveTileSvg(tile, ver);
          if (generated && isSvgMarkup(generated)) {
            lookup.set(normalizeFoundKey(generated), id);
          }
        } catch {
          // Ignore renderer errors for legacy versions
        }
      }
    }
  }

  return lookup;
}

export function cleanupLegacyFoundAnswers(questions = [], resolveTileSvg = null) {
  const stats = loadStats();
  const questionMap = new Map(questions.map((q) => [q.id, q]));
  let dirty = false;

  for (const [qId, tiersObj] of Object.entries(stats.foundAnswers || {})) {
    if (!tiersObj || typeof tiersObj !== 'object') continue;
    const question = questionMap.get(qId);
    let tileLookup = null;

    for (const rarity of TIER_ORDER) {
      const list = tiersObj[rarity];
      if (!Array.isArray(list)) continue;

      const seen = new Set();
      const next = [];

      for (const rawItem of list) {
        const str = String(rawItem ?? '').trim();
        if (!str) {
          dirty = true;
          continue;
        }

        let canonical = str;
        if (isSvgMarkup(str) && question?.type === 'visual_grid_hunt') {
          if (tileLookup === null) {
            tileLookup = buildVisualSvgLookup(question, resolveTileSvg);
          }
          const mappedId = tileLookup.get(normalizeFoundKey(str));
          if (mappedId) {
            canonical = mappedId;
            dirty = true;
          } else if (typeof resolveTileSvg === 'function') {
            dirty = true;
            continue;
          }
        }

        const key = normalizeFoundKey(canonical);
        if (seen.has(key)) {
          dirty = true;
          continue;
        }
        seen.add(key);
        next.push(canonical);
      }

      if (next.length !== list.length || next.some((v, i) => v !== list[i])) {
        tiersObj[rarity] = next;
        dirty = true;
      }
    }
  }

  if (dirty) saveStats(stats);
  return stats;
}

export function getBestFoundTier(stats, questionId, rarityMeta = null) {
  const tiersObj = stats?.foundAnswers?.[questionId];
  if (!tiersObj || typeof tiersObj !== 'object') return null;

  for (const tier of TIER_ORDER) {
    if (Array.isArray(tiersObj[tier]) && tiersObj[tier].length > 0) {
      const label =
        rarityMeta?.[tier]?.label ||
        tier.charAt(0).toUpperCase() + tier.slice(1);
      return { rarity: tier, label };
    }
  }
  return null;
}

export function hasFoundAnswer(stats, questionId, answerDisplay, answerId = null) {
  const tiersObj = stats?.foundAnswers?.[questionId];
  if (!tiersObj || typeof tiersObj !== 'object') return false;

  const candidateKeys = new Set();
  if (answerId) {
    const cleanId = String(answerId).trim();
    if (cleanId) candidateKeys.add(normalizeFoundKey(cleanId));
  }
  if (answerDisplay) {
    const cleanDisplay = String(answerDisplay).trim();
    if (cleanDisplay) candidateKeys.add(normalizeFoundKey(cleanDisplay));
  }
  if (candidateKeys.size === 0) return false;

  for (const tier of TIER_ORDER) {
    const list = tiersObj[tier];
    if (!Array.isArray(list)) continue;
    if (list.some((item) => candidateKeys.has(normalizeFoundKey(item)))) {
      return true;
    }
  }
  return false;
}

export function recordFoundAnswer({ questionId, rarity, answerDisplay, answerId = null }) {
  const stats = loadStats();
  if (!questionId || !TIER_ORDER.includes(rarity)) {
    return { stats, isNewDiscovery: false };
  }

  const cleanId = answerId ? String(answerId).trim() : '';
  const cleanDisplay = String(answerDisplay ?? '').trim();
  const storedValue = cleanId || cleanDisplay;
  if (!storedValue) {
    return { stats, isNewDiscovery: false };
  }

  if (!stats.foundAnswers[questionId] || typeof stats.foundAnswers[questionId] !== 'object') {
    stats.foundAnswers[questionId] = {};
  }
  if (!Array.isArray(stats.foundAnswers[questionId][rarity])) {
    stats.foundAnswers[questionId][rarity] = [];
  }

  const list = stats.foundAnswers[questionId][rarity];
  const candidateKeys = new Set([normalizeFoundKey(storedValue)]);
  if (cleanDisplay) {
    candidateKeys.add(normalizeFoundKey(cleanDisplay));
  }

  const existingIdx = list.findIndex((item) => candidateKeys.has(normalizeFoundKey(item)));
  if (existingIdx !== -1) {
    if (cleanId && isSvgMarkup(list[existingIdx])) {
      list[existingIdx] = cleanId;
      saveStats(stats);
    }
    return { stats, isNewDiscovery: false };
  }

  list.push(storedValue);
  saveStats(stats);
  return { stats, isNewDiscovery: true };
}

export function recordRunStart({ day, date }) {
  const stats = loadStats();
  const record = ensureDayRecord(stats, day, date);
  record.attempts += 1;
  record.lastPlayedAt = new Date().toISOString();
  saveStats(stats);
  return { stats, attemptNumber: record.attempts };
}

async function syncLeaderboardEntry(_payload) {
  // Phase 3: POST to Cloudflare Worker /api/sync
}

export function recordRunComplete({
  day,
  date,
  score,
  mathillionsInRound = 0,
  attemptNumber,
  isToday = false,
  history = []
}) {
  const stats = loadStats();
  const record = ensureDayRecord(stats, day, date);

  const wasCompleted = Boolean(record.completed);
  const isFirstCompletion = !wasCompleted;
  const prevBest = record.bestScore;
  const isNewBest = score > 0 && (isFirstCompletion || score > prevBest);

  record.completed = true;
  record.completedRuns += 1;
  record.lastPlayedAt = new Date().toISOString();

  if (record.firstScore === null) {
    record.firstScore = score;
  }
  if (isFirstCompletion || score > prevBest || record.bestScoreAttempt === null) {
    record.bestScore = Math.max(prevBest, score);
    record.bestScoreAttempt = attemptNumber ?? record.attempts;
  }
  if (mathillionsInRound > 0) {
    record.hitMathillion = true;
    stats.mathillionCount += mathillionsInRound;
  }

  if (Array.isArray(history) && history.length > 0) {
    const normalizedItems = history.map(normalizeHistoryItem);
    const qs = stats.questionStats;

    for (const item of normalizedItems) {
      applyEntryToBucket(qs.totals, item);
      if (isFirstCompletion) {
        applyEntryToBucket(qs.firstRuns, item);
      }
      recordGroupStat(qs.byType, item.type, item, isFirstCompletion);
      recordGroupStat(qs.byStrand, item.strand, item, isFirstCompletion);
      recordGroupStat(qs.byTier, item.tier, item, isFirstCompletion);
    }

    if (isFirstCompletion) {
      record.firstRunBreakdown = normalizedItems;
      const timed = normalizedItems.filter((item) => item.timeTakenSec !== null);
      record.firstRunTimeSec = timed.length
        ? Number(timed.reduce((sum, item) => sum + item.timeTakenSec, 0).toFixed(1))
        : null;
    }
  }

  if (isToday) {
    const dayNum = toDayNumber(day);
    const lastDay = toDayNumber(stats.lastStreakDay);
    if (dayNum !== null && (lastDay === null || dayNum > lastDay)) {
      stats.currentStreak =
        lastDay !== null && lastDay === dayNum - 1
          ? (Number(stats.currentStreak) || 0) + 1
          : 1;
      stats.bestStreak = Math.max(Number(stats.bestStreak) || 0, stats.currentStreak);
      stats.lastStreakDay = dayNum;
    }
  }

  saveStats(stats);

  syncLeaderboardEntry({
    playerId: stats.playerId,
    playerName: stats.playerName,
    day: record.day,
    date: record.date,
    bestScore: record.bestScore,
    firstScore: record.firstScore,
    bestScoreAttempt: record.bestScoreAttempt,
    attempts: record.attempts,
    hitMathillion: record.hitMathillion,
    updatedAt: record.lastPlayedAt
  });

  return { stats, dayRecord: record, isNewBest };
}

/* =========================================
   6. Stats Aggregation Helpers (for Stats Page)
   ========================================= */
function formatTypeLabel(typeKey) {
  if (STAT_TYPE_LABELS[typeKey]) return STAT_TYPE_LABELS[typeKey];
  return String(typeKey || 'Other')
    .split('_')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

function summarizeBucket(bucket) {
  const b = normalizeStatBucket(bucket);
  const played = b.played;
  const hits = played - (b.rarities.miss || 0);

  const rarityPct = {};
  for (const key of STAT_RARITIES) {
    rarityPct[key] = played > 0 ? Math.round((b.rarities[key] / played) * 100) : 0;
  }

  return {
    played,
    answered: b.answered,
    skipped: b.skipped,
    timedOut: b.timedOut,
    hits,
    misses: b.rarities.miss || 0,
    totalPoints: b.totalPoints,
    avgPoints: played > 0 ? Number((b.totalPoints / played).toFixed(1)) : 0,
    accuracyPct: played > 0 ? Math.round((hits / played) * 100) : 0,
    mathillionCount: b.rarities.mathillion || 0,
    mathillionRatePct:
      played > 0 ? Number(((b.rarities.mathillion / played) * 100).toFixed(1)) : 0,
    avgTimeSec:
      b.timedCount > 0 ? Number((b.totalTimeSec / b.timedCount).toFixed(1)) : null,
    rarities: { ...b.rarities },
    rarityPct
  };
}

function summarizeGroupedStats(groupMap, labelFormatter = (k) => k) {
  return Object.entries(groupMap || {})
    .map(([key, entry]) => {
      const all = summarizeBucket(entry?.all);
      const first = summarizeBucket(entry?.first);
      return {
        key,
        label: labelFormatter(key),
        all,
        first
      };
    })
    .filter((row) => row.all.played > 0)
    .sort((a, b) => b.all.played - a.all.played || b.all.avgPoints - a.all.avgPoints);
}

function buildScoreBands(completedDays, maxRoundScore = 500) {
  const step = Math.max(50, Math.round(maxRoundScore / 5));
  const bands = [
    { label: `0–${step - 1}`, min: 0, max: step - 1, count: 0 },
    { label: `${step}–${step * 2 - 1}`, min: step, max: step * 2 - 1, count: 0 },
    { label: `${step * 2}–${step * 3 - 1}`, min: step * 2, max: step * 3 - 1, count: 0 },
    { label: `${step * 3}–${step * 4 - 1}`, min: step * 3, max: step * 4 - 1, count: 0 },
    { label: `${step * 4}–${maxRoundScore - 1}`, min: step * 4, max: maxRoundScore - 1, count: 0 },
    { label: `${maxRoundScore}`, min: maxRoundScore, max: Infinity, count: 0 }
  ];

  for (const rec of completedDays) {
    const score = toFiniteNumberOrNull(rec.firstScore);
    if (score === null) continue;
    const band = bands.find((b) => score >= b.min && score <= b.max);
    if (band) band.count += 1;
  }

  const maxCount = Math.max(0, ...bands.map((b) => b.count));
  return bands.map((b) => ({
    label: b.label,
    count: b.count,
    pct: maxCount > 0 ? Math.round((b.count / maxCount) * 100) : 0
  }));
}

function summarizeDiscoveries(foundAnswers = {}, totalQuestions = 0) {
  const byRarity = {
    mathillion: 0,
    epic: 0,
    rare: 0,
    uncommon: 0,
    common: 0
  };
  let totalFound = 0;
  let questionsTouched = 0;

  for (const tiersObj of Object.values(foundAnswers || {})) {
    if (!tiersObj || typeof tiersObj !== 'object') continue;
    let qCount = 0;
    for (const tierKey of TIER_ORDER) {
      const list = Array.isArray(tiersObj[tierKey]) ? tiersObj[tierKey] : [];
      byRarity[tierKey] += list.length;
      qCount += list.length;
    }
    if (qCount > 0) {
      questionsTouched += 1;
      totalFound += qCount;
    }
  }

  return {
    totalFound,
    byRarity,
    questionsTouched,
    totalQuestions
  };
}

export function getStatsSummary(
  statsInput = null,
  { latestDayNumber = null, maxRoundScore = 500, questions = [] } = {}
) {
  const stats = statsInput || loadStats();
  const allDays = Object.values(stats.days || {});
  const completedDays = allDays
    .filter((d) => d && d.completed)
    .sort((a, b) => (Number(b.day) || 0) - (Number(a.day) || 0));

  const daysCompleted = completedDays.length;
  const totalCompletedRuns = allDays.reduce(
    (sum, d) => sum + toSafeNonNegInt(d?.completedRuns),
    0
  );
  const totalAttempts = allDays.reduce(
    (sum, d) => sum + toSafeNonNegInt(d?.attempts),
    0
  );

  const firstScores = completedDays
    .map((d) => toFiniteNumberOrNull(d.firstScore))
    .filter((v) => v !== null);
  const bestScores = completedDays
    .map((d) => toFiniteNumberOrNull(d.bestScore))
    .filter((v) => v !== null);

  const avgFirstScore = firstScores.length
    ? Math.round(firstScores.reduce((s, v) => s + v, 0) / firstScores.length)
    : null;
  const avgBestScore = bestScores.length
    ? Math.round(bestScores.reduce((s, v) => s + v, 0) / bestScores.length)
    : null;

  let bestDayScore = null;
  let bestDayNumber = null;
  for (const d of completedDays) {
    const score = toFiniteNumberOrNull(d.bestScore);
    if (score !== null && (bestDayScore === null || score > bestDayScore)) {
      bestDayScore = score;
      bestDayNumber = d.day;
    }
  }

  const daysWithMathillion = completedDays.filter((d) => d.hitMathillion).length;
  const currentStreak =
    latestDayNumber !== null
      ? getDisplayStreak(stats, latestDayNumber)
      : toSafeNonNegInt(stats.currentStreak);

  const qs = normalizeQuestionStats(stats.questionStats);
  const allQ = summarizeBucket(qs.totals);
  const firstQ = summarizeBucket(qs.firstRuns);

  return {
    identity: {
      playerId: stats.playerId,
      playerName: stats.playerName,
      authMode: stats.authMode || 'guest',
      isLoggedIn: stats.authMode === 'account' && Boolean(stats.sessionToken),
      lastSyncedAt: stats.lastSyncedAt || null
    },
    overview: {
      currentStreak,
      bestStreak: toSafeNonNegInt(stats.bestStreak),
      daysCompleted,
      totalCompletedRuns,
      totalAttempts,
      totalMathillions: toSafeNonNegInt(stats.mathillionCount),
      daysWithMathillion,
      avgFirstScore,
      avgBestScore,
      bestDayScore,
      bestDayNumber,
      avgQuestionTimeSec: allQ.avgTimeSec,
      maxRoundScore
    },
    questions: {
      all: allQ,
      first: firstQ
    },
    byType: summarizeGroupedStats(qs.byType, formatTypeLabel),
    byStrand: summarizeGroupedStats(qs.byStrand),
    byTier: summarizeGroupedStats(qs.byTier),
    discoveries: summarizeDiscoveries(stats.foundAnswers, questions.length),
    scoreBands: buildScoreBands(completedDays, maxRoundScore),
    recentDays: completedDays
  };
}