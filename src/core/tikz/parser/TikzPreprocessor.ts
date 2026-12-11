import { evaluateExpression } from "../../geometry/exactNumber";

/**
 * Source-level normalisation run before tokenising, so the geometry builder only
 * has to understand plain commands:
 *
 *  1. `\pgfmathsetmacro{\t}{0.3}` values are substituted and the command removed.
 *  2. Simple `\foreach \a/\b in {x/y, ...} <body>;` loops are expanded.
 *  3. `calc` coordinates are evaluated to numbers, using coordinates declared so far:
 *       ($(A)!0.5!(B)$)  ($(A)!(P)!(B)$)  ($(O)!1!30:(A)$)  ($(A)+(B)-(C)$)
 *     Paths that use calc get *all* their points written as numbers, which lets the
 *     builder recover clipped lines and rays from their numeric endpoints.
 *  4. Open polylines `(A) -- (B) -- (C)` and multi-part paths `(A) -- (B) (C) -- (D)`
 *     are split into one `\draw` per segment. Paths ending in `cycle` are kept.
 */

type Point = { x: number; y: number };

const NUMBER = String.raw`[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?`;

function fmt(value: number): string {
  const rounded = Number(value.toFixed(6));

  return Object.is(rounded, -0) ? "0" : String(rounded);
}

/* ------------------------------ statements ------------------------------- */

/** Split source into top-level statements ending in `;` (braces respected). */
function splitStatements(source: string): string[] {
  const statements: string[] = [];
  let depth = 0;
  let current = "";
  let inComment = false;

  for (const char of source) {
    if (inComment) {
      current += char;

      if (char === "\n") {
        inComment = false;
      }
      continue;
    }

    if (char === "%") {
      inComment = true;
      current += char;
      continue;
    }

    current += char;

    if (char === "{") depth += 1;
    if (char === "}") depth = Math.max(0, depth - 1);

    if (char === ";" && depth === 0) {
      statements.push(current);
      current = "";
    }
  }

  if (current.trim()) {
    statements.push(current);
  }

  return statements;
}

/* -------------------------------- macros --------------------------------- */

function substituteMacros(source: string): string {
  const macros = new Map<string, string>();
  let output = source.replace(
    /\\pgfmathsetmacro\s*\{\s*\\([A-Za-z]+)\s*\}\s*\{\s*([^}]*)\}\s*;?/g,
    (_match, name: string, value: string) => {
      macros.set(name, value.trim());
      return "";
    },
  );

  // Longest names first so \tAB is not replaced as \tA + B.
  [...macros.keys()]
    .sort((a, b) => b.length - a.length)
    .forEach((name) => {
      output = output.replace(new RegExp(`\\\\${name}(?![A-Za-z])`, "g"), macros.get(name) ?? "0");
    });

  return output;
}

/* -------------------------------- foreach -------------------------------- */

function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";

  for (const char of text) {
    if (char === "{" || char === "(" || char === "[") depth += 1;
    if (char === "}" || char === ")" || char === "]") depth -= 1;

    if (char === separator && depth === 0) {
      parts.push(current);
      current = "";
      continue;
    }

    current += char;
  }

  parts.push(current);

  return parts;
}

function expandForeachStatement(statement: string): string {
  const match = statement.match(/^(\s*)\\foreach\s*((?:\\[A-Za-z]+\s*\/?\s*)+)\s*in\s*\{([^}]*)\}\s*([\s\S]*)$/);

  if (!match) {
    return statement;
  }

  const [, indent = "", variablesText = "", listText = "", rawBody = ""] = match;
  const variables = variablesText.split("/").map((variable) => variable.trim().replace(/^\\/, "")).filter(Boolean);
  let body = rawBody.trim();

  if (body.startsWith("{") && body.endsWith("}")) {
    body = body.slice(1, -1).trim();
  }

  if (!body.endsWith(";")) {
    body = `${body};`;
  }

  const items = splitTopLevel(listText, ",").map((item) => item.trim()).filter(Boolean);

  if (items.some((item) => item === "...")) {
    // Numeric ranges (pattern grids) are drawing details, not geometry: drop them.
    return "";
  }

  const expanded = items.map((item) => {
    const values = splitTopLevel(item, "/").map((value) => value.trim());
    let result = body;

    [...variables]
      .map((name, index) => ({ index, name }))
      .sort((a, b) => b.name.length - a.name.length)
      .forEach(({ index, name }) => {
        result = result.replace(new RegExp(`\\\\${name}(?![A-Za-z])`, "g"), values[index] ?? "");
      });

    return `${indent}${expandForeachStatement(result)}`;
  });

  return `\n${expanded.join("\n")}\n`;
}

