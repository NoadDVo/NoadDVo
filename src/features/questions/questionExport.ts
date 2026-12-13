import { useGeometryStore } from "../../app/store/geometryStore";
import { useUiStore } from "../../app/store/uiStore";
import { buildPrintableSvg } from "../../core/export/PrintExport";
import { requiredTikzLibraries } from "../../core/export/ExportTex";
import { expandDiagramCommands, TEX_PREAMBLE_EXTRAS } from "../../core/questions/latexExtras";
import { exLayoutForTex, isExSource, parseQuestion, questionNumbers, reorderOptions } from "../../core/questions/exParser";
import { generateTikz } from "../../core/tikz";
import { answerKey, questionToHtml } from "./questionHtml";
import type { QuestionDeck, QuestionFigure } from "./questionStore";

/** The current drawing as a question figure (picture + TikZ + objects to edit later). */
export function figureFromCanvas(): Omit<QuestionFigure, "id"> | null {
  const objects = useGeometryStore.getState().objects;
  if (Object.values(objects).every((object) => !object.visible)) return null;
  const printable = buildPrintableSvg(false);
  if (!printable) return null;
  const svg = printable.svg.replace(/<svg /, '<svg class="ndv-figure-svg" ');
  return { objects, svg, tikz: generateTikz(objects, useUiStore.getState().tikzMode).code.trim() };
}

/** Applies the size chosen in the exam: scale=… on the (first) tikzpicture; labels keep their size. */
export function scaleTikz(tikz: string, scale: number | undefined): string {
  if (scale === undefined || Math.abs(scale - 1) < 0.005) return tikz;
  const value = String(Math.round(scale * 100) / 100);
  return tikz.replace(/\\begin\{tikzpicture\}(\s*\[)?/, (_match, open?: string) =>
    open ? `\\begin{tikzpicture}[scale=${value}, ` : `\\begin{tikzpicture}[scale=${value}]`,
  );
}

/** Replaces \hinhve{H1} with the figure's TikZ, so the .tex compiles anywhere. */
function withTikz(source: string, figures: QuestionDeck["figures"]): string {
  return source.replace(/\\hinhve\{([^}]*)\}/g, (_match, id: string) => {
    const figure = figures[id.trim()];
    return figure ? `\n${scaleTikz(figure.tikz, figure.scale)}\n` : `% (thiếu hình ${id})`;
  });
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

/** Deterministic random numbers from a code (same mã đề → same shuffle). */
function seeded(code: string): () => number {
  let seed = [...code].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 2166136261);
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type TexExportOptions = { readonly code?: string | undefined; readonly shuffleQuestions?: boolean; readonly shuffleOptions?: boolean };

/** Questions in their final order (shuffled for a mã đề when asked). */
export function arrangeQuestions(deck: QuestionDeck, options: TexExportOptions = {}): string[] {
  const random = seeded(options.code ?? "0");
  const sources = deck.questions.map((question) => question.source);
  const ordered = options.shuffleQuestions ? shuffled(sources, random) : sources;
  return ordered.map((source) => {
    const question = parseQuestion(source);
    if (!options.shuffleOptions || question.kind !== "choice" || question.options.length < 2) return source;
    return reorderOptions(source, shuffled(question.options.map((_, index) => index), random));
  });
}

/** The blocks with their TikZ; "% Câu k" before each question (plain-text blocks are not numbered). */
function texBlocks(sources: readonly string[], figures: QuestionDeck["figures"]): string {
  const numbers = questionNumbers(sources);
  return sources
    .map((source, index) => {
      const block = withTikz(expandDiagramCommands(exLayoutForTex(source.trim())), figures);
      return numbers[index] === null ? block : `% Câu ${numbers[index]}\n${block}`;
    })
    .join("\n\n");
}

/** A complete .tex file using the ex_test package, with an answer key at the end. */
export function deckToTex(deck: QuestionDeck, options: TexExportOptions = {}): string {
  const sources = arrangeQuestions(deck, options);
  const body = texBlocks(sources, deck.figures);
  const libraries = requiredTikzLibraries(body);
  const key = sources
    .filter(isExSource)
    .map((source, index) => `Câu ${index + 1}: ${answerKey(source)}`)
    .join(" \\quad ");

  return [
    "\\documentclass[12pt,a4paper]{article}",
    "\\usepackage[utf8]{vietnam}",
    "\\usepackage{amsmath,amssymb}",
    "\\usepackage[margin=2cm]{geometry}",
    "\\usepackage{tikz}",
    ...TEX_PREAMBLE_EXTRAS,
    ...(libraries.length > 0 ? [`\\usetikzlibrary{${libraries.join(",")}}`] : []),
    "% Gói ex_test (soạn đề trắc nghiệm). Thêm [dethi] hoặc [loigiai] tùy nhu cầu.",
    "\\usepackage{ex_test}",
    "\\begin{document}",
    options.code ? `\\begin{center}\\textbf{MÃ ĐỀ ${options.code}}\\end{center}` : "",
    "",
    body,
    "",
    "\\newpage",
    "\\section*{Đáp án}",
    key,
    "\\end{document}",
    "",
  ].join("\n");
}

/** Only the \begin{ex}…\end{ex} blocks, to paste into the teacher's own file. */
export function deckToExBlocks(deck: QuestionDeck): string {
  return texBlocks(
    deck.questions.map((question) => question.source),
    deck.figures,
  );
}

export function downloadText(content: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: "text/x-tex;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Opens a print window (A4) with every question; "Lưu thành PDF" from there. */
export function printDeck(deck: QuestionDeck, reveal: "none" | "answer" | "solution", options: TexExportOptions = {}): boolean {
  const sources = arrangeQuestions(deck, options);
  const styles = [...document.querySelectorAll('style, link[rel="stylesheet"]')].map((node) => node.outerHTML).join("\n");
  const numbers = questionNumbers(sources);
  const questions = sources.map((source, index) => `<section class="ndv-q ndv-print-q">${questionToHtml(source, numbers[index] ?? null, deck.figures, reveal)}</section>`).join("");
  const key =
    reveal === "none"
      ? `<section class="ndv-print-key"><h2>Đáp án</h2><p>${sources
          .filter(isExSource)
          .map((source, index) => `<b>${index + 1}.</b> ${answerKey(source)}`)
          .join(" &nbsp; ")}</p></section>`
      : "";
  const win = window.open("", "_blank");
  if (!win) return false;
  win.document.write(`<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${options.code ? `Mã đề ${options.code}` : "Đề"} — NoadDVo</title>${styles}
<style>
  @page { size: A4; margin: 16mm; }
  body { background: #fff; color: #000; font: 12.5pt/1.5 "Times New Roman", serif; margin: 0; padding: 12mm; }
  .ndv-q { --ndv-q-accent: #000; margin-bottom: 10pt; break-inside: avoid; }
  .ndv-print-key { break-before: page; }
  h1 { font-size: 15pt; text-align: center; }
  @media print { body { padding: 0; } }
</style></head><body>
${options.code ? `<h1>MÃ ĐỀ ${options.code}</h1>` : ""}${questions}${key}
<script>window.onload = () => setTimeout(() => window.print(), 300);</script>
</body></html>`);
  win.document.close();
  return true;
}
