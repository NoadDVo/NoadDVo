/**
 * Exact coordinate values for school geometry: √3, 2√2/3, π/4, 3/7 ...
 *
 * - `normalizeExpression` turns what a teacher types ("2√3", "căn(5)/2", "π",
 *   "3:4") into one canonical form that is also valid pgfmath, so it can be
 *   written to TikZ unchanged: `2*sqrt(3)`, `sqrt(5)/2`, `pi`, `3/4`.
 * - `evaluateExpression` evaluates that form with a small recursive-descent
 *   parser (no `eval`). Trigonometric functions take degrees, as in TikZ.
 * - `recognizeNiceNumber` finds the simplest exact value close to a decimal
 *   (integer, fraction with a small denominator, k·√n/d), for "make it nice".
 */

export type ExactValue = {
  /** Canonical pgfmath-compatible expression, e.g. `2*sqrt(2)/3`. */
  readonly expression: string;
  readonly value: number;
};

/* -------------------------------------------------------------------------- */
/* Normalisation                                                              */
/* -------------------------------------------------------------------------- */

export function normalizeExpression(input: string): string {
  let text = input
    .trim()
    .replace(/\s+/g, "")
    .replace(/[−–]/g, "-")
    .replace(/[×·]/g, "*")
    .replace(/÷|:/g, "/")
    .replace(/,/g, ".")
    .replace(/π/g, "pi")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/căn|can|sqrt/gi, "sqrt")
    .replace(/\\sqrt\{([^}]*)\}/g, "sqrt($1)")
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, "($1)/($2)")
    .replace(/\\pi/g, "pi");

  // √3, √(3+1), 2√3  ->  sqrt(3), sqrt(3+1), 2*sqrt(3)
  text = text.replace(/√\(/g, "sqrt(").replace(/√(\d+(?:\.\d+)?)/g, "sqrt($1)");
  // Implicit multiplication: 2sqrt(3), 2pi, 3(…), )(, )sqrt
  text = text
    .replace(/(\d)(sqrt|pi|sin|cos|tan|exp|ln|log|abs|x|\()/g, "$1*$2")
    .replace(/\)(\d|sqrt|pi|x|\()/g, ")*$1")
    .replace(/(^|[^a-z])x\(/g, "$1x*(")
    .replace(/pi(\d|sqrt|\()/g, "pi*$1");

  return text;
}

/* -------------------------------------------------------------------------- */
/* Evaluation                                                                 */
/* -------------------------------------------------------------------------- */

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

function functionTable(radians: boolean): Record<string, (value: number) => number> {
  const angle = radians ? (value: number) => value : toRadians;

  return {
    abs: Math.abs,
    cos: (value) => Math.cos(angle(value)),
    exp: Math.exp,
    ln: Math.log,
    log: Math.log10,
    sin: (value) => Math.sin(angle(value)),
    sqrt: Math.sqrt,
    tan: (value) => Math.tan(angle(value)),
  };
}

export type EvaluateOptions = {
  /** Values of variables such as x (for function graphs). */
  readonly variables?: Readonly<Record<string, number>>;
  /** Trig functions in radians (function graphs) instead of degrees (TikZ coordinates). */
  readonly radians?: boolean;
};

/** Value of an expression, or null if it is not a valid, finite expression. */
export function evaluateExpression(input: string, options: EvaluateOptions = {}): number | null {
  const FUNCTIONS = functionTable(options.radians ?? false);
  const variables = options.variables ?? {};
  const text = normalizeExpression(input);
  let index = 0;

  const peek = () => text[index];
  const fail = (): never => {
    throw new Error("invalid expression");
  };

  const parseNumber = (): number => {
    const match = /^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/i.exec(text.slice(index));

    if (!match) {
      return fail();
    }

    index += match[0].length;
    return Number(match[0]);
  };

  const parsePrimary = (): number => {
    const char = peek();

    if (char === "(") {
      index += 1;
      const value = parseSum();

      if (peek() !== ")") {
        fail();
      }

      index += 1;
      return value;
    }

    if (char === "-") {
      index += 1;
      return -parsePower();
    }

    if (char === "+") {
      index += 1;
      return parsePower();
    }

    if (text.startsWith("pi", index)) {
      index += 2;
      return Math.PI;
    }

    const name = /^[a-z]+/.exec(text.slice(index))?.[0];

    if (name && name in variables && text[index + name.length] !== "(") {
      index += name.length;
      return variables[name]!;
    }

    if (name && FUNCTIONS[name]) {
      index += name.length;

      if (peek() !== "(") {
        fail();
      }

      return FUNCTIONS[name]!(parsePrimary());
    }

    return parseNumber();
  };

  const parsePower = (): number => {
    const base = parsePrimary();

    if (peek() === "^") {
      index += 1;
      return base ** parsePower();
    }

    return base;
  };

  const parseProduct = (): number => {
    let value = parsePower();

    while (peek() === "*" || peek() === "/") {
      const operator = peek();
      index += 1;
      const right = parsePower();
      value = operator === "*" ? value * right : value / right;
    }

    return value;
  };

  function parseSum(): number {
    let value = parseProduct();

    while (peek() === "+" || peek() === "-") {
      const operator = peek();
      index += 1;
      const right = parseProduct();
      value = operator === "+" ? value + right : value - right;
    }

    return value;
  }

  if (!text) {
    return null;
  }

  try {
    const value = parseSum();

    return index === text.length && Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

/** True for a plain decimal ("1.5", "-2") that needs no exact form. */
export function isPlainNumber(input: string): boolean {
  return /^-?(\d+\.?\d*|\.\d+)$/.test(normalizeExpression(input));
}

/** The exact expression if it still evaluates to `value` (a dragged point drops it). */
export function exactIfCurrent(expression: string | undefined, value: number): string | null {
  if (!expression || isPlainNumber(expression)) {
    return null;
  }

  const evaluated = evaluateExpression(expression);

  return evaluated !== null && Math.abs(evaluated - value) < 1e-9 ? normalizeExpression(expression) : null;
}

/* -------------------------------------------------------------------------- */
/* Recognition                                                                */
/* -------------------------------------------------------------------------- */

function gcd(a: number, b: number): number {
  return b === 0 ? Math.abs(a) : gcd(b, a % b);
}

function fraction(numerator: number, denominator: number, radical = 1): string {
  const sign = numerator < 0 ? "-" : "";
  const k = Math.abs(numerator);
  const root = radical === 1 ? "" : `sqrt(${radical})`;
  const top = root ? (k === 1 ? root : `${k}*${root}`) : String(k);

  return denominator === 1 ? `${sign}${top}` : `${sign}${top}/${denominator}`;
}

const RADICALS = [2, 3, 5, 6, 7, 10, 11, 13, 14, 15, 17, 19, 21];

/**
 * Simplest exact value close to `x`: integers (within `tolerance`), then
 * fractions p/q, q ≤ 12 (within tolerance/q), then k·√n/d, n square-free ≤ 21,
 * d ≤ 6, |k| ≤ 12 (within tolerance/(|k|+d)).
 * Returns null when nothing simple is close enough.
 */
export function recognizeNiceNumber(x: number, tolerance = 2e-3): ExactValue | null {
  if (!Number.isFinite(x)) {
    return null;
  }

  const integer = Math.round(x);

  if (Math.abs(x - integer) <= tolerance) {
    return { expression: String(integer), value: integer };
  }

  for (let q = 2; q <= 12; q += 1) {
    const p = Math.round(x * q);

    // A more complex value must match more closely, or every decimal
    // would be "recognised" as some p/q.
    if (gcd(p, q) === 1 && Math.abs(x - p / q) <= tolerance / q) {
      return { expression: fraction(p, q), value: p / q };
    }
  }

  let best: ExactValue | null = null;
  let bestCost = Infinity;

  for (const n of RADICALS) {
    const root = Math.sqrt(n);

    for (let d = 1; d <= 6; d += 1) {
      const k = Math.round((x * d) / root);

      if (k === 0 || Math.abs(k) > 12 || gcd(k, d) !== 1) {
        continue;
      }

      const value = (k * root) / d;
      const error = Math.abs(x - value);

      if (error <= tolerance / (Math.abs(k) + d)) {
        const cost = Math.abs(k) + d * 2 + n / 4 + error * 1000;

        if (cost < bestCost) {
          bestCost = cost;
          best = { expression: fraction(k, d, n), value };
        }
      }
    }
  }

  return best;
}

/** Round to a step such as 0.1 without floating noise (0.30000000000000004). */
export function roundToStep(value: number, step: number): number {
  if (!(step > 0)) {
    return value;
  }

  const decimals = Math.max(0, Math.ceil(-Math.log10(step) - 1e-9));

  return Number((Math.round(value / step) * step).toFixed(decimals));
}

/**
 * "Make nice": an exact value if one is within `tolerance`, otherwise the value
 * rounded to `step`.
 */
export function niceCoordinate(value: number, step = 0.1, tolerance = 0.01): ExactValue {
  const exact = recognizeNiceNumber(value, tolerance);

  if (exact) {
    return exact;
  }

  const rounded = roundToStep(value, step);

  return { expression: String(rounded), value: rounded };
}

/* -------------------------------------------------------------------------- */
/* Display                                                                    */
/* -------------------------------------------------------------------------- */

/** Readable form for the inspector: 2*sqrt(3)/3 -> 2√3/3, pi/4 -> π/4. */
export function prettyExpression(expression: string): string {
  return normalizeExpression(expression)
    .replace(/sqrt\((\d+(?:\.\d+)?)\)/g, "√$1")
    .replace(/sqrt\(/g, "√(")
    .replace(/(\d)\*√/g, "$1√")
    .replace(/(\d)\*pi/g, "$1π")
    .replace(/pi/g, "π")
    .replace(/\*/g, "·");
}

/* -------------------------------------------------------------------------- */
/* Measurements                                                               */
/* -------------------------------------------------------------------------- */

function squareFree(n: number): { readonly outside: number; readonly inside: number } {
  let outside = 1;
  let inside = n;

  for (let factor = 2; factor * factor <= inside; factor += 1) {
    while (inside % (factor * factor) === 0) {
      inside /= factor * factor;
      outside *= factor;
    }
  }

  return { inside, outside };
}

const terminates = (denominator: number) => {
  let q = denominator;

  while (q % 2 === 0) q /= 2;
  while (q % 5 === 0) q /= 5;

  return q === 1;
};

/**
 * Exact form of a measured length / area when it is a school-style value:
 * a fraction that does not terminate (1/3, 7/6) or k·√n/d with n ≤ 50, d ≤ 12
 * (found from value² being rational). Returns null for plain decimals, so the
 * caller keeps its rounded number (12.5 stays 12.5, √205/10 stays 1.43).
 */
export function exactMeasure(value: number): ExactValue | null {
  if (!Number.isFinite(value) || value < 0) {
    return null;
  }

  for (let q = 1; q <= 144; q += 1) {
    const p = Math.round(value * q);

    if (Math.abs(value - p / q) < 1e-7) {
      return gcd(p, q) === 1 && !terminates(q) ? { expression: fraction(p, q), value: p / q } : null;
    }
  }

  const square = value * value;

  for (let q = 1; q <= 400; q += 1) {
    const p = Math.round(square * q);

    if (p > 0 && Math.abs(square - p / q) < 1e-7 * Math.max(1, square)) {
      // √(p/q) = √(p·q)/q
      const { inside, outside } = squareFree(p * q);
      const divisor = gcd(outside, q);
      const k = outside / divisor;
      const d = q / divisor;

      if (inside === 1 || inside > 50 || d > 12 || k > 60) {
        return null;
      }

      return { expression: fraction(k, d, inside), value: (k * Math.sqrt(inside)) / d };
    }
  }

  return null;
}

/** LaTeX for a canonical expression: 2*sqrt(3)/3 -> \frac{2\sqrt{3}}{3}, pi/4 -> \frac{\pi}{4}. */
export function expressionToLatex(expression: string): string {
  const text = normalizeExpression(expression);
  const term = (part: string) =>
    part
      .replace(/sqrt\(([^()]*)\)/g, "\\sqrt{$1}")
      .replace(/pi/g, "\\pi")
      .replace(/(\d)\*\\/g, "$1\\")
      .replace(/\*/g, "\\cdot ");
  const simple = /^(-?)([^/]+)\/(\d+)$/.exec(text);

  return simple ? `${simple[1]}\\frac{${term(simple[2]!)}}{${simple[3]}}` : term(text);
}

/**
 * Label text for a measured value: the exact form when there is one
 * (`2√3`, `\frac{2\sqrt{3}}{3}`), otherwise the rounded decimal.
 */
export function formatMeasure(
  value: number,
  precision: number,
  exact = true,
): { readonly text: string; readonly latex: string } {
  const rounded = Number(value.toFixed(precision));
  const decimal = Object.is(rounded, -0) ? "0" : String(rounded);
  const found = exact ? exactMeasure(Math.abs(value)) : null;

  if (!found) {
    return { latex: decimal, text: decimal };
  }

  const sign = value < 0 ? "-" : "";

  return { latex: sign + expressionToLatex(found.expression), text: sign + prettyExpression(found.expression) };
}
