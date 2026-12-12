import { VIETNAMESE_LETTER } from "../tikz/TikzUnicode";

const BASE_LIBRARIES = ["calc", "intersections", "arrows.meta"] as const;
const LIBRARY_ORDER = ["calc", "angles", "quotes", "arrows.meta", "patterns.meta", "decorations.markings", "intersections"];

/**
 * Libraries a snippet needs: the ones it announces in its "% Preamble:" /
 * "% \usetikzlibrary{…}" comment, plus anything its commands use, so a
 * snippet edited by hand still compiles.
 */
export function requiredTikzLibraries(tikzCode: string): string[] {
  const libraries = new Set<string>(BASE_LIBRARIES);

  for (const match of tikzCode.matchAll(/\\usetikzlibrary\{([^}]*)\}/g)) {
    match[1]!.split(",").map((name) => name.trim()).filter(Boolean).forEach((name) => libraries.add(name));
  }

  if (/\\pic\b/.test(tikzCode) && /\b(right )?angle\s*=/.test(tikzCode)) libraries.add("angles");
  if (/\bpic text\b|"[^"]*"\s*[,\]]/.test(tikzCode) && /\\pic\b/.test(tikzCode)) libraries.add("quotes");
  if (/pattern\s*=\s*\{/.test(tikzCode)) libraries.add("patterns.meta");
  if (/decoration\s*=|postaction\s*=\s*\{\s*decorate/.test(tikzCode)) libraries.add("decorations.markings");
  if (/\{(Stealth|Latex|Triangle|Bar|Circle)\b/.test(tikzCode)) libraries.add("arrows.meta");

  return [...libraries].sort((a, b) => {
    const ia = LIBRARY_ORDER.indexOf(a);
    const ib = LIBRARY_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
}

/** A complete .tex file around a TikZ snippet: compiles as is with pdflatex. */
export function wrapTikzInStandaloneDocument(tikzCode: string): string {
  const usesTkz = /\\tkz[A-Z]/.test(tikzCode) || /\\usepackage\{tkz-euclide\}/.test(tikzCode);
  // Preamble hints become real preamble lines, so drop them from the body.
  const body = tikzCode
    .split("\n")
    .filter((line) => !/^%\s*(Preamble:\s*)?\\use(tikzlibrary|package)\{/.test(line.trim()))
    .join("\n")
    .trim();

  return [
    "\\documentclass[tikz,border=5pt]{standalone}",
    ...(VIETNAMESE_LETTER.test(tikzCode) ? ["\\usepackage[utf8]{vietnam}"] : []),
    usesTkz ? "\\usepackage{tkz-euclide}" : "\\usepackage{tikz}",
    `\\usetikzlibrary{${requiredTikzLibraries(tikzCode).join(",")}}`,
    "",
    "\\begin{document}",
    "",
    body,
    "",
    "\\end{document}",
    "",
  ].join("\n");
}
