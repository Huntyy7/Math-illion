/**
 * Obsurd Scoring, Spell-Check, Equation & Expression Evaluator
 * & Number Rack Exact Rational Engine.
 * Pure ES module with no browser APIs, so a server can re-check answers with it.
 * Player stats and saving live in stats.js.
 */

import { REAL_WORDS } from './realWords.js';
import { checkChallenge, isTackedOn } from './challenge.js';
import { CHECKLIST_RANKS, checkChecklist, getRulesMet, readChecklist } from './checklist.js';
import { explainGaps, readGaps } from './fillGaps.js';

export const TIER_ORDER = ['mathillion', 'epic', 'rare', 'uncommon', 'common'];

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

function normalizeInput(raw, inputMode, answerFormat = '') {
  const str = String(raw ?? '').trim();
  if (answerFormat === 'unit') return normalizeUnit(str);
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
      .trim()
      .replace(/^\+/, '')
      // Commas and spaces only count as thousands separators: 1,000 but not 1,2,7
      .replace(/^-?\d{1,3}(?:[\s,]\d{3})+(?!\d)/, (run) => run.replace(/[\s,]/g, ''))
      // A full stop typed at the end of a whole number is harmless
      .replace(/^(-?\d+)\.$/, '$1');
    if (/^-?\d+(?:\.\d+)?$/.test(cleaned)) {
      const num = Number(cleaned);
      return Object.is(num, -0) ? '0' : String(num);
    }
    // Not a number: keep the punctuation, so .127 and 1.2.7 can never turn into 127
    return cleaned.toLowerCase();
  }
  return normalizeText(str);
}

/** One way of writing a unit, so g/cm3, g/cm^3 and gcm⁻³ all match g/cm³. */
function normalizeUnit(raw) {
  return replaceSuperscripts(raw)
    .toLowerCase()
    .replace(/[−–—]/g, '-')
    .replace(/[\s^().·]/g, '')
    .replace(/^([a-zµ°£]+?)(km|cm|mm|m|kg|g|ml|l|min|s|h)-([1-3])$/, (_, top, unit, power) =>
      `${top}/${unit}${power === '1' ? '' : power}`
    );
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
    singleWord: /\b(?:single[\s-](?:maths\s+)?word|one[\s-]word)\b/i.test(prompt),
    // "between FACTOR and GRAPH in the dictionary"
    between: prompt.match(/\bbetween\s+([A-Z]+)\s+and\s+([A-Z]+)\s+in\s+the\s+dictionary\b/)?.slice(1) ?? null,
    tripleLetter: /\bsame\s+letter\s+three\s+or\s+more\s+times\b/i.test(prompt),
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

  if (cfg.between) {
    const [after, before] = cfg.between;
    if (letters <= after.toLowerCase() || letters >= before.toLowerCase()) {
      return {
        valid: false,
        reason: 'outside_range',
        feedback: `Your answer must come between ${after} and ${before} in the dictionary.`
      };
    }
  }

  if (cfg.tripleLetter && !/(.).*\1.*\1/.test(letters)) {
    return {
      valid: false,
      reason: 'missing_triple_letter',
      feedback: 'Your answer must use the same letter three or more times.'
    };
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

export function isSvgMarkup(value) {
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

/** Edits needed to turn a into b. Two swapped neighbouring letters count as one. */
export function editDistance(a, b) {
  let prev2 = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        curr[j] = Math.min(curr[j], prev2[j - 2] + 1);
      }
    }
    prev2 = prev;
    prev = curr;
  }
  return prev[b.length];
}

export function getMaxEditDistance(len) {
  if (len < 4) return 0;
  return len <= 7 ? 1 : 2;
}

const isRealWord = (word) => REAL_WORDS.has(word) || /^\d+$/.test(word);

/** Edits between a mistyped answer and a listed one, or Infinity if it isn't an obvious typo. */
function typoDistance(input, answer) {
  const typed = input.split(' ');
  const wanted = answer.split(' ');

  if (typed.length !== wanted.length) {
    const a = typed.join('');
    const b = wanted.join('');
    if (Math.min(a.length, b.length) < 8 || Math.abs(a.length - b.length) > 1) return Infinity;
    const dist = editDistance(a, b);
    return dist <= 1 ? dist : Infinity;
  }

  let total = 0;
  for (let i = 0; i < typed.length; i++) {
    if (typed[i] === wanted[i]) continue;
    // A correctly spelled word is a different answer, not a typo
    if (isRealWord(typed[i])) return Infinity;
    const maxDist = getMaxEditDistance(Math.max(typed[i].length, wanted[i].length));
    if (Math.abs(typed[i].length - wanted[i].length) > maxDist) return Infinity;
    const dist = editDistance(typed[i], wanted[i]);
    if (dist > maxDist) return Infinity;
    total += dist;
  }
  return total <= 2 ? total : Infinity;
}

/** "Did you mean…?" only catches obvious spelling mistakes, so it never hands out an answer. */
function findSpellingSuggestion(question, normInput) {
  if (question.type === 'letter_rack' || question.inputMode !== 'text') return null;
  // A slash means a unit such as mi/s, not a misspelt word
  if (normInput.length < 4 || normInput.includes('/') || normInput.split(' ').every(isRealWord)) return null;

  let best = null;
  let bestDist = Infinity;
  // Lowest tier first, so a tie never points to the better answer
  for (const { tier, display, norm } of lowestTierFirst(listAnswers(question))) {
    const dist = Math.min(
      typoDistance(normInput, norm),
      // "circels" is a typo of "circle" too
      /[^s]s$/.test(normInput) ? typoDistance(normInput.slice(0, -1), norm) : Infinity
    );
    // The top answer needs to be all but right before it is named
    if (tier === 'mathillion' && norm.length < 12 && dist > 1) continue;
    if (dist < bestDist) {
      bestDist = dist;
      best = display;
    }
  }
  return best;
}

const lowestTierFirst = (answers) =>
  [...answers].sort((a, b) => TIER_ORDER.indexOf(b.tier) - TIER_ORDER.indexOf(a.tier));

const answerLists = new WeakMap();

/** Every accepted answer and alias, best tier first. */
function listAnswers(question) {
  if (answerLists.has(question)) return answerLists.get(question);
  const answers = [];
  const tierOf = new Map();
  for (const tier of TIER_ORDER) {
    for (const answer of question.tiers?.[tier] || []) {
      tierOf.set(answer, tier);
      answers.push({ tier, display: answer, norm: normalizeInput(answer, question.inputMode, question.answerFormat) });
    }
  }
  // An alias gives a rarity, or names the answer it's another way of writing
  const aliases = Object.entries(question.aliases || {}).map(([alias, entry]) => {
    const target = TIER_ORDER.includes(entry) ? null : entry;
    const name = target ?? alias;
    const isListed = tierOf.has(name) || question.inputMode !== 'text';
    return {
      tier: target ? tierOf.get(target) ?? question.aliases[target] : entry,
      display: isListed ? name : name.charAt(0).toUpperCase() + name.slice(1),
      norm: normalizeInput(alias, question.inputMode, question.answerFormat)
    };
  });
  const list = [...answers, ...aliases].sort(
    (a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier)
  );
  answerLists.set(question, list);
  return list;
}

/** The word itself plus its possible singular forms. */
function singularForms(word) {
  const forms = [word];
  if (/[^aeiou]ies$/.test(word)) forms.push(word.replace(/ies$/, 'y'));
  if (/(?:s|x|z|ch|sh)es$/.test(word)) forms.push(word.replace(/es$/, ''));
  if (/ices$/.test(word)) forms.push(word.replace(/ices$/, 'ex'), word.replace(/ices$/, 'ix'));
  if (/hedra$/.test(word)) forms.push(word.replace(/a$/, 'on'));
  if (word.length > 3 && /[^su]s$/.test(word) && !/(?:is|as|os)$/.test(word)) {
    forms.push(word.slice(0, -1));
  }
  // Plurals of words ending in a or o, such as areas and ratios
  if (word.length > 4 && /[ao]s$/.test(word)) forms.push(word.slice(0, -1));
  return forms;
}

