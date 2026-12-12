import { readGroup, stripComments } from "./exParser";

/**
 * LaTeX of a question → paragraphs of text runs, math and figures, for writing
 * a Word document (the same reading as latexHtml, without HTML).
 */
export type Inline =
  | { readonly kind: "text"; readonly text: string; readonly bold?: boolean; readonly italic?: boolean; readonly underline?: boolean }
  | { readonly kind: "math"; readonly tex: string; readonly display: boolean }
  | { readonly kind: "figure"; readonly id: string }
  | { readonly kind: "break" };

export type Paragraph = { readonly items: readonly Inline[]; readonly align?: "center"; readonly prefix?: string };

type Style = { readonly bold?: boolean; readonly italic?: boolean; readonly underline?: boolean };

const MATH_ENVS = new Set(["align", "align*", "gather", "gather*", "equation", "equation*", "eqnarray", "eqnarray*", "cases", "array", "matrix", "pmatrix", "bmatrix", "vmatrix", "aligned"]);
const SIMPLE: Readonly<Record<string, string>> = { "%": "%", "&": "&", _: "_", "#": "#", "{": "{", "}": "}", $: "$", ",": " ", ";": " ", " ": " ", quad: "    ", qquad: "        ", dots: "…", ldots: "…", hfill: "    " };
const WRAP: Readonly<Record<string, Style>> = { emph: { italic: true }, mbox: {}, text: {}, textbf: { bold: true }, textit: { italic: true }, textrm: {}, underline: { underline: true } };
const DROP_WITH_ARG = new Set(["vspace", "hspace", "vspace*", "hspace*", "label", "color"]);
const DROP = new Set(["noindent", "centering", "medskip", "smallskip", "bigskip", "indent", "small", "large", "Large", "normalsize", "footnotesize", "par", "newline"]);

function findEnd(source: string, name: string, from: number): { inner: string; end: number } | null {
  const begin = `\\begin{${name}}`;
  const end = `\\end{${name}}`;
  let depth = 0;
  for (let i = from; i < source.length; ) {
    if (source.startsWith(begin, i)) {
      depth += 1;
      i += begin.length;
    } else if (source.startsWith(end, i)) {
      depth -= 1;
      if (depth === 0) return { end: i + end.length, inner: source.slice(from + begin.length, i) };
      i += end.length;
    } else i += 1;
  }
  return null;
}

/** Splits LaTeX into paragraphs (blank lines, display math, lists, center…). */
export function latexToParagraphs(source: string): Paragraph[] {
  const paragraphs: Paragraph[] = [];
  let items: Inline[] = [];
  const flush = (extra: Partial<Paragraph> = {}) => {
    const trimmed = trimItems(items);
    if (trimmed.length > 0 || extra.prefix) paragraphs.push({ items: trimmed, ...extra });
    items = [];
  };
  read(stripComments(source), {}, items, flush, paragraphs);
  flush();
  return paragraphs;
}

function trimItems(items: readonly Inline[]): Inline[] {
  const list = [...items];
  while (list[0]?.kind === "break" || (list[0]?.kind === "text" && !list[0].text.trim())) list.shift();
  while (list.at(-1)?.kind === "break" || (list.at(-1)?.kind === "text" && !(list.at(-1) as { text: string }).text.trim())) list.pop();
  const first = list[0];
  if (first?.kind === "text") list[0] = { ...first, text: first.text.replace(/^\s+/, "") };
  const last = list.at(-1);
  if (last?.kind === "text") list[list.length - 1] = { ...last, text: last.text.replace(/\s+$/, "") };
  return list;
}

