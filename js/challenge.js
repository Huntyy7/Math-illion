/**
 * js/challenge.js
 * The Obsurd Challenge in Dynamic Evaluation, the only way to score 100 there.
 * It works on answers already read and found to be correct by scoring.js.
 *
 * A question has its original `challenge` and a list of `challenges`. Each has:
 *   text      what the player sees
 *   digits    the only digits allowed, all of which must be used ('' for no numbers at all)
 *   use       what must do some work: sqrt, sin, cos, tan, power, decimal or xPower (x in a power),
 *             negativePower or factorial
 *   squareX   true if x² is allowed as well
 *   divideBy  instead of the rest: divide by this, with no brackets on top
 *   example   an answer that completes it, so the tests can prove that it's possible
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
  xPower: (node) => isBin(node, '^') && hasX(node.right),
  negativePower: (node, evaluate, x) => isBin(node, '^') && evaluate(node.right, x) < 0,
  factorial: (node) => node.type === 'postfix'
};

/** Every challenge a question can have. All of them have been checked to have an answer. */
export const getChallenges = ({ challenge, challenges = [] }) => (challenge ? [challenge, ...challenges] : []);

/** The question with the challenge everyone gets on their first go at a day, so first scores are fair. */
export function withDayChallenge(question, day) {
  const all = getChallenges(question);
  if (!all.length) return question;
  const start = [...question.id].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 0);
  return { ...question, challenge: all[(start + day) % all.length] };
}

/** The question with the challenge that was shown, or its original one if that isn't in the list. */
export function withNamedChallenge(question, text) {
  const challenge = getChallenges(question).find((item) => item.text === text);
  return challenge ? { ...question, challenge } : question;
}

/** The rule about parts that do nothing, for what this challenge asks for. */
export function describeRule({ use = [] }) {
  const trig = use.find((kind) => TRIG.includes(kind));
  const others = [...new Set(use.filter((kind) => !TRIG.includes(kind)).map((kind) => PART_NAMES[kind]))].join(' and ');
  const start = others ? `The ${others} must change your answer. ` : '';
  return start + (trig
    ? `Adding 0, cancelling out or using ${trig}(0) doesn’t count.`
    : 'Adding 0, multiplying by 1 or cancelling out doesn’t count.');
}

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

/** Puts flattened parts back together. */
function join(parts, [joins, undoes]) {
  const [first, ...rest] = [...parts].sort((a, b) => b.sign - a.sign);
  let start = first.node;
  if (first.sign < 0) {
    start = joins === '+'
      ? { type: 'unary', op: '-', arg: first.node }
      : { type: 'bin', op: '/', left: { type: 'num', value: 1, text: '' }, right: first.node };
  }
  return rest.reduce((left, { node, sign }) => ({ type: 'bin', op: sign > 0 ? joins : undoes, left, right: node }), start);
}

const TRIG = ['sin', 'cos', 'tan'];
const isTrigOf = (node, names) => node.type === 'func' && names.includes(node.name);

/**
 * True if some of the terms of a sum, or the factors of a product, do nothing: they make 0 or 1.
 * `trig` lists functions whose exact values count even when they make 1, such as × tan(45). They
 * still need an angle that isn't 0, and tan(45) ÷ tan(45) still cancels out.
 */
function isNothing(picked, isSum, points, evaluate, trig) {
  // Big numbers that cancel, such as 56^x − 7^x × 8^x, leave a little rounding behind
  const cancels = (x) => {
    const values = picked.map((part) => part.sign * evaluate(part.node, x));
    const leftOver = Math.abs(values.reduce((sum, value) => sum + value, 0));
    return leftOver < Math.max(EPS, 1e-13 * Math.max(...values.map(Math.abs)));
  };
  const makesNothing = points.every((x) => isSum
    ? cancels(x)
    : isNear(picked.reduce((product, part) => product * evaluate(part.node, x) ** part.sign, 1), 1));
  if (!makesNothing || isSum) return makesNothing;
  const uses = new Map();
  for (const { node, sign } of picked) {
    const angle = isTrigOf(node, trig) ? evaluate(node.arg, points[0]) : 0;
    if (isNear(angle, 0)) continue;
    const key = `${node.name} ${angle.toFixed(6)}`;
    uses.set(key, (uses.get(key) ?? 0) + sign);
  }
  return [...uses.values()].every((count) => count === 0);
}

