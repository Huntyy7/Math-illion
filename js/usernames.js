/**
 * Math-illion Maths Username Generator
 * Pure ES module (shared by frontend & Cloudflare Worker).
 * 100 adjectives × 100 nouns × 9,000 numbers ≈ 89.7M clean combinations.
 */

export const USERNAME_ADJECTIVES = [
  'Acute', 'Algebraic', 'Alternate', 'Analytic', 'Angular',
  'Arced', 'Arithmetic', 'Asymptotic', 'Axial', 'Balanced',
  'Binary', 'Bisected', 'Bounded', 'Bright', 'Cardinal',
  'Cartesian', 'Central', 'Circular', 'Closed', 'Coherent',
  'Collinear', 'Compact', 'Complex', 'Composite', 'Concave',
  'Concentric', 'Congruent', 'Conic', 'Constant', 'Convex',
  'Coplanar', 'Cosmic', 'Crisp', 'Cubic', 'Cyclic',
  'Decimal', 'Definite', 'Diagonal', 'Digital', 'Direct',
  'Discrete', 'Distinct', 'Dual', 'Dynamic', 'Elliptic',
  'Equal', 'Equidistant', 'Euclidean', 'Even', 'Exact',
  'Exponential', 'Finite', 'Fractal', 'Fractional', 'Geometric',
  'Golden', 'Harmonic', 'Hexagonal', 'Hyperbolic', 'Ideal',
  'Infinite', 'Inscribed', 'Integer', 'Integral', 'Inverse',
  'Irrational', 'Isometric', 'Isosceles', 'Linear', 'Logical',
  'Metric', 'Modular', 'Monic', 'Natural', 'Neon',
  'Nested', 'Nonzero', 'Normal', 'Numeric', 'Octagonal',
  'Optimal', 'Orbital', 'Ordinal', 'Orthogonal', 'Parabolic',
  'Parallel', 'Pentagonal', 'Periodic', 'Planar', 'Polar',
  'Prime', 'Quadratic', 'Quantum', 'Quartic', 'Radial',
  'Rational', 'Reflex', 'Regular', 'Scalene', 'Symmetric'
];

export const USERNAME_NOUNS = [
  'Abacus', 'Algebra', 'Algorithm', 'Altitude', 'Amplitude',
  'Angle', 'Apex', 'Arc', 'Asymptote', 'Axiom',
  'Axis', 'Bearing', 'Binomial', 'Bisector', 'Bound',
  'Calculus', 'Chord', 'Circle', 'Cipher', 'Coefficient',
  'Compass', 'Cone', 'Coordinate', 'Cosine', 'Cube',
  'Cuboid', 'Cylinder', 'Decagon', 'Delta', 'Determinant',
  'Diameter', 'Digit', 'Discriminant', 'Dodecahedron', 'Domain',
  'Ellipse', 'Equation', 'Euclid', 'Euler', 'Exponent',
  'Factor', 'Factorial', 'Fibonacci', 'Formula', 'Fraction',
  'Frustum', 'Function', 'Gauss', 'Gradient', 'Graph',
  'Heptagon', 'Hexagon', 'Histogram', 'Hyperbola', 'Hypotenuse',
  'Icosahedron', 'Identity', 'Index', 'Infinity', 'Intercept',
  'Interval', 'Kite', 'Lattice', 'Lemma', 'Limit',
  'Locus', 'Logarithm', 'Matrix', 'Median', 'Midpoint',
  'Modulus', 'Multiple', 'Newton', 'Nonagon', 'Octagon',
  'Octahedron', 'Origin', 'Parabola', 'Pascal', 'Pentagon',
  'Perimeter', 'Polygon', 'Polyhedron', 'Prism', 'Proof',
  'Pyramid', 'Pythagoras', 'Quadrant', 'Quotient', 'Radius',
  'Ratio', 'Rhombus', 'Scalar', 'Sector', 'Sequence',
  'Tangent', 'Theorem', 'Trapezium', 'Vector', 'Vertex'
];

const ADJ_SET = new Set(USERNAME_ADJECTIVES.map((w) => w.toLowerCase()));
const NOUN_SET = new Set(USERNAME_NOUNS.map((w) => w.toLowerCase()));
const GENERATED_USERNAME_RE = /^([a-z]+)-([a-z]+)-(\d{4})$/i;

function randomInt(maxExclusive) {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.getRandomValues === 'function'
  ) {
    const arr = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
    let val = 0;
    do {
      crypto.getRandomValues(arr);
      val = arr[0];
    } while (val >= limit);
    return val % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

function sharesWordRoot(adj, noun) {
  const a = adj.toLowerCase();
  const n = noun.toLowerCase();
  if (a === n) return true;
  return a.length >= 4 && n.length >= 4 && a.slice(0, 4) === n.slice(0, 4);
}

export function normalizeUsername(name) {
  return String(name ?? '').trim().toLowerCase();
}

export function isValidGeneratedUsername(name) {
  const match = String(name ?? '').trim().match(GENERATED_USERNAME_RE);
  if (!match) return false;
  const [, adj, noun, digits] = match;
  const num = Number(digits);
  return (
    ADJ_SET.has(adj.toLowerCase()) &&
    NOUN_SET.has(noun.toLowerCase()) &&
    num >= 1000 &&
    num <= 9999
  );
}

export function generateUsername(exclude = []) {
  const blocked = new Set(
    (Array.isArray(exclude) ? exclude : [...exclude]).map(normalizeUsername)
  );

  for (let attempt = 0; attempt < 50; attempt++) {
    const adj = USERNAME_ADJECTIVES[randomInt(USERNAME_ADJECTIVES.length)];
    const noun = USERNAME_NOUNS[randomInt(USERNAME_NOUNS.length)];
    if (sharesWordRoot(adj, noun)) continue;

    const num = 1000 + randomInt(9000);
    const candidate = `${adj}-${noun}-${num}`;
    if (!blocked.has(normalizeUsername(candidate))) {
      return candidate;
    }
  }

  // Fallback if caller passed an unusually large exclude list
  const adj = USERNAME_ADJECTIVES[randomInt(USERNAME_ADJECTIVES.length)];
  const noun = USERNAME_NOUNS[randomInt(USERNAME_NOUNS.length)];
  const num = 1000 + randomInt(9000);
  return `${adj}-${noun}-${num}`;
}

export function generateUsernameBatch(count = 5, exclude = []) {
  const blocked = new Set(
    (Array.isArray(exclude) ? exclude : [...exclude]).map(normalizeUsername)
  );
  const batch = [];
  for (let i = 0; i < count; i++) {
    const name = generateUsername(blocked);
    blocked.add(normalizeUsername(name));
    batch.push(name);
  }
  return batch;
}