function samePlural(a, b) {
  return a === b || singularForms(a).includes(b) || singularForms(b).includes(a);
}

/** True if two answers differ only by a plural or by spacing, e.g. "pie charts" or "piechart". */
function sameApartFromForm(input, answer) {
  if (input.replace(/ /g, '') === answer.replace(/ /g, '')) return true;
  const a = input.split(' ');
  const b = answer.split(' ');
  if (a.length !== b.length) return false;
  const last = a.length - 1;
  // "lines of symmetry" puts its plural on the first word
  const pluralFirst = last > 0 && /^(?:of|in|on|at|around|to|from|per)$/.test(a[1]);
  return a.every(
    (word, i) =>
      word === b[i] || ((i === last || (i === 0 && pluralFirst)) && samePlural(word, b[i]))
  );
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

  // Cancel only literal opposite pairs (e.g. +5 − 5), preserving constructed sums (e.g. +(2 + 5) − 7)
  let changed = true;
  while (changed && list.length >= 2) {
    changed = false;
    for (let i = 0; i < list.length && !changed; i++) {
      for (let j = i + 1; j < list.length && !changed; j++) {
        if (
          list[i].node.type === 'num' &&
          list[j].node.type === 'num' &&
          ratIsZero(ratAdd(list[i].signedVal, list[j].signedVal))
        ) {
          list.splice(j, 1);
          list.splice(i, 1);
          removed = true;
          changed = true;
        }
      }
    }
  }

  return { terms: list, removed };
}

function stripNumberRackPadding(node) {
  if (!node) return { node, hadPadding: false };

  if (node.type === 'num') {
    return { node, hadPadding: false };
  }

  if (node.type === 'unary') {
    const inner = stripNumberRackPadding(node.arg);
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

    // Drop literal zero terms (including collapsed literal opposites like 9 − 9),
    // while preserving constructed zero expressions like (9 − 7 − 2) or (9 − (7 + 2))
    const nonZero = cleaned.filter((t) => !(t.node.type === 'num' && ratIsZero(t.val)));
    let working = cleaned;
    if (nonZero.length > 0 && nonZero.length < cleaned.length) {
      working = nonZero;
      hadPadding = true;
      nodeModified = true;
    }

    // Cancel literal opposite pairs (e.g. +5 − 5)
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

    const numItems = cleanNum.map((n) => ({ node: n, val: evalNumberRackAst(n).value }));
    const denItems = cleanDen.map((n) => ({ node: n, val: evalNumberRackAst(n).value }));

    if (numItems.some((f) => !f.val) || denItems.some((f) => !f.val)) {
      return { node, hadPadding };
    }

    // Anything multiplied by literal 0 collapses to that 0 factor
    const zeroItem = numItems.find((f) => f.node.type === 'num' && ratIsZero(f.val));
    if (zeroItem && numItems.length + denItems.length > 1) {
      return { node: zeroItem.node, hadPadding: true };
    }

    // Drop literal unit factors (× 1, ÷ 1) while keeping at least one factor.
    // Compound expressions that evaluate to 1 (e.g. (9 − 4) ÷ 5) are preserved.
    let keptNum = numItems.filter((f) => !(f.node.type === 'num' && ratIsOne(f.val)));
    let keptDen = denItems.filter((f) => !(f.node.type === 'num' && ratIsOne(f.val)));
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

    // Strip literal x^1 -> x, 1^k -> 1, and 0^k (k > 0) -> 0
    // Preserve constructed bases/exponents like (4 − 3)^7 and x^(7 − 6)
    if (r.node.type === 'num' && expVal && ratIsOne(expVal)) {
      return { node: l.node, hadPadding: true };
    }
    if (l.node.type === 'num' && baseVal && ratIsOne(baseVal)) {
      return { node: l.node, hadPadding: true };
    }
    if (l.node.type === 'num' && baseVal && ratIsZero(baseVal) && expVal && expVal.num > 0n) {
      return { node: l.node, hadPadding: true };
    }

    return {
      node: { type: 'bin', op: '^', left: l.node, right: r.node },
      hadPadding
    };
  }

  return { node, hadPadding: false };
}

/**
 * Pulls minus signs out of an expression so only real operations are left to count:
 * −(−(4 × 9)) and −4 × −9 become 4 × 9, 9 − (−4) becomes 9 + 4, and −3 + 9 becomes 9 − 3.
 * Returns the overall sign and a node of the same size.
 */
function splitNrSign(node) {
  if (node.type === 'num') return { sign: 1, node };
  if (node.type === 'unary') {
    const inner = splitNrSign(node.arg);
    return { sign: -inner.sign, node: inner.node };
  }

  if (node.op === '+' || node.op === '−') {
    const terms = flattenNrAdditiveTop(node).map((t) => {
      const inner = splitNrSign(t.node);
      return { sign: t.sign * inner.sign, node: inner.node };
    });
    const plus = terms.filter((t) => t.sign === 1);
    const minus = terms.filter((t) => t.sign === -1);
    if (!plus.length) {
      return { sign: -1, node: buildNrAdditive(minus.map((t) => ({ ...t, sign: 1 }))) };
    }
    return { sign: 1, node: buildNrAdditive([...plus, ...minus]) };
  }

  const left = splitNrSign(node.left);
  const right = splitNrSign(node.right);
  if (node.op === '×' || node.op === '÷') {
    return {
      sign: left.sign * right.sign,
      node: { ...node, left: left.node, right: right.node }
    };
  }

  // Powers: an odd power keeps the sign of its base, an even power loses it
  const exp = evalNumberRackAst(node.right).value;
  const isOddPower = Boolean(exp && exp.num % 2n !== 0n);
  return {
    sign: left.sign === -1 && isOddPower ? -1 : 1,
    node: {
      ...node,
      left: left.node,
      right: right.sign === -1 ? { type: 'unary', op: '−', arg: right.node } : right.node
    }
  };
}

function collectNrOps(node, out = new Set()) {
  if (!node) return out;
  if (node.type === 'unary') {
    collectNrOps(node.arg, out);
  } else if (node.type === 'bin') {
    out.add(node.op);
    collectNrOps(node.left, out);
    collectNrOps(node.right, out);
  }
  return out;
}