/** Every way to take one part that cancels out, like + sin(0), + 4 − 4 or × 2 ÷ 2, out of the answer. */
function removePadding(root, points, evaluate, trig) {
  const shorter = [];
  const visit = (node, rebuild) => {
    for (const side of ['left', 'right', 'arg']) {
      if (node[side]) visit(node[side], (child) => rebuild({ ...node, [side]: child }));
    }
    const isSum = isBin(node, ['+', '-']);
    if (!isSum && !isBin(node, ['*', '/'])) return;
    const ops = isSum ? ['+', '-'] : ['*', '/'];
    const parts = flatten(node, ops);
    if (parts.length > 10) return;
    for (let picks = 1; picks < 2 ** parts.length - 1; picks++) {
      const isPicked = (_, index) => picks & (1 << index);
      // The 1 in 1 ÷ 3² has to stay, as there's nothing else on top
      const isOnlyTop = !isSum && parts.every((part, index) =>
        isPicked(part, index) ? part.sign > 0 && part.node.type === 'num' : part.sign < 0);
      if (isOnlyTop) continue;
      if (isNothing(parts.filter(isPicked), isSum, points, evaluate, trig)) shorter.push(rebuild(join(parts.filter((part, index) => !isPicked(part, index)), ops)));
    }
  };
  visit(root, (node) => node);
  return shorter;
}

/** The answer with everything that does nothing taken out. There can be more than one way to do it. */
function getCores(root, points, evaluate, trig = []) {
  const cores = [];
  const queue = [root];
  const seen = new Set([keyOf(root)]);
  while (queue.length && seen.size < 200) {
    const node = queue.shift();
    const shorter = removePadding(node, points, evaluate, trig);
    if (!shorter.length) cores.push(node);
    for (const next of shorter) {
      if (seen.has(keyOf(next))) continue;
      seen.add(keyOf(next));
      queue.push(next);
    }
  }
  return cores;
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
  // So are tan(45) and tan(9 × 5), but sin(55 + x) = sin(5 + 55) is a fair equation
  const isSameTrig = (node) =>
    isTrigOf(target, TRIG) && isTrigOf(node, [target.name]) && !hasX(target) && !hasX(node) && isNear(evaluate(node.arg, x), evaluate(target.arg, x));
  const nudged = swapNodes(root, (node) => keyOf(node) === key || isSamePower(node) || isSameTrig(node), { type: 'num', value: value * 1.0371 + 0.0113 });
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

const PART_NAMES = { sqrt: '√', sin: 'sin', cos: 'cos', tan: 'tan', power: 'power', decimal: 'decimal', xPower: 'power', negativePower: 'power', factorial: 'factorial' };

const isSimple = ({ type }) => type === 'num' || type === 'var';

/** An answer's parts as the player would write them. */
function toText(node, outer = 0) {
  if (node.type === 'num') return node.text || String(node.value);
  if (node.type === 'var') return 'x';
  if (node.type === 'postfix') return `${toText(node.arg, 5)}!`;
  if (node.type === 'unary') return outer ? `(−${toText(node.arg, 2)})` : `−${toText(node.arg, 2)}`;
  if (node.type === 'func') {
    if (node.name === 'sqrt') return isSimple(node.arg) ? `√${toText(node.arg)}` : `√(${toText(node.arg)})`;
    return `${node.name}(${toText(node.arg)})`;
  }
  if (node.type !== 'bin') return '';
  const level = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 }[node.op];
  const isStrict = node.op === '-' || node.op === '/';
  const text = node.op === '^'
    ? `${toText(node.left, 5)}^${isSimple(node.right) ? toText(node.right) : `(${toText(node.right)})`}`
    : `${toText(node.left, level)} ${{ '+': '+', '-': '−', '*': '×', '/': '÷' }[node.op]} ${toText(node.right, level + Number(isStrict))}`;
  return outer > level ? `(${text})` : text;
}