/* ---------------------------------- calc --------------------------------- */

type CoordinateTable = Map<string, Point>;

function parseAtom(text: string, table: CoordinateTable): Point | null {
  const trimmed = text.trim();
  const numeric = trimmed.match(new RegExp(`^\\(\\s*(${NUMBER})\\s*,\\s*(${NUMBER})\\s*\\)$`, "i"));

  if (numeric) {
    return { x: Number(numeric[1]), y: Number(numeric[2]) };
  }

  const polar = trimmed.match(new RegExp(`^\\(\\s*(${NUMBER})\\s*:\\s*(${NUMBER})\\s*\\)$`, "i"));

  if (polar) {
    const angle = (Number(polar[1]) * Math.PI) / 180;
    const radius = Number(polar[2]);

    return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
  }

  // Exact values written by the exporter: ({sqrt(3)},{2*sqrt(2)/3})
  const braced = trimmed.match(/^\(\s*(\{[^{}]*\}|[^,{}()]+)\s*,\s*(\{[^{}]*\}|[^,{}()]+)\s*\)$/);

  if (braced && (braced[1]!.startsWith("{") || braced[2]!.startsWith("{"))) {
    const x = evaluateExpression(braced[1]!.replace(/^\{|\}$/g, ""));
    const y = evaluateExpression(braced[2]!.replace(/^\{|\}$/g, ""));

    if (x !== null && y !== null) {
      return { x, y };
    }
  }

  const named = trimmed.match(/^\(\s*([A-Za-z][A-Za-z0-9]*)\s*\)$/);

  if (named?.[1]) {
    return table.get(named[1]) ?? null;
  }

  if (trimmed.startsWith("($") && trimmed.endsWith("$)")) {
    return evaluateCalc(trimmed.slice(2, -2), table);
  }

  return null;
}

/** Index of the parenthesised group starting at `start` (returns end index + 1). */
function groupEnd(text: string, start: number): number {
  let depth = 0;

  for (let index = start; index < text.length; index += 1) {
    const char = text[index];

    if (char === "(") depth += 1;
    if (char === ")") {
      depth -= 1;

      if (depth === 0) {
        return index + 1;
      }
    }
  }

  return -1;
}