function nrAstHasIntermediateFraction(node, isRoot = true) {
  if (!node || node.type === 'num') return false;

  if (!isRoot) {
    const evaluated = evalNumberRackAst(node);
    if (evaluated.value && evaluated.value.den > 1n) {
      return true;
    }
  }

  if (node.type === 'unary') {
    return nrAstHasIntermediateFraction(node.arg, false);
  }
  if (node.type === 'bin') {
    return (
      nrAstHasIntermediateFraction(node.left, false) ||
      nrAstHasIntermediateFraction(node.right, false)
    );
  }
  return false;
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
  const cleanOpSet = collectNrOps(splitNrSign(cleanAst).node);
  const activeOps = checklistOps.filter((op) => cleanOpSet.has(op));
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
      feedback: question.mathillionNote || 'Absolutely Obsurd!',
      display
    };
  }

  const allowedOps =
    Array.isArray(question.operators) && question.operators.length
      ? question.operators.map(normalizeNrOpSymbol)
      : NUMBER_RACK_DEFAULT_OPS;
  const checklistOps = NUMBER_RACK_BINARY_OPS.filter((op) => allowedOps.includes(op));
  const unsignedAst = splitNrSign(cleanAst).node;
  const cleanOpSet = collectNrOps(unsignedAst);
  const activeOps = checklistOps.filter((op) => cleanOpSet.has(op));

  const opCount = activeOps.length;
  const hasPower = activeOps.includes('^');
  const hasIntermediateFraction = nrAstHasIntermediateFraction(unsignedAst);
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
          ? 'All 5 operations (+ − × ÷ xʸ) — Absolutely Obsurd!'
          : `All ${totalAvailableOps} operations combined — Absolutely Obsurd!`),
      display
    };
  }

  // Base ladder: 1 op -> Common (0), 2 -> Uncommon (1), 3 -> Rare (2), 4 -> Epic (3)
  // Power Boost & Intermediate Fraction Boost each bump +1 tier (up to Epic)
  let rank = Math.min(3, opCount - 1);
  if (hasPower) {
    rank = Math.min(3, rank + 1);
  }
  if (hasIntermediateFraction) {
    rank = Math.min(3, rank + 1);
  }

  const rarity = NUMBER_RACK_RANK_TO_TIER[rank] || 'common';
  const boostLabel =
    hasPower && hasIntermediateFraction
      ? 'Power & Intermediate Fraction Boost'
      : hasPower
        ? 'Power Boost'
        : hasIntermediateFraction
          ? 'Intermediate Fraction Boost'
          : '';

  let feedback = 'Single-operation expression.';

  if (rarity === 'epic') {
    feedback = boostLabel
      ? `Multi-operation expression with a ${boostLabel}.`
      : 'All 4 arithmetic operations combined.';
  } else if (rarity === 'rare') {
    feedback = boostLabel
      ? `Operations combined with a ${boostLabel}.`
      : 'Three distinct operations combined.';
  } else if (rarity === 'uncommon') {
    feedback = boostLabel
      ? `${boostLabel} applied.`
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
// 22! is the largest factorial a JavaScript number holds exactly
const MAX_FACTORIAL = 22;

function factorial(n) {
  // Forgive floating-point noise, e.g. (6 × sin(30))! where 6 × sin(30) is 2.9999999999999996
  const whole = Math.round(n);
  if (!(Math.abs(n - whole) < 1e-9) || whole < 0 || whole > MAX_FACTORIAL) return NaN;
  let acc = 1;
  for (let i = 2; i <= whole; i++) acc *= i;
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
      tokens.push({ type: 'num', value: val, text: numStr });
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

// Keeps the digits as typed, so long decimals are not rounded before the exact check
function negateNum(node) {
  const text = node.text && (node.text.startsWith('-') ? node.text.slice(1) : `-${node.text}`);
  return { type: 'num', value: -node.value, text };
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
      if (arg.type === 'num') return negateNum(arg);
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
      if (arg.type === 'num') return negateNum(arg);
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

    if (tok.type === 'num') { eat(); return { type: 'num', value: tok.value, text: tok.text }; }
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

      const rad = ((arg % 360) * Math.PI) / 180;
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

/* -----------------------------------------
   Exact equality
   Answers are compared with exact fractions where possible. Otherwise they must agree
   to within the rounding error of the calculation itself, not a fixed tolerance.
   ----------------------------------------- */
const IRRATIONAL = 'irrational';
const MAX_EXACT_BITS = 20000;

function bigBits(n) {
  return bigAbs(n).toString(16).length * 4;
}

function ratFromText(text) {
  const match = String(text).match(/^(-?)(\d*)\.?(\d*)$/);
  if (!match || !(match[2] || match[3])) return null;
  const num = BigInt(`${match[2]}${match[3]}`);
  return makeRational(match[1] ? -num : num, 10n ** BigInt(match[3].length));
}

function exactPower(base, exp) {
  if (exp === IRRATIONAL) return null;
  if (base === IRRATIONAL) {
    if (exp.num === 0n) return makeRational(1n);
    return exp.den === 1n && bigAbs(exp.num) === 1n ? IRRATIONAL : null;
  }
  if (base.num === 0n) return exp.num > 0n ? base : null;
  if (exp.den > 1n) {
    if (base.num < 0n && exp.den % 2n === 0n) return null;
    // A fraction in lowest terms has a rational qth root only if its top and bottom both do
    const root = (n) => {
      if (n === 1n) return 1n;
      return exp.den > BigInt(bigBits(n)) ? null : exactNthRoot(n, exp.den);
    };
    const num = root(bigAbs(base.num));
    const den = root(base.den);
    if (num === null || den === null) return IRRATIONAL;
    base = { num: base.num < 0n ? -num : num, den };
  }
  const power = bigAbs(exp.num);
  if (bigAbs(base.num) === 1n && base.den === 1n) {
    return power % 2n === 0n ? makeRational(1n) : base;
  }
  if (power * BigInt(Math.max(bigBits(base.num), bigBits(base.den))) > MAX_EXACT_BITS) return null;
  const num = base.num ** power;
  const den = base.den ** power;
  return exp.num < 0n ? makeRational(den, num) : makeRational(num, den);
}

function exactFunction(name, arg) {
  if (name === 'sqrt') return exactPower(arg, makeRational(1n, 2n));
  if (name === 'cbrt') return exactPower(arg, makeRational(1n, 3n));
  if (arg === IRRATIONAL) return name === 'abs' ? IRRATIONAL : null;
  if (name === 'abs') return { num: bigAbs(arg.num), den: arg.den };

  if (LOG_FUNCS.has(name)) {
    if (arg.num <= 0n) return null;
    if (ratIsOne(arg)) return makeRational(0n);
    if (name === 'ln') return IRRATIONAL;
    const isWhole = arg.den === 1n;
    const digits = (isWhole ? arg.num : arg.den).toString();
    if ((!isWhole && arg.num !== 1n) || !/^10+$/.test(digits)) return IRRATIONAL;
    const power = BigInt(digits.length - 1);
    return makeRational(isWhole ? power : -power);
  }

  // The only rational values of sin and cos at rational degrees are 0, ±1/2 and ±1; for tan, 0 and ±1
  if (arg.den !== 1n) return IRRATIONAL;
  const deg = Number(((arg.num % 360n) + 360n) % 360n);
  if (name === 'tan') {
    if (deg % 180 === 90) return null;
    if (deg % 45 !== 0) return IRRATIONAL;
    return makeRational(deg % 180 === 0 ? 0n : deg % 180 === 45 ? 1n : -1n);
  }
  const halves = { 0: 0n, 30: 1n, 90: 2n, 150: 1n, 180: 0n, 210: -1n, 270: -2n, 330: -1n };
  const value = halves[name === 'cos' ? (deg + 90) % 360 : deg];
  return value === undefined ? IRRATIONAL : makeRational(value, 2n);
}

/** Exact value as a fraction, IRRATIONAL if it provably is, or null if this cannot tell. */
function evalExact(node, x) {
  switch (node.type) {
    case 'num':
      if (node.value === Math.PI || node.value === Math.E) return IRRATIONAL;
      if (-node.value === Math.PI || -node.value === Math.E) return IRRATIONAL;
      return ratFromText(node.text ?? node.value);
    case 'var':
      return x;
    case 'unary': {
      const arg = evalExact(node.arg, x);
      return arg && arg !== IRRATIONAL ? ratNeg(arg) : arg;
    }
    case 'postfix': {
      const arg = evalExact(node.arg, x);
      if (!arg || arg === IRRATIONAL || arg.den !== 1n) return null;
      if (arg.num < 0n || arg.num > BigInt(MAX_FACTORIAL)) return null;
      let acc = 1n;
      for (let i = 2n; i <= arg.num; i++) acc *= i;
      return makeRational(acc);
    }
    case 'func': {
      const arg = evalExact(node.arg, x);
      return arg && exactFunction(node.name, arg);
    }
    case 'bin': {
      const l = evalExact(node.left, x);
      const r = evalExact(node.right, x);
      if (!l || !r) return null;
      if (node.op === '^') return exactPower(l, r);
      if (l === IRRATIONAL && r === IRRATIONAL) return null;
      if (l === IRRATIONAL || r === IRRATIONAL) {
        if (node.op === '+' || node.op === '-') return IRRATIONAL;
        const fraction = l === IRRATIONAL ? r : l;
        if (!ratIsZero(fraction)) return IRRATIONAL;
        return node.op === '/' && r === fraction ? null : fraction;
      }
      if (node.op === '+') return ratAdd(l, r);
      if (node.op === '-') return ratSub(l, r);
      return node.op === '*' ? ratMul(l, r) : ratDiv(l, r);
    }
    default:
      return null;
  }
}

/**
 * Evaluates a node with a bound `e` on its rounding error. `lossy` marks a real but
 * tiny quantity that rounding swallowed, e.g. 1 + 2^(x−99), so it cannot pass as equal.
 */
function evalWithError(node, x) {
  const u = Number.EPSILON;
  const isReal = (n) => Math.abs(n.v) > 8 * n.e;
  switch (node.type) {
    case 'num':
      return { v: node.value, e: Number.isSafeInteger(node.value) ? 0 : u * Math.abs(node.value), lossy: false };
    case 'var':
      return { v: x, e: Number.isSafeInteger(x) ? 0 : u * Math.abs(x), lossy: false };
    case 'unary': {
      const a = evalWithError(node.arg, x);
      return { ...a, v: -a.v };
    }
    case 'postfix': {
      const a = evalWithError(node.arg, x);
      const isWhole = Math.abs(a.v - Math.round(a.v)) <= 8 * a.e;
      return { v: isWhole ? factorial(a.v) : NaN, e: 0, lossy: a.lossy };
    }
    case 'func': {
      const a = evalWithError(node.arg, x);
      const v = evalAst({ ...node, arg: { type: 'num', value: a.v } }, x);
      if (node.name === 'abs') return { ...a, v };
      if (node.name === 'sqrt') {
        return { v, e: (a.v > a.e ? a.e / (2 * v) : Math.sqrt(a.e)) + u * v, lossy: a.lossy };
      }
      if (node.name === 'cbrt') {
        const spread = Math.abs(a.v) > a.e ? a.e / (3 * v * v) : Math.cbrt(a.e);
        return { v, e: spread + u * Math.abs(v), lossy: a.lossy };
      }
      if (LOG_FUNCS.has(node.name)) {
        return { v, e: a.e / Math.abs(a.v) + 2 * u * Math.abs(v), lossy: a.lossy };
      }
      const angleError = ((a.e + 4 * u * Math.abs(a.v % 360)) * Math.PI) / 180;
      if (node.name === 'tan') return { v, e: angleError * (1 + v * v) + u * Math.abs(v), lossy: a.lossy };
      // Near ±1, a tiny change in angle disappears completely
      const other = evalAst(
        { type: 'func', name: node.name === 'sin' ? 'cos' : 'sin', arg: { type: 'num', value: a.v } },
        x
      );
      const swallowed = Math.abs(other) > 8 * angleError && Math.abs(other) < 1e-6;
      return { v, e: angleError + u * Math.abs(v), lossy: a.lossy || swallowed };
    }
    case 'bin': {
      const a = evalWithError(node.left, x);
      const b = evalWithError(node.right, x);
      const absA = Math.abs(a.v);
      const absB = Math.abs(b.v);
      // A product, quotient or power of non-zero values can only be 0 by being too small to store
      const vanished = (v) => v === 0 && absA > 0 && absB > 0;
      const lossy = a.lossy || b.lossy;
      if (node.op === '+' || node.op === '-') {
        const v = node.op === '+' ? a.v + b.v : a.v - b.v;
        const small = absA < absB ? a : b;
        const swallowed = isReal(small) && Math.min(absA, absB) < 1e-13 * Math.max(absA, absB);
        return { v, e: a.e + b.e + u * Math.abs(v), lossy: lossy || swallowed };
      }
      if (node.op === '*') {
        const v = a.v * b.v;
        return { v, e: absA * b.e + absB * a.e + u * Math.abs(v), lossy: lossy || vanished(v) };
      }
      if (node.op === '/') {
        const v = a.v / b.v;
        return {
          v,
          e: (a.e + Math.abs(v) * b.e) / absB + u * Math.abs(v),
          lossy: lossy || vanished(v)
        };
      }
      const v = evalRealPower(a.v, b.v);
      if (a.v === 0) return { v, e: a.e, lossy };
      const logA = Math.abs(Math.log(absA));
      const relError = (absB * a.e) / absA + logA * b.e;
      const change = absB * logA;
      const swallowed = change > 8 * (relError + u * change) && change < 1e-12;
      return { v, e: Math.abs(v) * (relError + 4 * u), lossy: lossy || swallowed || vanished(v) };
    }
    default:
      return { v: NaN, e: 0, lossy: false };
  }
}

function areEqualAt(lhs, rhs, xVal) {
  const x = ratFromText(xVal);
  const l = evalExact(lhs, x);
  const r = l && evalExact(rhs, x);
  if (l && r && !(l === IRRATIONAL && r === IRRATIONAL)) {
    return l !== IRRATIONAL && r !== IRRATIONAL && ratEqual(l, r);
  }

  const a = evalWithError(lhs, xVal);
  const b = evalWithError(rhs, xVal);
  if (a.lossy || b.lossy) return false;
  const error = 8 * (a.e + b.e);
  if (!(error <= 1e-6 * Math.max(1, Math.abs(a.v)))) return false;
  return Math.abs(a.v - b.v) <= error;
}

function hasTooLargeFactorial(node, xVal) {
  return astMatches(node, (n) => n.type === 'postfix' && evalAst(n.arg, xVal) > MAX_FACTORIAL);
}

function unevaluableFeedback(kind, xVal, ...nodes) {
  if (nodes.some((n) => hasTooLargeFactorial(n, xVal))) {
    return `Factorials above ${MAX_FACTORIAL}! are too large to use.`;
  }
  return `Could not evaluate that ${kind} — check brackets and operators.`;
}

/* -----------------------------------------
   Hidden padding: parts that never change the answer
   ----------------------------------------- */
const PADDING_PROBES = [-4.3, -1.7, 0.7, 2.3, 4.1, 8.9, 1, 3, 6, 12, 20];

function isAlways(node, expected) {
  if (!nodeHasVar(node)) return false;
  const vals = PADDING_PROBES.map((x) => evalWithError(node, x)).filter(
    (r) => Number.isFinite(r.v) && Number.isFinite(r.e)
  );
  return (
    vals.length >= 3 &&
    vals.every((r) => !r.lossy && r.e < 1e-6 && Math.abs(r.v - expected) <= 8 * r.e)
  );
}

/** How much credit a node could earn. Padding drops the fanciest option, so 6 + 3! − 6 keeps the 6. */
function nodeWeight(node) {
  return countAstOps(node) + 2 * detectActiveConcepts([node]).length;
}

/** Repeatedly removes the fanciest pair (one from each list) that `matches`. */
function cancelPairs(listA, listB, matches) {
  let removed = false;
  for (;;) {
    let best = null;
    listA.forEach((a, i) => {
      listB.forEach((b, j) => {
        if ((listA === listB && i >= j) || !matches(a, b)) return;
        const weight = nodeWeight(a.node) + nodeWeight(b.node);
        if (!best || weight > best.weight) best = { i, j, weight };
      });
    });
    if (!best) return removed;
    listB.splice(best.j, 1);
    listA.splice(best.i, 1);
    removed = true;
  }
}

/**
 * Removes a proper subset of concept terms that always adds to 0 (or factors that always
 * multiply to 1) whatever x is, e.g. + 2^(x+1) − 2^x − 2^x.
 */
function dropNeutralSubset(items, identity) {
  let list = items;
  while (list.length >= 3 && list.length <= 10 && list.some((t) => nodeHasVar(t.node))) {
    const vals = list.map((t) => PADDING_PROBES.map((x) => evalWithError(t.node, x)));
    const hasVar = list.map((t) => nodeHasVar(t.node));
    const weights = list.map((t) => nodeWeight(t.node));
    let best = null;
    for (let mask = 1; mask < (1 << list.length) - 1; mask++) {
      const picked = list.map((_, i) => i).filter((i) => mask & (1 << i));
      if (picked.length < 2 || !picked.some((i) => hasVar[i])) continue;
      const weight = picked.reduce((sum, i) => sum + weights[i], 0);
      if (best && weight <= best.weight) continue;
      let checked = 0;
      const isNeutral = PADDING_PROBES.every((_, p) => {
        const parts = picked.map((i) => vals[i][p]);
        if (!parts.every((r) => Number.isFinite(r.v) && Number.isFinite(r.e))) return true;
        checked++;
        if (identity === 1) {
          const product = parts.reduce((acc, r, k) => acc * r.v ** list[picked[k]].side, 1);
          return Math.abs(product - 1) < 1e-11;
        }
        const sum = parts.reduce((acc, r, k) => acc + list[picked[k]].sign * r.v, 0);
        const error = parts.reduce((acc, r) => acc + r.e + Number.EPSILON * Math.abs(r.v), 0);
        return Math.abs(sum) <= 8 * error;
      });
      if (!isNeutral || checked < 3) continue;
      if (!detectActiveConcepts(picked.map((i) => list[i].node)).length) continue;
      best = { mask, weight };
    }
    if (!best) break;
    list = list.filter((_, i) => !(best.mask & (1 << i)));
  }
  return list;
}

/**
 * Removes parts that vanish at the question's x, e.g. (x − 3) × sin(x) × 2^x when x = 3.
 * In a product that is 0, the other concept factors do nothing. A concept term worth 0 is
 * dropped too if x still appears elsewhere. Equations may keep one zero power or root term,
 * because x + (x − 5)² = 5 is a real quadratic.
 */
function dropZeroPaddingAt(node, xVal, { isEquation = false, xElsewhere = false } = {}) {
  const isZero = (n) => {
    const { v, e } = evalWithError(n, xVal);
    return Number.isFinite(v) && Math.abs(v) <= 8 * e;
  };
  const concepts = (n) => detectActiveConcepts([n]);

  function walk(n, elsewhere = false) {
    if (!nodeHasVar(n) || n.type === 'var') return { node: n, padded: false };
    if (n.type !== 'bin') return { node: { ...n, arg: walk(n.arg).node }, padded: false };

    if (n.op === '+' || n.op === '-') {
      let terms = flattenAdditive(n).map((t) => ({ sign: t.sign, ...walk(t.node) }));
      for (;;) {
        const zeroTerms = terms.filter(
          (t) => nodeHasVar(t.node) && isZero(t.node) && (t.padded || concepts(t.node).length)
        );
        const droppable = zeroTerms
          .filter((t) => {
            if (!isEquation || t.padded || zeroTerms.length > 1) return true;
            return concepts(t.node).some((c) => c !== 'Powers & Roots' && c !== 'Algebraic Fractions');
          })
          .filter((t) => elsewhere || terms.some((o) => o !== t && nodeHasVar(o.node)))
          .sort((a, b) => nodeWeight(b.node) - nodeWeight(a.node));
        if (!droppable.length) break;
        terms = terms.filter((t) => t !== droppable[0]);
      }
      return { node: buildAdditiveAst(terms), padded: false };
    }

    if (n.op === '*' || n.op === '/') {
      const { num, den } = flattenMultiplicative(n);
      const top = num.map((f) => walk(f).node);
      const bottom = den.map((f) => walk(f).node);
      const zero = top
        .filter((f) => nodeHasVar(f) && isZero(f))
        .sort((a, b) => nodeWeight(a) - nodeWeight(b))[0];
      const keep = (f) => f === zero || !concepts(f).length;
      if (!zero || (top.every(keep) && bottom.every(keep))) {
        return { node: buildMultiplicativeAst({ num: top, den: bottom }), padded: false };
      }
      return {
        node: buildMultiplicativeAst({ num: top.filter(keep), den: bottom.filter(keep) }),
        padded: true
      };
    }

    const left = walk(n.left).node;
    const right = walk(n.right).node;
    if (nodeHasVar(left) && nodeHasVar(right) && isZero(left)) return { node: left, padded: true };
    return { node: { ...n, left, right }, padded: false };
  }

  return walk(node, xElsewhere).node;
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

/**
 * Folds constant factorials, trig and logs worth 0 or ±1 (0!, 1!, sin(90), log(10))
 * to a plain number, so they cannot earn concept tiers as a disguised "+ 1".
 */
function foldUnitConstant(node) {
  const isFactorial = node.type === 'postfix' && node.op === '!';
  const isTrigOrLog = node.type === 'func' && TRIG_OR_LOG_FUNCS.has(node.name);
  if (!isFactorial && !isTrigOrLog) return node;
  for (const value of [0, 1, -1]) {
    if (isConstValue(node, value)) return { type: 'num', value };
  }
  return node;
}

function foldUnitConstantsDeep(node) {
  if (!node) return node;
  if (node.type === 'bin') {
    return {
      ...node,
      left: foldUnitConstantsDeep(node.left),
      right: foldUnitConstantsDeep(node.right)
    };
  }
  if (node.arg) return foldUnitConstant({ ...node, arg: foldUnitConstantsDeep(node.arg) });
  return node;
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
  const clean = stripKnownPadding(node, opts);
  // e.g. (2x − x − x), which is 0 whatever x is
  return clean?.type === 'bin' && isAlways(clean, 0) ? { type: 'num', value: 0 } : clean;
}

function stripKnownPadding(node, opts = {}) {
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
    return foldUnitConstant({
      type: 'postfix',
      op: node.op,
      arg: stripNoOpPadding(node.arg, opts)
    });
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

    return foldUnitConstant({ type: 'func', name: node.name, arg });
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
    let kept = [...filtered];
    cancelPairs(kept, kept, (p, q) => p.sign === -q.sign && sameNodeOrConstVal(p.node, q.node));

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
      const weights = constIndices.map((c) => nodeWeight(kept[c.idx].node));
      let removeMask = 0;
      let bestWeight = -1;
      for (let mask = 1; mask < totalMasks; mask++) {
        let count = 0;
        let sum = 0;
        let weight = 0;
        for (let b = 0; b < m; b++) {
          if (mask & (1 << b)) {
            count++;
            sum += constIndices[b].val;
            weight += weights[b];
          }
        }
        if (count >= 3 && count < kept.length && Math.abs(sum) < 1e-9 && weight > bestWeight) {
          removeMask = mask;
          bestWeight = weight;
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

    kept = dropNeutralSubset(kept, 0);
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
    let factors = [
      ...cleanNum.map((f) => ({ side: 1, node: f })),
      ...cleanDen.map((f) => ({ side: -1, node: f }))
    ].filter((f) => !isConstValue(f.node, 1));

    // Drop factors that are 1 whatever x is (e.g. * (sin(x)^2 + cos(x)^2)), unless nothing else is left
    const changing = factors.filter((f) => !isAlways(f.node, 1));
    if (changing.length) factors = changing;

    const numFactors = factors.filter((f) => f.side === 1);
    const denFactors = factors.filter((f) => f.side === -1);

    // Cancel matching numerator and denominator factors (e.g. x * sin(x) / sin(x))
    cancelPairs(
      numFactors,
      denFactors,
      (n, d) => !isConstValue(d.node, 0) && sameNodeOrConstVal(n.node, d.node)
    );
    factors = dropNeutralSubset([...numFactors, ...denFactors], 1);
    const keptNum = factors.filter((f) => f.side === 1).map((f) => f.node);
    const keptDen = factors.filter((f) => f.side === -1).map((f) => f.node);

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
      const weights = constFactors.map((c) =>
        nodeWeight((c.side === 'num' ? keptNum : keptDen)[c.idx])
      );
      let removeMask = 0;
      let bestWeight = -1;

      for (let mask = 1; mask < totalMasks; mask++) {
        let count = 0;
        let prod = 1;
        let weight = 0;
        for (let b = 0; b < m; b++) {
          if (mask & (1 << b)) {
            count++;
            weight += weights[b];
            prod =
              constFactors[b].side === 'num'
                ? prod * constFactors[b].val
                : prod / constFactors[b].val;
          }
        }
        if (
          count >= 2 && count < totalFactors && Math.abs(prod - 1) < 1e-9 && weight > bestWeight
        ) {
          removeMask = mask;
          bestWeight = weight;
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
  const changedAdd = cancelPairs(
    termsA,
    termsB,
    (p, q) => p.sign === q.sign && sameNodeOrConstVal(p.node, q.node)
  );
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
    return [0, 1, -1].some((value) => isConstValue(n, value));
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
      return { rarity: 'miss', feedback: unevaluableFeedback('equation', t, lhsAst, rhsAst) };
    }
    if (!areEqualAt(lhsAst, rhsAst, t)) {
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
      if (areEqualAt(lhsAst, rhsAst, pt)) equalPts++;
    }
  }
  if (validPts >= 2 && equalPts === validPts) {
    return { rarity: 'miss', feedback: 'Identities (true for every x) are not allowed.' };
  }

  const hadZeroOrUnitTrigLog = hasZeroOrUnitTrigOrLog(lhsAst) || hasZeroOrUnitTrigOrLog(rhsAst);
  let [cleanLhs, cleanRhs] = normalizeEquationSides(lhsAst, rhsAst, primaryTarget);
  // Reject identities like x! = x! or √(x² − 24) = √(x² − 24) that bypassed testPoints
  if (!nodeHasVar(cleanLhs) && !nodeHasVar(cleanRhs)) {
    return { rarity: 'miss', feedback: 'Identities (true for every x) are not allowed.' };
  }

  if (targets.length === 1) {
    cleanLhs = dropZeroPaddingAt(cleanLhs, primaryTarget, {
      isEquation: true,
      xElsewhere: nodeHasVar(cleanRhs)
    });
    cleanRhs = dropZeroPaddingAt(cleanRhs, primaryTarget, {
      isEquation: true,
      xElsewhere: nodeHasVar(cleanLhs)
    });
  }

  const cleanLhsStr = astToString(cleanLhs);
  const cleanRhsStr = astToString(cleanRhs);
  const cleanNorm = `${cleanLhsStr}=${cleanRhsStr}`;

  if (matchesMathillionPattern(question, norm, cleanNorm)) {
    return {
      rarity: 'mathillion',
      feedback: question.mathillionNote || 'Signature Obsurd equation!'
    };
  }

  if (targets.length === 1 && isTrivialMirrorEquation(cleanLhs, cleanRhs, primaryTarget)) {
    return applyTrigLogIdentityFloor(
      { rarity: 'common', feedback: 'Direct substitution or mirror equation.' },
      hadZeroOrUnitTrigLog
    );
  }

  // Concept-Combo rule: combining 2 or more active non-linear GCSE concepts earns Absolutely Obsurd
  const activeConcepts = detectActiveConcepts([cleanLhs, cleanRhs]);
  if (activeConcepts.length >= 2 && !isMonomialDivisionCombo([cleanLhs, cleanRhs], activeConcepts)) {
    return {
      rarity: 'mathillion',
      feedback: `Concept Combo (${activeConcepts.join(' + ')}) — Absolutely Obsurd!`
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
      feedback: `Concept Combo (${activeConcepts.join(' + ')}) — Absolutely Obsurd!`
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
    // The 1 in a reciprocal such as 1/4 is its numerator, not padding
    const numeratorOnes = keptNum.length === 0 && keptDen.length > 0 ? 1 : 0;
    if (
      keptNum.length + numeratorOnes < cleanNum.length ||
      keptDen.length < cleanDen.length
    ) {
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
  const { node: coreAst, hadPadding } = stripSurdPadding(foldUnitConstantsDeep(exprAst));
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
    return { rarity: 'miss', feedback: 'Write an equivalent expression in a different form.', isPlainCopy: true };
  }

  if (!hadPadding && matchesMathillionPattern(question, norm, coreStr)) {
    return { rarity: 'mathillion', feedback: question.mathillionNote || 'Absolutely Obsurd!' };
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
    feedback = 'Cross-topic exact surd identity — Absolutely Obsurd!';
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
      feedback: `Concept Combo (${activeConcepts.join(' + ')}) — Absolutely Obsurd!`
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

/* Expression rules: "must use a square root", "without + or ×", "between two values" */
const isPlainNumber = (node) => node?.type === 'num';
const isSquareRootNode = (node) =>
  (node.type === 'func' && node.name === 'sqrt') ||
  (node.type === 'bin' && node.op === '^' && !nodeHasVar(node.right) && isConstValue(node.right, 0.5, 1e-9));
const getRootArg = (node) => (node.type === 'func' ? node.arg : node.left);
// √0 and √1 change nothing, so they don't count as using a square root
const isUsefulSquareRoot = (node) =>
  isSquareRootNode(node) && ![0, 1].some((value) => isConstValue(getRootArg(node), value, 1e-9));

function checkBannedOps(question, exprAst) {
  const banned = Array.isArray(question.bannedOps) ? question.bannedOps : [];
  if (banned.includes('*') && astMatches(exprAst, (n) => n.type === 'bin' && n.op === '*')) {
    return 'You can’t multiply in this one (that includes a number next to a bracket or a root).';
  }
  if (banned.includes('+') && astMatches(exprAst, (n) => n.type === 'bin' && n.op === '+')) {
    return 'You can’t use + in this one.';
  }
  return '';
}

/** One square root of a plain number is what the question asks for, so it isn't rare by itself. */
function classifyRequiredRoot(cleanExpr) {
  let roots = 0;
  const isAllowed = (node) => {
    if (isPlainNumber(node)) return true;
    if (isSquareRootNode(node)) {
      roots += 1;
      return isPlainNumber(getRootArg(node));
    }
    if (node.type === 'unary') return isAllowed(node.arg);
    return node.type === 'bin' && node.op !== '^' && isAllowed(node.left) && isAllowed(node.right);
  };
  if (!isAllowed(cleanExpr) || roots !== 1) return null;
  const countSteps = (node) =>
    node.type === 'bin' && !isSquareRootNode(node) ? 1 + countSteps(node.left) + countSteps(node.right) : 0;
  const steps = countSteps(cleanExpr);
  if (steps <= 1) return { rarity: 'common', feedback: 'One square root with up to one more step.' };
  if (steps === 2) return { rarity: 'uncommon', feedback: 'A square root with two more steps.' };
  return null;
}

/**
 * Removes only parts that do nothing by themselves: + 0, × 1, × 0, and matching pieces
 * such as sin(9) ÷ sin(9). Unlike stripNoOpPadding, it keeps parts that are only equal
 * by value, such as sin(30) ÷ cos(60) or sin²(10) + cos²(10).
 */
function dropPlainPadding(node) {
  if (node.type === 'num' || node.type === 'var') return node;
  if (node.type !== 'bin') return foldUnitConstant({ ...node, arg: dropPlainPadding(node.arg) });

  const isZero = (n) => isConstValue(n, 0) || isAlways(n, 0);
  const isOne = (n) => n.type === 'num' && n.value === 1;

  if (node.op === '+' || node.op === '-') {
    const terms = flattenAdditive(node)
      .map((t) => ({ sign: t.sign, node: dropPlainPadding(t.node) }))
      .filter((t) => !isZero(t.node));
    cancelPairs(terms, terms, (p, q) => p.sign === -q.sign && astEqual(p.node, q.node));
    return buildAdditiveAst(terms);
  }

  if (node.op === '*' || node.op === '/') {
    // sin²(9) counts as two factors, so it cancels with ÷ sin(9) ÷ sin(9)
    const clean = (factors) =>
      factors
        .map(dropPlainPadding)
        .flatMap((f) =>
          f.type === 'bin' && f.op === '^' && [2, 3, 4].includes(f.right.value)
            ? Array(f.right.value).fill(f.left)
            : [f]
        )
        .filter((f) => !isOne(f))
        .map((f) => ({ node: f }));
    const { num, den } = flattenMultiplicative(node);
    const top = clean(num);
    const bottom = clean(den);
    if (top.some((f) => isZero(f.node))) return { type: 'num', value: 0 };
    cancelPairs(top, bottom, (n, d) => astEqual(n.node, d.node));
    return buildMultiplicativeAst({ num: top.map((f) => f.node), den: bottom.map((f) => f.node) });
  }

  const left = dropPlainPadding(node.left);
  const right = dropPlainPadding(node.right);
  if (isZero(right) || isOne(left)) return { type: 'num', value: 1 };
  return { ...node, left, right };
}

/**
 * Trig and logs that work out to 1 or cancel by value, e.g. 100(sin²(10) + cos²(10)),
 * take as much knowledge as 200 × sin(30), so they earn at least Epic too.
 */
function scoreExpression(question, rawInput) {
  const { isPlainCopy, ...result } = scoreExpressionForm(question, rawInput);
  const isLowTier = ['common', 'uncommon', 'rare'].includes(result.rarity);
  if (!isPlainCopy && !isLowTier) return result;

  const ast = parseAst(normalizeEquationString(rawInput, { keepSpaces: true }));
  const core = question.evalAt == null ? ast : dropZeroPaddingAt(ast, question.evalAt);
  const usesTrigOrLog = astMatches(
    dropPlainPadding(core),
    (n) => n.type === 'func' && TRIG_OR_LOG_FUNCS.has(n.name)
  );
  return usesTrigOrLog
    ? { rarity: 'epic', feedback: 'Advanced scientific, trig, log, or factorial expression.' }
    : result;
}

function scoreExpressionForm(question, rawInput) {
  const norm = normalizeEquationString(rawInput);
  const parseNorm = normalizeEquationString(rawInput, { keepSpaces: true });
  if (norm.includes('=')) {
    return { rarity: 'miss', feedback: 'Write an expression without an = sign.' };
  }

  const exprAst = parseAst(parseNorm);
  if (!exprAst) {
    return { rarity: 'miss', feedback: 'Could not evaluate that expression — check brackets and operators.' };
  }

  const targetNum = { type: 'num', value: question.targetValue };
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
      if (!areEqualAt(exprAst, targetAst, pt)) {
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
      return { rarity: 'miss', feedback: 'Write an equivalent expression in a different form.', isPlainCopy: true };
    }

    if (matchesMathillionPattern(question, norm, cleanStr)) {
      return { rarity: 'mathillion', feedback: question.mathillionNote || 'Absolutely Obsurd!' };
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
      return {
        rarity: 'miss',
        feedback: hasTooLargeFactorial(exprAst, question.evalAt)
          ? unevaluableFeedback('expression', question.evalAt, exprAst)
          : `Could not evaluate that expression at x = ${question.evalAt}.`
      };
    }
    if (!areEqualAt(exprAst, targetNum, question.evalAt)) {
      const shown = Number(valAtX.toFixed(4));
      return {
        rarity: 'miss',
        feedback:
          shown === question.targetValue
            ? `When x = ${question.evalAt}, your expression is close to ${question.targetValue} but not exactly equal.`
            : `When x = ${question.evalAt}, your expression equals ${shown}, not ${question.targetValue}.`
      };
    }

    if (matchesMathillionPattern(question, norm, cleanStr)) {
      return { rarity: 'mathillion', feedback: question.mathillionNote || 'Absolutely Obsurd!' };
    }

    const coreExpr = dropZeroPaddingAt(cleanExpr, question.evalAt);
    return classifyCleanExpression(coreExpr, astToString(coreExpr), { hadZeroOrUnitTrigLog });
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
        if (!areEqualAt(exprAst, targetNum, pt)) {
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
      return { rarity: 'mathillion', feedback: question.mathillionNote || 'Absolutely Obsurd!' };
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

  const bannedFeedback = checkBannedOps(question, exprAst);
  if (bannedFeedback) return { rarity: 'miss', feedback: bannedFeedback };

  const val = evalAst(exprAst, 0);
  const range = Array.isArray(question.targetRange) ? question.targetRange : null;
  // For a "between two values" question, any value inside the range is the target
  const targetVal = range ? val : targetAst ? evalAst(targetAst, 0) : question.targetValue;

  if (!Number.isFinite(val)) {
    return { rarity: 'miss', feedback: unevaluableFeedback('expression', 0, exprAst) };
  }
  if (range) {
    const [low, high] = range;
    const onEdge = range.some((edge) => areEqualAt(exprAst, { type: 'num', value: edge }, 0));
    if (onEdge || val <= low || val >= high) {
      const shown = Number(val.toFixed(4));
      return {
        rarity: 'miss',
        feedback: onEdge
          ? `That equals ${shown} exactly. It needs to be between ${low} and ${high}.`
          : `That equals ${range.includes(shown) ? 'almost ' : ''}${shown}, which is not between ${low} and ${high}.`
      };
    }
  } else if (!areEqualAt(exprAst, targetAst || targetNum, 0)) {
    return {
      rarity: 'miss',
      feedback:
        Math.abs(val - targetVal) < 1e-4
          ? 'Very close, but not exactly equal to the target value.'
          : 'That expression does not equal the target value.'
    };
  }

  if (question.mustUse === 'sqrt') {
    if (!astMatches(cleanExpr, isUsefulSquareRoot)) {
      return {
        rarity: 'miss',
        feedback: astMatches(exprAst, isSquareRootNode)
          ? 'Your square root has to change the answer (√0, √1 or a root that cancels out doesn’t count).'
          : 'Your expression must use a square root (√).'
      };
    }
    const simple = classifyRequiredRoot(cleanExpr);
    if (simple) return applyTrigLogIdentityFloor(simple, hadZeroOrUnitTrigLog);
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
    // 3 × (64 ÷ 3) is a real calculation, even though its factors cancel back to 64
    const isRealProduct =
      exprAst.type === 'bin' &&
      (exprAst.op === '*' || exprAst.op === '/') &&
      ![exprAst.left, exprAst.right].some((n) =>
        [0, 1, -1, targetVal, -targetVal].some((value) => isConstValue(n, value, 1e-9))
      );
    if (isRealProduct) return { rarity: 'common', feedback: 'Direct single-step expression.' };
    return {
      rarity: 'miss',
      feedback: 'Use an operation, power, or root rather than just the number itself.',
      isPlainCopy: true
    };
  }
  if (targetAst && astEqual(cleanExpr, stripNoOpPadding(targetAst))) {
    if (hadZeroOrUnitTrigLog) {
      return { rarity: 'rare', feedback: 'Valid zero/unit trig or log identity (upgraded to Rare).' };
    }
    return { rarity: 'miss', feedback: 'Write an equivalent expression in a different form.', isPlainCopy: true };
  }

  if (matchesMathillionPattern(question, norm, cleanStr)) {
    return { rarity: 'mathillion', feedback: question.mathillionNote || 'Absolutely Obsurd!' };
  }

  return classifyCleanExpression(cleanExpr, cleanStr, { hadZeroOrUnitTrigLog });
}

/* =========================================
   4. Master Answer Scorer
   ========================================= */
/** Only the question's own challenge scores Obsurd. Tacking a function on to a plain number is Rare at most. */
function applyChallenge(question, rawInput, result) {
  if (result.rarity === 'miss') return result;
  const sides = normalizeEquationString(rawInput, { keepSpaces: true }).split('=').map(parseAst);
  const x = question.evalAt ?? question.targetValues?.[0] ?? (question.targetVariable ? question.targetValue : null);
  const { isMet, why } = checkChallenge(question.challenge, sides, { x, evaluate: evalAst, parse: parseAst });
  if (isMet) {
    return { rarity: 'mathillion', feedback: question.mathillionNote };
  }
  if (result.rarity !== 'mathillion' && result.rarity !== 'epic') return { ...result, scoreNote: why };
  // √18 can't be made by tacking something on to a plain number
  const isPlainTarget = !question.targetExpression?.includes('√');
  const isCapped = isPlainTarget && isTackedOn(sides);
  return {
    ...result,
    rarity: isCapped ? 'rare' : 'epic',
    scoreNote: why || (isCapped ? 'The plain numbers do most of the work here, so this is Rare at most.' : '')
  };
}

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

/** Says what is wrong with a rejected fraction, or returns '' if there is nothing to add. */
function explainFraction(norm, properOnly) {
  const match = norm.match(/^\(?(-?\d+)\)?\/\(?(-?\d+)\)?$/);
  if (!match) return '';
  const num = Number(match[1]);
  const den = Number(match[2]);
  if (den === 0) return 'Denominator cannot be 0.';
  if (num <= 0 || den < 0) return properOnly ? 'Enter a positive proper fraction.' : 'Enter a positive fraction.';
  if (properOnly && num >= den) {
    return 'Improper fraction — enter a proper fraction (numerator less than denominator).';
  }
  let a = num;
  let b = den;
  while (b !== 0) [a, b] = [b, a % b];
  return a > 1 ? 'Not fully simplified — simplify your fraction first.' : '';
}

export const SWEEP_SIZE = 6;
/** The rarity for each number of right tiles in Clean Sweep. */
export const SWEEP_RANKS = ['miss', 'common', 'uncommon', 'uncommon', 'rare', 'epic', 'mathillion'];
/** Saved in place of an answer, so the tiles a player found are never shown. */
export const SWEEP_FOUND = 'Clean Sweep';
const SWEEP_RIGHT_LEVELS = ['easy', 'medium', 'hard', 'top'];

export const isSweepTileRight = (tile) => SWEEP_RIGHT_LEVELS.includes(tile?.level);

/** Counts the tiles in a Clean Sweep answer, which is a JSON list of up to 6 tile keys. */
export function countSweep(question, answer) {
  let keys = [];
  try {
    keys = JSON.parse(answer || '[]');
  } catch {
    // Not an answer the game could have sent, so nothing was picked
  }
  if (!Array.isArray(keys) || keys.length > SWEEP_SIZE || new Set(keys).size !== keys.length) keys = [];
  const right = keys.filter((key) =>
    isSweepTileRight(question.tiles.find((tile) => tile.html === key))).length;
  return { picked: keys.length, wrong: keys.length - right };
}

function scoreSweep(question, answer, rarityMeta) {
  const { picked, wrong } = countSweep(question, answer);
  if (!picked) return buildResult('miss', rarityMeta, 'No answer submitted.');
  if (wrong) {
    const feedback = picked === 1
      ? 'Your tile was wrong.'
      : `${wrong} of your ${picked} tiles ${wrong === 1 ? 'was' : 'were'} wrong.`;
    return buildResult('miss', rarityMeta, feedback, null, '', feedback);
  }
  const left = SWEEP_SIZE - picked;
  const feedback = left
    ? `No mistakes. There ${left === 1 ? 'was 1 more' : `were ${left} more`} to find.`
    : 'Absolutely Obsurd! You found all six.';
  return buildResult(
    SWEEP_RANKS[picked], rarityMeta, feedback, null, '', `Found ${picked} of the ${SWEEP_SIZE}`, false, SWEEP_FOUND
  );
}

function scoreGaps(question, answer, rarityMeta) {
  const numbers = readGaps(question, answer);
  if (!numbers) return buildResult('miss', rarityMeta, 'No answer submitted.');
  const key = numbers.join(',');
  const tier = TIER_ORDER.find((name) => question.tiers[name].includes(key));
  if (!tier) return buildResult('miss', rarityMeta, explainGaps(question, numbers));
  return buildResult(tier, rarityMeta, '', null, question.mathillionNote, key);
}

function scoreChecklist(question, answer, rarityMeta) {
  const numbers = readChecklist(question, answer);
  if (!numbers) return buildResult('miss', rarityMeta, 'No answer submitted.');
  const problem = checkChecklist(question, numbers);
  if (problem) return buildResult('miss', rarityMeta, problem);

  const key = numbers.join(',');
  const met = getRulesMet(question, answer).filter(Boolean).length;
  if (!met) return buildResult('miss', rarityMeta, 'That doesn’t match any of the rules.');
  const tier = question.tiers.mathillion.includes(key) ? 'mathillion' : CHECKLIST_RANKS[met];
  const feedback = met === 5 ? 'You matched all 5 rules!' : `You matched ${met} of the 5 rules.`;
  return buildResult(tier, rarityMeta, feedback, null, question.mathillionNote, key);
}

export function scoreAnswer(question, rawInput, rarityMeta) {
  const defaultNote = question.mathillionNote || '';

  if (question.type === 'clean_sweep') return scoreSweep(question, rawInput, rarityMeta);
  if (question.type === 'fill_gaps') return scoreGaps(question, rawInput, rarityMeta);
  if (question.type === 'checklist') return scoreChecklist(question, rawInput, rarityMeta);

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
    const evalResult = applyChallenge(
      question,
      trimmed,
      question.inputMode === 'expression'
        ? scoreExpression(question, trimmed)
        : scoreEquation(question, trimmed)
    );
    const note =
      evalResult.rarity === 'mathillion'
        ? (evalResult.feedback || defaultNote)
        : defaultNote;
    // Uses the same word as the question
    const feedback = question.prompt?.includes('calculation')
      ? evalResult.feedback
        ?.replace('an equivalent expression in a different form', 'a different calculation that makes the same number')
        .replace(/(an )?expression/g, (_, an) => (an ? 'a calculation' : 'calculation'))
      : evalResult.feedback;
    return { ...buildResult(evalResult.rarity, rarityMeta, feedback, null, note), scoreNote: evalResult.scoreNote ?? '' };
  }

  if (question.type === 'letter_rack') {
    const rackCheck = validateLetterRackInput(question, trimmed);
    if (!rackCheck.valid) {
      return buildResult('miss', rarityMeta, rackCheck.feedback);
    }
  }

  // Units are exact: "ms" is not a loose spelling of "m/s"
  const isText = question.inputMode === 'text' && question.answerFormat !== 'unit';
  const answers = listAnswers(question);
  let norm = normalizeInput(trimmed, question.inputMode, question.answerFormat);
  let match = answers.find((answer) => answer.norm === norm);

  if (!match && isText && question.type !== 'letter_rack') {
    norm = norm.replace(/^(?:a|an|the) (?=.)/, '');
    match = answers.find((answer) => answer.norm === norm);
  }
  if (match) {
    return buildResult(match.tier, rarityMeta, '', null, defaultNote, match.display);
  }

  if (question.epicRule && checkEpicRule(question.epicRule, norm)) {
    return buildResult('epic', rarityMeta, '', null, '', norm);
  }

  if (isAmbiguousAnswer(question, norm)) {
    return buildResult('miss', rarityMeta, 'Be more specific.', null, '', '', true);
  }

  if (question.inputMode === 'fraction') {
    const feedback = explainFraction(norm, question.properOnly);
    if (feedback) return buildResult('miss', rarityMeta, feedback);
  }

  const constraintCheck = validateLetterConstraint(question, isText ? norm : trimmed, norm);
  if (!constraintCheck.valid) {
    return buildResult('miss', rarityMeta, constraintCheck.feedback);
  }

  if (isText) {
    // If two answers fit, take the lower tier
    const form = lowestTierFirst(answers).find((answer) =>
      sameApartFromForm(norm, answer.norm)
    );
    if (form) {
      return buildResult(form.tier, rarityMeta, '', null, defaultNote, form.display);
    }
  }

  const suggestion = isText ? findSpellingSuggestion(question, norm) : null;
  return buildResult(
    'miss',
    rarityMeta,
    'Not in the accepted answer bank.',
    suggestion
  );
}