function read(src: string, style: Style, items: Inline[], flush: (extra?: Partial<Paragraph>) => void, paragraphs: Paragraph[]): void {
  let text = "";
  const pushText = () => {
    if (text) items.push({ kind: "text", text: text.replace(/\s+/g, " "), ...style });
    text = "";
  };
  let i = 0;

  while (i < src.length) {
    const char = src[i]!;

    // Blank line → new paragraph.
    if (char === "\n") {
      const blank = /^\n[ \t]*\n\s*/.exec(src.slice(i));
      if (blank) {
        pushText();
        flush();
        i += blank[0].length;
        continue;
      }
      text += " ";
      i += 1;
      continue;
    }

    const display = src.startsWith("$$", i) ? ["$$", "$$"] : src.startsWith("\\[", i) ? ["\\[", "\\]"] : null;
    if (display) {
      const close = src.indexOf(display[1]!, i + 2);
      if (close > 0) {
        pushText();
        flush();
        paragraphs.push({ align: "center", items: [{ display: true, kind: "math", tex: src.slice(i + 2, close).trim() }] });
        i = close + 2;
        continue;
      }
    }
    if (char === "$" || src.startsWith("\\(", i)) {
      const open = char === "$" ? 1 : 2;
      let close = i + open;
      if (char === "$") while (close < src.length && !(src[close] === "$" && src[close - 1] !== "\\")) close += 1;
      else close = src.indexOf("\\)", i + 2);
      if (close > 0 && close < src.length) {
        pushText();
        items.push({ display: false, kind: "math", tex: src.slice(i + open, close).trim() });
        i = close + (char === "$" ? 1 : 2);
        continue;
      }
    }

    if (char === "\\") {
      const env = /^\\begin\{([^}]+)\}/.exec(src.slice(i));
      if (env) {
        const name = env[1]!;
        const found = findEnd(src, name, i);
        if (found) {
          pushText();
          if (MATH_ENVS.has(name)) {
            flush();
            paragraphs.push({ align: "center", items: [{ display: true, kind: "math", tex: `\\begin{${name}}${found.inner}\\end{${name}}` }] });
          } else if (name === "itemize" || name === "enumerate") {
            flush();
            found.inner
              .split(/\\item(?![A-Za-z])/)
              .slice(1)
              .forEach((item, index) => {
                const inner: Inline[] = [];
                const sub: Paragraph[] = [];
                read(item.replace(/^\s*\[[^\]]*\]/, ""), style, inner, () => undefined, sub);
                paragraphs.push(...sub, { items: trimItems(inner), prefix: name === "itemize" ? "• " : `${index + 1}. ` });
              });
          } else if (name === "center") {
            flush();
            const inner: Inline[] = [];
            const sub: Paragraph[] = [];
            read(found.inner, style, inner, () => undefined, sub);
            paragraphs.push(...sub, { align: "center", items: trimItems(inner) });
          } else if (name === "tikzpicture") {
            items.push({ kind: "text", text: "[Hình TikZ]", italic: true });
          } else {
            read(found.inner, style, items, flush, paragraphs);
          }
          i = found.end;
          continue;
        }
      }

      const command = /^\\([A-Za-z]+\*?|.)/.exec(src.slice(i));
      if (command) {
        const name = command[1]!;
        let j = i + command[0].length;
        if (name === "\\") {
          pushText();
          items.push({ kind: "break" });
          const skip = /^\[[^\]]*\]/.exec(src.slice(j));
          i = j + (skip ? skip[0].length : 0);
          continue;
        }
        if (name in SIMPLE) {
          text += SIMPLE[name];
          i = j;
          if (/^[A-Za-z]/.test(name) && src[i] === " ") i += 1;
          continue;
        }
        if (name in WRAP || name === "textcolor") {
          if (name === "textcolor") {
            const color = readGroup(src, j);
            if (color) j = color.end;
          }
          const body = readGroup(src, j);
          if (body) {
            pushText();
            read(body.content, { ...style, ...(WRAP[name] ?? {}) }, items, flush, paragraphs);
            i = body.end;
            continue;
          }
        }
        if (name === "hinhve") {
          const id = readGroup(src, j);
          if (id) {
            pushText();
            items.push({ id: id.content.trim(), kind: "figure" });
            i = id.end;
            continue;
          }
        }
        if (name === "immini") {
          const left = readGroup(src, j);
          const right = left ? readGroup(src, left.end) : null;
          if (left && right) {
            pushText();
            read(left.content, style, items, flush, paragraphs);
            flush();
            const inner: Inline[] = [];
            const sub: Paragraph[] = [];
            read(right.content, style, inner, () => undefined, sub);
            paragraphs.push(...sub, { align: "center", items: trimItems(inner) });
            i = right.end;
            continue;
          }
        }
        if (DROP_WITH_ARG.has(name)) {
          const arg = readGroup(src, j);
          i = arg ? arg.end : j;
          continue;
        }
        if (DROP.has(name)) {
          i = j;
          continue;
        }
        // A math command typed outside $…$: keep it as math.
        pushText();
        items.push({ display: false, kind: "math", tex: `\\${name}` });
        i = j;
        continue;
      }
    }

    if (char === "~") text += " ";
    else if (char !== "{" && char !== "}") text += char;
    i += 1;
  }
  pushText();
}