function evaluateCalc(expression: string, table: CoordinateTable): Point | null {
  const text = expression.trim();

  // Partway / projection / rotation: (A)!t!(B), (A)!(P)!(B), (A)!k!angle:(B)
  if (text.startsWith("(")) {
    const firstEnd = groupEnd(text, 0);

    if (firstEnd > 0 && text[firstEnd] === "!") {
      const a = parseAtom(text.slice(0, firstEnd), table);
      const rest = text.slice(firstEnd + 1);
      let middle: string;
      let tail: string;

      if (rest.startsWith("(")) {
        const end = groupEnd(rest, 0);
        middle = rest.slice(0, end);
        tail = rest.slice(end);
      } else {
        const bang = rest.indexOf("!");
        middle = rest.slice(0, bang);
        tail = rest.slice(bang);
      }

      if (!a || !tail.startsWith("!")) {
        return null;
      }

      let after = tail.slice(1).trim();
      let angle = 0;
      const angleMatch = after.match(new RegExp(`^(${NUMBER})\\s*:`, "i"));

      if (angleMatch) {
        angle = Number(angleMatch[1]);
        after = after.slice(angleMatch[0].length).trim();
      }

      const bRaw = parseAtom(after, table);

      if (!bRaw) {
        return null;
      }

      const rad = (angle * Math.PI) / 180;
      const b = {
        x: a.x + (bRaw.x - a.x) * Math.cos(rad) - (bRaw.y - a.y) * Math.sin(rad),
        y: a.y + (bRaw.x - a.x) * Math.sin(rad) + (bRaw.y - a.y) * Math.cos(rad),
      };

      if (middle.startsWith("(")) {
        const p = parseAtom(middle, table);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const lengthSq = dx * dx + dy * dy;

        if (!p || lengthSq < 1e-18) {
          return null;
        }

        const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq;

        return { x: a.x + t * dx, y: a.y + t * dy };
      }

      const ratioText = middle.replace(/[{}]/g, "").trim();
      const fraction = ratioText.match(new RegExp(`^(${NUMBER})\\s*/\\s*(${NUMBER})$`, "i"));
      const t = fraction ? Number(fraction[1]) / Number(fraction[2]) : Number(ratioText);

      return Number.isFinite(t) ? { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) } : null;
    }
  }

  // Sums: (A)+(B)-(C), 2*(A)-(B)
  const terms = text.match(/[+-]?\s*(?:[-+]?(?:\d+\.?\d*|\.\d+)\s*\*\s*)?\([^()]*\)/g);

  if (!terms || terms.join("").replace(/\s+/g, "") !== text.replace(/\s+/g, "")) {
    return null;
  }

  let x = 0;
  let y = 0;

  for (const term of terms) {
    const compact = term.replace(/\s+/g, "");
    const sign = compact.startsWith("-") ? -1 : 1;
    const unsigned = compact.replace(/^[+-]/, "");
    const scaleMatch = unsigned.match(/^((?:\d+\.?\d*|\.\d+))\*/);
    const factor = scaleMatch ? Number(scaleMatch[1]) : 1;
    const point = parseAtom(unsigned.replace(/^(?:\d+\.?\d*|\.\d+)\*/, ""), table);

    if (!point) {
      return null;
    }

    x += sign * factor * point.x;
    y += sign * factor * point.y;
  }

  return { x, y };
}

/** Replace every `($ ... $)` in a path with its numeric value. */
function replaceCalcInPath(path: string, table: CoordinateTable): { text: string; changed: boolean } {
  let changed = false;
  let output = "";
  let index = 0;

  while (index < path.length) {
    if (path.startsWith("($", index)) {
      const end = groupEnd(path, index);

      if (end > 0) {
        const value = parseAtom(path.slice(index, end), table);

        if (value) {
          output += `(${fmt(value.x)},${fmt(value.y)})`;
          index = end;
          changed = true;
          continue;
        }
      }
    }

    output += path[index];
    index += 1;
  }

  return { changed, text: output };
}

/* ------------------------------- statements ------------------------------ */

const COORDINATE = /^(\s*)\\coordinate\s*\(\s*([A-Za-z][A-Za-z0-9]*)\s*\)\s*at\s*([\s\S]*?)\s*;\s*$/;
const DRAW = /^(\s*)\\(draw|fill|filldraw|path)\s*(\[[^\]]*(?:\{[^}]*\}[^\]]*)*\])?\s*([\s\S]*?)\s*;\s*$/;