/** Says which part of the player's own answer makes no difference, and why. */
function explainMiss(kind, root, sides, points, evaluate, trig) {
  const at = points[0];
  const name = kind ? PART_NAMES[kind] : 'part';
  const isTarget = (node) => listNodes(node).some((part) => (kind ? isKind[kind](part, evaluate, at) : part.type === 'num'));
  const isSame = (a, b) => keyOf(a) === keyOf(b);
  const reasons = [];
  const visit = (node, isTop = false) => {
    childrenOf(node).forEach((child) => visit(child));
    const isSum = isBin(node, ['+', '-']);
    if (!isSum && !isBin(node, ['*', '/'])) return;
    const ops = isSum ? ['+', '-'] : ['*', '/'];
    const parts = flatten(node, ops);
    if (parts.length > 10) return;
    const { length: leftCount } = isTop && sides.length > 1 ? flatten(sides[0], ops) : parts;
    const nothing = isSum ? 0 : 1;
    for (let picks = 1; picks < 2 ** parts.length - 1; picks++) {
      const picked = parts.filter((_, index) => picks & (1 << index));
      if (!picked.some((part) => isTarget(part.node))) continue;
      if (!isNothing(picked, isSum, points, evaluate, trig)) continue;
      const text = toText(join(picked, ops));
      const onLeft = picked.filter((part) => parts.indexOf(part) < leftCount).length;
      let why = [`${text} is ${nothing}`, 'it changes nothing'];
      if (picked.length === 1) {
        const effect = isSum ? 'it changes nothing' : `${picked[0].sign > 0 ? 'multiplying' : 'dividing'} by it changes nothing`;
        why = [`${toText(picked[0].node)} is ${nothing}`, effect];
      } else if (onLeft && onLeft < picked.length) {
        if (picked.length > 2 || !isSame(picked[0].node, picked[1].node)) continue;
        why = [`${toText(picked[0].node)} is on both sides`, 'it cancels out'];
      }
      reasons.push({ why, size: listNodes(join(picked, ops)).length });
    }
  };
  visit(root, true);

  for (const node of listNodes(root)) {
    // 2.2 ÷ 2.2 and 4^(2 − 2) are just 1
    const isJustOne = isBin(node, ['/', '^']) && isTarget(node) && points.every((x) => isNear(evaluate(node, x), 1));
    if (isJustOne) reasons.push({ why: [`${toText(node)} is just 1`, `the ${name} makes no difference`], size: 40 });
  }
  if (kind === 'sqrt') {
    for (const node of listNodes(root)) {
      if (isBin(node, ['*', '/'])) {
        const roots = flatten(node, ['*', '/']).filter((part) => isKind.sqrt(part.node));
        const twin = roots.find((part) => roots.some((other) => other !== part && other.sign === part.sign && isSame(other.node, part.node)));
        const text = twin && toText(twin.node);
        if (twin) reasons.push({ why: [`${text} × ${text} is just ${toText(twin.node.arg)}`, 'the √ cancels out'], size: 50 });
      }
      const isSquare = isKind.sqrt(node) && ((isBin(node.arg, '^') && isNear(evaluate(node.arg.right, at), 2)) ||
        (isBin(node.arg, '*') && isSame(node.arg.left, node.arg.right)));
      if (isSquare) reasons.push({ why: [`${toText(node)} is just ${toText(node.arg.left)}`, 'the √ cancels out'], size: 50 });
    }
  }
  if (!reasons.length && sides.length > 1) {
    const [left, right] = sides.map((side) => flatten(side, ['*', '/']));
    const twin = left.find((part) => isTarget(part.node) && right.some((other) => other.sign === part.sign && isSame(other.node, part.node)));
    if (twin) reasons.push({ why: [`${toText(twin.node)} is on both sides`, 'it cancels out'], size: 50 });
  }
  const [best] = reasons.sort((a, b) => a.size - b.size);
  const [fact, effect] = best?.why ?? [`Your answer would be the same without the ${name}`, 'it makes no difference'];
  return `So close to the Obsurd Challenge! ${fact}, so ${effect} and doesn’t count.`;
}

const formatList = (items) => items.join(', ').replace(/, ([^,]*)$/, ' and $1');

/** For an answer that would have worked without one digit that isn't allowed, like the 2 in 3². */
function explainDigit(digit, digits, isOnlyInPowers) {
  const allowed = digits ? `only ${formatList([...digits].map((item) => `${item}s`))} are allowed` : 'no numbers are allowed';
  return `So close to the Obsurd Challenge! You used ${digit === '8' ? 'an' : 'a'} ${digit}, but ${allowed}.${isOnlyInPowers ? ' Powers count too.' : ''}`;
}

/**
 * `sides` is the answer: one part for an expression, two for an equation. `x` is the value that
 * makes it true, or null if it's true for every x. If it isn't met but it looks as if it should be,
 * `why` explains it.
 */
