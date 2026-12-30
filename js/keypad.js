/**
 * Obsurd Keypad Serialiser
 * Pure helpers that turn the on-screen keypad tree into text for the scorer.
 * The text must always mean the same thing as the maths shown to the player.
 */

const BREAK_TOKENS = new Set(['+', '−', '×', '÷', '=']);

function isSimpleAtom(str) {
  return /^[0-9a-zA-Z.]+$/.test(str);
}

function isOpenBracketToken(node) {
  return node.type === 'tok' && node.val.endsWith('(');
}

/**
 * Finds where the term before the cursor starts, so the fraction key can lift it
 * into the numerator. Bracketed groups such as (x+1) or sin(30) are kept whole.
 */
export function findFractionStart(list, index) {
  let start = index;
  let depth = 0;

  while (start > 0) {
    const node = list[start - 1];
    if (node.type === 'tok') {
      if (node.val === ')') {
        depth += 1;
      } else if (isOpenBracketToken(node)) {
        if (depth === 0) break;
        depth -= 1;
      } else if (depth === 0 && BREAK_TOKENS.has(node.val)) {
        break;
      }
    }
    start -= 1;
  }

  // Unmatched closing bracket: leave the input alone and start an empty fraction
  return depth === 0 ? start : index;
}

/** True when a neighbour would bind to only part of an unbracketed a/b. */
function fractionNeedsBrackets(prev, next) {
  const prevIsSafe =
    !prev ||
    (prev.type === 'tok' &&
      (['+', '−', '×', '='].includes(prev.val) || isOpenBracketToken(prev)));
  const nextIsSafe =
    !next ||
    (next.type === 'tok' && (BREAK_TOKENS.has(next.val) || next.val === ')'));
  return !prevIsSafe || !nextIsSafe;
}

export function serializeCalcList(list, forDisplay = false) {
  return list
    .map((node, i) => {
      const next = list[i + 1];

      if (node.type === 'tok') return node.val;
      if (node.type === 'frac') {
        const n = serializeCalcList(node.num, forDisplay);
        const d = serializeCalcList(node.den, forDisplay);
        const isSimple = isSimpleAtom(n) && isSimpleAtom(d);
        const text = isSimple ? `${n}/${d}` : `(${n})/(${d})`;
        const needsBrackets =
          fractionNeedsBrackets(list[i - 1], next) || (!isSimple && !forDisplay);
        return needsBrackets ? `(${text})` : text;
      }
      if (node.type === 'pow') {
        const b = serializeCalcList(node.body, forDisplay);
        // Keep a following digit out of the exponent (x² then 3 is not x^23)
        const digitFollows = next?.type === 'tok' && /^[0-9.]/.test(next.val);
        // 2^(2x) needs its brackets, or it would be read as 2² × x
        const isSingle = /^([0-9.]+|[a-z])$/i.test(b);
        return isSingle && !digitFollows ? `^${b}` : `^(${b})`;
      }
      if (node.type === 'sqrt') {
        return `√(${serializeCalcList(node.body)})`;
      }
      if (node.type === 'cbrt') {
        return `∛(${serializeCalcList(node.body)})`;
      }
      if (node.type === 'abs') {
        return `abs(${serializeCalcList(node.body)})`;
      }
      return '';
    })
    .join('');
}
