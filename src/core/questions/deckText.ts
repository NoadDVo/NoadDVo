/**
 * Helpers for editing a whole exam as one text (many \begin{ex}…\end{ex} blocks),
 * and for knowing whether the cursor is inside math.
 */

const BEGIN = /\\begin\{ex\}/g;
const NUMBER_LINE = /^[ \t]*%[ \t]*Câu[ \t]+\d+[^\n]*\n/;

/** Writes (or renumbers) a "% Câu k" line above each \begin{ex}. */
export function numberBlocks(text: string): string {
  let k = 0;
  return text.replace(/(^[ \t]*%[ \t]*Câu[ \t]+\d+[^\n]*\n)?([ \t]*\\begin\{ex\})/gm, (_match, _old: string | undefined, begin: string) => `% Câu ${(k += 1)}\n${begin}`);
}

/** The questions joined into one text, numbered with "% Câu k". */
export function deckToDocument(sources: readonly string[]): string {
  return numberBlocks(sources.map((source) => source.trim().replace(NUMBER_LINE, "")).join("\n\n"));
}

/** Index of the question whose \begin{ex} comes last before `pos` (0 when none). */
export function blockIndexAt(text: string, pos: number): number {
  const before = text.slice(0, pos).match(BEGIN);
  return Math.max(0, (before?.length ?? 0) - 1);
}

/** Position of the k-th \begin{ex} (0-based), or -1. */
export function blockStart(text: string, k: number): number {
  BEGIN.lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = BEGIN.exec(text))) {
    if (i === k) return match.index;
    i += 1;
  }
  return -1;
}

/** Whether position `pos` lies inside $…$, $$…$$, \(…\), \[…\] or a math environment. */
export function insideMath(text: string, pos: number): boolean {
  let inline = false;
  let display = false;
  let i = 0;
  const env = /\\(begin|end)\{(align\*?|gather\*?|equation\*?|cases|array|matrix|pmatrix|bmatrix)\}/y;
  let envDepth = 0;

  while (i < pos) {
    const char = text[i];
    if (char === "\\") {
      env.lastIndex = i;
      const found = env.exec(text);
      if (found) {
        envDepth += found[1] === "begin" ? 1 : -1;
        i += found[0].length;
        continue;
      }
      const next = text[i + 1];
      if (next === "(") inline = true;
      else if (next === ")") inline = false;
      else if (next === "[") display = true;
      else if (next === "]") display = false;
      i += 2;
      continue;
    }
    if (char === "%") {
      const newline = text.indexOf("\n", i);
      if (newline < 0 || newline >= pos) return false;
      i = newline + 1;
      continue;
    }
    if (char === "$") {
      if (text[i + 1] === "$") {
        display = !display;
        i += 2;
        continue;
      }
      inline = !inline;
    }
    i += 1;
  }
  return inline || display || envDepth > 0;
}