export function checkChallenge(challenge, sides, { x = null, evaluate, parse }) {
  const missed = { isMet: false, why: '' };
  if (!challenge) return missed;
  const root = sides.length > 1 ? { type: 'bin', op: '-', left: sides[0], right: sides[1] } : sides[0];
  const at = x ?? PROBES[0];
  // Extra parts that do nothing are ignored, so they can't earn the challenge or lose it
  const cores = () => getCores(root, x == null ? PROBES : [x], evaluate, challenge.use).filter((core) => sides.length < 2 || hasX(core));
  if (challenge.divideBy) {
    return { ...missed, isMet: cores().some((core) => isDividedBy(core, parse(challenge.divideBy), evaluate)) };
  }

  const getNumbers = (node) => {
    const nodes = listNodes(node);
    const isSquareX = (part) => isBin(part, '^') && part.left.type === 'var' && part.right.type === 'num' && part.right.value === 2;
    const exempt = challenge.squareX ? nodes.filter(isSquareX).map((part) => part.right) : [];
    return nodes.filter((part) => part.type === 'num' && !exempt.includes(part));
  };
  const getDigits = (node) => getNumbers(node).map(({ text }) => text).join('').replace(/[-.]/g, '');
  const usesAll = (node) => [...challenge.digits].every((digit) => getDigits(node).includes(digit));
  const findIdle = (node) => challenge.use.find((kind) =>
    !listNodes(node).some((part) => isKind[kind](part, evaluate, at) && doesWork(part, kind, node, at, evaluate)));

  // π and e have no digits as typed
  if (getNumbers(root).some(({ text }) => !text)) return missed;
  const strays = [...new Set(getDigits(root))].filter((digit) => !challenge.digits.includes(digit));
  if (strays.length > 1) return missed;
  if (!usesAll(root) || !challenge.use.every((kind) => listNodes(root).some((part) => isKind[kind](part, evaluate, at)))) return missed;

  const found = cores();
  const isDone = found.some((core) => usesAll(core) && !findIdle(core));
  if (strays.length) {
    const inPowers = listNodes(root).filter((node) => isBin(node, '^')).flatMap((node) => getNumbers(node.right));
    const withStray = getNumbers(root).filter(({ text }) => text.includes(strays[0]));
    const isOnlyInPowers = withStray.every((node) => inPowers.includes(node));
    return isDone ? { ...missed, why: explainDigit(strays[0], challenge.digits, isOnlyInPowers) } : missed;
  }
  if (isDone) return { isMet: true, why: '' };
  const idle = found.map(findIdle).find(Boolean);
  return { ...missed, why: explainMiss(idle, root, sides, x == null ? PROBES : [x], evaluate, challenge.use) };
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

const isRoot = (node) => node.type === 'func' && ['sqrt', 'cbrt'].includes(node.name);
const isLog = (node) => node.type === 'func' && ['log', 'ln'].includes(node.name);
const isTrig = (node) => node.type === 'func' && ['sin', 'cos', 'tan'].includes(node.name);
const isIdea = (node) => node.type === 'postfix' || node.type === 'func' || isBin(node, '^');

/** True if an idea is only an extra beside a bigger plain number, as in √(4090 + 3!) or √(12 + 3!). */
function isTopUp(inner, outer, points, evaluate) {
  const size = (node) => Math.max(...points.map((x) => Math.abs(evaluate(node, x))));
  return childrenOf(outer).flatMap(listNodes).filter((node) => isBin(node, ['+', '-'])).some((sum) => {
    const parts = flatten(sum, ['+', '-']).map(({ node }) => node);
    const own = parts.find((part) => listNodes(part).includes(inner));
    const plain = parts.filter((part) => !hasX(part) && !listNodes(part).some(isIdea));
    return own && plain.reduce((total, part) => total + size(part), 0) > size(own);
  });
}

/** Finds one harder idea inside another, such as 2^(3!), (16 × sin(30))² or √(x² + 11). */
function findNested(outer, points, evaluate) {
  const isWholePower = (node) => isBin(node, '^') && points.every((x) => Number.isInteger(evaluate(node.right, x)));
  const innerIdeas = childrenOf(outer).flatMap(listNodes).filter(isIdea);
  return innerIdeas.filter((inner) => {
    // 2^(5 + sin(90)) is just 2^6
    if (points.every((x) => [0, 1, -1].some((value) => isNear(evaluate(inner, x), value)))) return false;
    // √81 is only a 9 in disguise
    if (isRoot(inner) && !hasX(inner) && Number.isInteger(evaluate(inner, 0))) return false;
    // (2²)³ is only index laws
    if (isBin(outer, '^') && isWholePower(inner)) return hasX(outer.right) && hasX(inner);
    // log(10^64), 10^(log(64)), √√16 and (√8)⁴ undo each other or are one idea written twice
    if (isLog(outer) && isBin(outer.arg, '^')) return false;
    if (isBin(outer, '^') && isLog(outer.right) && points.every((x) =>
      isNear(evaluate(outer.left, x), outer.right.name === 'log' ? 10 : Math.E))) return false;
    if (isRoot(outer) && (outer.arg === inner && isRoot(inner))) return false;
    // √(4! × 4!) is only 4!
    if (outer.name === 'sqrt' && isBin(outer.arg, '*') && keyOf(outer.arg.left) === keyOf(outer.arg.right)) return false;
    if (isWholePower(outer) && isRoot(inner) && outer.left === inner) return false;
    return true;
  });
}

/** A power that is a root as well as a power or a reciprocal, such as 16^(3/2) or 27^(−1/3). */
function isMixedPower(node, evaluate) {
  if (!isBin(node, '^') || hasX(node.right)) return false;
  const index = evaluate(node.right, 0);
  if (!Number.isFinite(index) || Number.isInteger(index)) return false;
  const isSimpleFraction = [2, 3, 4, 5, 6].some((bottom) => isNear(index * bottom, Math.round(index * bottom)));
  return isSimpleFraction && (index < 0 || !isNear(1 / index, Math.round(1 / index)));
}

/** Algebra with x² terms that has to be factorised, expanded or rationalised. */
function isHardAlgebra(node, points, evaluate) {
  const isSumWith = (part, isMatch) => isBin(part, ['+', '-']) && listNodes(part).some(isMatch);
  const isSquare = (part) => isBin(part, '^') && hasX(part.left) && points.every((x) => evaluate(part.right, x) >= 2);
  if (isBin(node, '/')) {
    const factors = flatten(node.right, ['*', '/']).map((part) => part.node);
    // 3 ÷ (√2 − 1)
    if (factors.some((part) => isSumWith(part, (inner) => isRoot(inner) && !hasX(inner)))) return true;
    // (x² − 1) ÷ (x + 1)
    return factors.some((part) => isSumWith(part, ({ type }) => type === 'var')) && listNodes(node.left).some(isSquare);
  }
  // (x + 2)² − (x + 1)²
  return isBin(node, ['+', '-']) &&
    flatten(node, ['+', '-']).filter((part) => listNodes(part.node).some((inner) =>
      isSquare(inner) && isBin(inner.left, ['+', '-']))).length >= 2;
}

/** The different harder ideas that use x, such as tan and dividing by x in tan(9x) = 5! ÷ 24x. x² is too simple to count. */
function countIdeasWithX(root, points, evaluate) {
  const nodes = listNodes(root);
  const isChanging = (node) => points.some((x) => !isNear(evaluate(node, x), evaluate(node, x + 1.7)));
  // Pairs that undo each other: log(10^x), 10^(log(x)), √(x²) and (√x)²
  const undone = nodes.flatMap((node) => {
    if (isLog(node) && isBin(node.arg, '^')) return [node, node.arg];
    if (isBin(node, '^') && isLog(node.right)) return [node, node.right];
    if (isRoot(node) && isBin(node.arg, '^') && node.arg.left.type === 'var') return [node];
    if (isBin(node, '^') && isRoot(node.left)) return [node.left];
    return [];
  });
  const getKind = (node) => {
    if (isBin(node, '/')) return hasX(node.right) && isChanging(node.right) ? 'reciprocal' : '';
    if (!isIdea(node) || !hasX(node) || !isChanging(node) || undone.includes(node)) return '';
    if (node.type === 'postfix') return 'factorial';
    if (isTrig(node)) return 'trig';
    if (isLog(node)) return 'log';
    if (isRoot(node)) return 'root';
    if (!isBin(node, '^')) return '';
    if (hasX(node.right)) return 'xPower';
    const index = evaluate(node.right, 0);
    if (!Number.isInteger(index)) return 'root';
    return index < 0 ? 'reciprocal' : '';
  };
  return new Set(nodes.map(getKind).filter(Boolean)).size;
}

/**
 * Epic needs one harder idea inside another, two different ones that both use x, or harder algebra. A single one, such as x! = 120, isn't enough.
 * Parts that do nothing are taken out first.
 */
export function isEpicWork(sides, { x = null, evaluate }) {
  const root = sides.length > 1 ? { type: 'bin', op: '-', left: sides[0], right: sides[1] } : sides[0];
  const points = x == null ? PROBES : [x];
  return getCores(root, points, evaluate).some((core) => {
    if (sides.length > 1 && !hasX(core)) return false;
    const nodes = listNodes(core);
    const trigs = new Set(nodes.filter((node) => isTrig(node) && hasX(node)).map(({ name }) => name));
    if (trigs.size > 1 || countIdeasWithX(core, points, evaluate) > 1) return true;
    const inLogs = nodes.filter(isLog).map((node) => node.arg);
    return nodes.some((node) => {
      if ((isMixedPower(node, evaluate) && !inLogs.includes(node)) || isHardAlgebra(node, points, evaluate)) return true;
      if (!isIdea(node)) return false;
      return findNested(node, points, evaluate).some((inner) => !isTopUp(inner, node, points, evaluate));
    });
  });
}