function splitPolyline(prefix: string, command: string, options: string, path: string): string[] | null {
  if (/\bcycle\b|circle|arc|plot|node|ellipse|\.\.|rectangle|\+\+|\+\(/.test(path)) {
    return null;
  }

  const point = String.raw`\(\s*(?:[A-Za-z][A-Za-z0-9]*|${NUMBER}\s*,\s*${NUMBER})\s*\)`;
  const subpaths = path.match(new RegExp(`${point}(?:\\s*--\\s*${point})*`, "gi"));

  if (!subpaths || subpaths.join(" ").replace(/\s+/g, "") !== path.replace(/\s+/g, "")) {
    return null;
  }

  const edges: string[] = [];

  subpaths.forEach((subpath) => {
    const points = subpath.match(new RegExp(point, "gi")) ?? [];

    for (let index = 0; index < points.length - 1; index += 1) {
      edges.push(`${prefix}\\${command}${options} ${points[index]} -- ${points[index + 1]};`);
    }
  });

  return edges.length > 1 ? edges : null;
}

function rewriteStatement(statement: string, table: CoordinateTable): string {
  const coordinate = statement.match(COORDINATE);

  if (coordinate) {
    const [, indent = "", name = "", at = ""] = coordinate;
    const value = parseAtom(at, table);

    if (value) {
      table.set(name, value);

      if (!new RegExp(`^\\(\\s*${NUMBER}\\s*,\\s*${NUMBER}\\s*\\)$`, "i").test(at.trim())) {
        return `${indent}\\coordinate (${name}) at (${fmt(value.x)},${fmt(value.y)});`;
      }
    }

    return statement;
  }

  const draw = statement.match(DRAW);

  if (!draw) {
    return statement;
  }

  const [, indent = "", command = "draw", options = "", rawPath = ""] = draw;
  let path = rawPath;

  if (path.includes("($")) {
    const replaced = replaceCalcInPath(path, table);

    if (replaced.changed) {
      // Numeric endpoints let the builder detect clipped lines and rays.
      path = replaced.text.replace(/\(\s*([A-Za-z][A-Za-z0-9]*)\s*\)/g, (match, name: string) => {
        const value = table.get(name);

        return value ? `(${fmt(value.x)},${fmt(value.y)})` : match;
      });
    }
  }

  if (/\barc\s*\[/.test(path)) {
    // The builder recovers arcs from a numeric start point.
    path = path.replace(/\(\s*([A-Za-z][A-Za-z0-9]*)\s*\)(\s*arc)/g, (match, name: string, arc: string) => {
      const value = table.get(name);

      return value ? `(${fmt(value.x)},${fmt(value.y)})${arc}` : match;
    });
  }

  if (command !== "path") {
    const split = splitPolyline(indent, command, options, path);

    if (split) {
      return split.join("\n");
    }
  }

  return path === rawPath ? statement : `${indent}\\${command}${options} ${path};`;
}

const STATEMENT_COMMAND = /\\(?:coordinate|draw|fill|filldraw|path|foreach|pic|node|pgfmathsetmacro)(?![A-Za-z])/g;

/**
 * Split a statement into the text before its drawing command (comments, \begin,
 * \definecolor, ...) and the command itself. Commands inside braces (style
 * definitions in the picture options) are skipped.
 */
function splitHead(statement: string): [string, string] {
  STATEMENT_COMMAND.lastIndex = 0;
  let match = STATEMENT_COMMAND.exec(statement);

  while (match) {
    const before = statement.slice(0, match.index);
    const withoutComments = before.replace(/%[^\n]*/g, "");
    const depth = (withoutComments.match(/\{/g)?.length ?? 0) - (withoutComments.match(/\}/g)?.length ?? 0);
    const inComment = /%[^\n]*$/.test(before);

    if (depth === 0 && !inComment) {
      return [before, statement.slice(match.index)];
    }

    match = STATEMENT_COMMAND.exec(statement);
  }

  return [statement, ""];
}

function mapStatements(source: string, transform: (body: string) => string): string {
  return splitStatements(source)
    .map((statement) => {
      const [head, body] = splitHead(statement);

      return body.trim() ? `${head}${transform(body)}` : statement;
    })
    .join("");
}

export function preprocessTikzSource(source: string): string {
  const withMacros = substituteMacros(source);
  const expanded = mapStatements(withMacros, expandForeachStatement);
  const table: CoordinateTable = new Map();

  return mapStatements(expanded, (body) => rewriteStatement(body, table));
}
