/**
 * js/challenge.js
 * The Obsurd Challenge in Dynamic Evaluation, the only way to score 100 there.
 * It works on answers already read and found to be correct by scoring.js.
 *
 * A question's `challenge` has:
 *   text      what the player sees
 *   digits    the only digits allowed, all of which must be used ('' for no numbers at all)
 *   use       what must do some work: sqrt, sin, cos, tan, power, decimal or xPower (x in a power)
 *   squareX   true if x² is allowed as well
 *   divideBy  instead of the rest: divide by this, with no brackets on top
 */
const EPS = 1e-9;
const PROBES = [1.3, 2.7, 4.1];
const isNear = (a, b) => Math.abs(a - b) < EPS;
const isBin = (node, ops) => node.type === 'bin' && ops.includes(node.op);
const childrenOf = (node) => [node.left, node.right, node.arg].filter(Boolean);
const listNodes = (node) => [node, ...childrenOf(node).flatMap(listNodes)];
const hasX = (node) => listNodes(node).some(({ type }) => type === 'var');
const keyOf = (node) => JSON.stringify(node);

const isKind = {
  sqrt: (node) => node.type === 'func' && node.name === 'sqrt',
  sin: (node) => node.type === 'func' && node.name === 'sin',
  cos: (node) => node.type === 'func' && node.name === 'cos',
  tan: (node) => node.type === 'func' && node.name === 'tan',
  power: (node) => isBin(node, '^'),
  decimal: (node) => node.type === 'num' && Boolean(node.text?.includes('.')) && !Number.isInteger(node.value),
  xPower: (node) => isBin(node, '^') && hasX(node.right)
};

/** The terms of a sum, or the factors of a product, each with how it's joined on: 1 or -1. */
function flatten(node, [joins, undoes], sign = 1) {
  if (joins === '+' && node.type === 'unary') return flatten(node.arg, [joins, undoes], -sign);
  if (!isBin(node, [joins, undoes])) return [{ node, sign }];
  return [
    ...flatten(node.left, [joins, undoes], sign),
    ...flatten(node.right, [joins, undoes], node.op === undoes ? -sign : sign)
  ];
}

const swapNodes = (node, isMatch, replacement) => {
  if (isMatch(node)) return replacement;
  const copy = { ...node };
  for (const side of ['left', 'right', 'arg']) if (node[side]) copy[side] = swapNodes(node[side], isMatch, replacement);
  return copy;
};

/** True if some parts, including `target`, cancel out and leave others behind. */
function isCancelled(parts, target, total) {
  if (parts.length < 2 || parts.length > 10) return false;
  const holder = parts.findIndex(({ node }) => node === target);
  if (holder < 0) return false;
  for (let picks = 1; picks < 2 ** parts.length - 1; picks++) {
    if (picks & (1 << holder) && total(parts.filter((_, i) => picks & (1 << i)))) return true;
  }
  return false;
}

/** True if part of the answer cancels out, like + 4 − 4 or × 2 ÷ 2. */
function hasPadding(root, x, evaluate) {
  return listNodes(root).some((node) => {
    const isSum = isBin(node, ['+', '-']);
    if (!isSum && !isBin(node, ['*', '/'])) return false;
    const parts = flatten(node, isSum ? ['+', '-'] : ['*', '/']);
    const total = isSum
      ? (picked) => isNear(picked.reduce((sum, part) => sum + part.sign * evaluate(part.node, x), 0), 0)
      : (picked) => isNear(picked.reduce((product, part) => product * evaluate(part.node, x) ** part.sign, 1), 1);
    return parts.some(({ node: part }) => isCancelled(parts, part, total));
  });
}

/** Adding 0, multiplying by 1, or undoing something straight away doesn't count as using it. */
function doesWork(target, kind, root, x, evaluate) {
  const value = evaluate(target, x);
  if (!Number.isFinite(value) || isNear(value, 0)) return false;

  if (isBin(target, '^')) {
    if (isNear(evaluate(target.left, x), 1)) return false;
    // x in a power has to change it, so 3^(x + 3) counts, but not 4^(2x − 2x)
    const hasFixedPower = hasX(target.right) && isNear(evaluate(target.right, x), evaluate(target.right, x + 1.7));
    if (hasFixedPower && (kind === 'xPower' || !isNear(value, 1))) return false;
    if (!hasX(target.right) && isNear(evaluate(target.right, x), 1)) return false;
  }

  const key = keyOf(target);
  // (2 + 4)^x and (4 + 2)^x are the same power
  const isSamePower = (node) =>
    isBin(target, '^') && isBin(node, '^') &&
    isNear(evaluate(node.left, x), evaluate(target.left, x)) && isNear(evaluate(node.right, x), evaluate(target.right, x));
  const nudged = swapNodes(root, (node) => keyOf(node) === key || isSamePower(node), { type: 'num', value: value * 1.0371 + 0.0113 });
  if (isNear(evaluate(nudged, x), evaluate(root, x))) return false;

  const nodes = listNodes(root);
  if (isKind.sqrt(target)) {
    const { arg } = target;
    if (isBin(arg, '^') && isNear(evaluate(arg.right, x), 2)) return false;
    if (isBin(arg, '*') && keyOf(arg.left) === keyOf(arg.right)) return false;
    if (nodes.some((node) => isBin(node, '^') && node.left === target && isNear(evaluate(node.right, x) % 2, 0))) return false;
  }

  // √5 × √5 undoes the root
  return !(isKind.sqrt(target) && nodes.some((node) => {
    if (!isBin(node, ['*', '/'])) return false;
    const factors = flatten(node, ['*', '/']);
    const own = factors.find((part) => part.node === target);
    return own && factors.some((part) => part !== own && part.sign === own.sign && keyOf(part.node) === key);
  }));
}

function isDividedBy(root, divisor, evaluate) {
  if (!isBin(root, '/')) return false;
  const ratios = PROBES.map((x) => evaluate(root.right, x) / evaluate(divisor, x));
  if (!ratios.every((ratio) => Number.isFinite(ratio) && isNear(ratio, ratios[0]))) return false;
  return flatten(root.left, ['+', '-']).every(({ node }) => !listNodes(node).some((part) => isBin(part, ['+', '-', '/'])));
}

const PART_NAMES = { sqrt: '√ part', sin: 'sin part', cos: 'cos part', tan: 'tan part', power: 'power', decimal: 'decimal', xPower: 'power' };
const explainMiss = (part) => `So close to the Obsurd Challenge! ${part} cancels out or does nothing here, so it doesn’t count.`;

/**
 * `sides` is the answer: one part for an expression, two for an equation. `x` is the value that
 * makes it true, or null if it's true for every x. If it isn't met but it looks as if it should be,
 * `why` explains it.
 */
export function checkChallenge(challenge, sides, { x = null, evaluate, parse }) {
  const missed = { isMet: false, why: '' };
  if (!challenge) return missed;
  const root = sides.length > 1 ? { type: 'bin', op: '-', left: sides[0], right: sides[1] } : sides[0];
  if (challenge.divideBy) return { ...missed, isMet: isDividedBy(root, parse(challenge.divideBy), evaluate) };

  const nodes = listNodes(root);
  const isSquareX = (node) => isBin(node, '^') && node.left.type === 'var' && node.right.type === 'num' && node.right.value === 2;
  const exempt = challenge.squareX ? nodes.filter(isSquareX).map((node) => node.right) : [];
  const numbers = nodes.filter((node) => node.type === 'num' && !exempt.includes(node));
  // π and e have no digits as typed
  if (numbers.some(({ text }) => !text)) return missed;
  const typed = numbers.map(({ text }) => text).join('').replace(/[-.]/g, '');
  if ([...typed].some((digit) => !challenge.digits.includes(digit))) return missed;
  if ([...challenge.digits].some((digit) => !typed.includes(digit))) return missed;
  if (!challenge.use.every((kind) => nodes.some(isKind[kind]))) return missed;

  const at = x ?? PROBES[0];
  const idle = challenge.use.find((kind) =>
    !nodes.some((node) => isKind[kind](node) && doesWork(node, kind, root, at, evaluate)));
  if (idle) return { ...missed, why: explainMiss(`The ${PART_NAMES[idle]}`) };
  if (hasPadding(root, at, evaluate)) return { ...missed, why: explainMiss('Part of your answer') };
  return { isMet: true, why: '' };
}

const isAdvanced = (node) =>
  node.type === 'postfix' ||
  (node.type === 'func' && !['sqrt', 'cbrt', 'abs'].includes(node.name)) ||
  (isBin(node, '^') && !(node.right.type === 'num' && Number.isInteger(node.right.value) && node.right.value >= 0));

/**
 * True if trig, logs, factorials or harder powers are only tacked on to something plain, such as
 * 58 + 3!, 128 × sin(30) or x + 3!. The plain part does the real work, so it works for any target.
 */
export function isTackedOn(sides) {
  const parts = sides
    .flatMap((side) => flatten(side, ['+', '-']))
    .flatMap(function split({ node }) {
      if (isBin(node, ['*', '/'])) return flatten(node, ['*', '/']).flatMap(split);
      if (isBin(node, ['+', '-']) || node.type === 'unary') return flatten(node, ['+', '-']).flatMap(split);
      return [node];
    });
  const advanced = parts.filter((part) => listNodes(part).some(isAdvanced));
  return advanced.length > 0 && !advanced.some(hasX) && advanced.length < parts.length;
}
