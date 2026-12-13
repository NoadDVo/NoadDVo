import { latexToHtml } from "../../core/questions/latexHtml";
import { optionLabel, parseQuestion, type ParsedQuestion } from "../../core/questions/exParser";
import type { QuestionFigure } from "./questionStore";

export type RevealLevel = "none" | "answer" | "solution";

/** Options per row: \choice[k] or \begin{ex}[n] when given, otherwise all 4 on one row
 * (the HTML wraps an option onto the next row when it does not fit). */
export function optionColumns(question: ParsedQuestion): number {
  if (question.kind === "true-false") return 1;
  if (question.columns && [1, 2, 4].includes(question.columns)) return question.columns;
  return 4;
}

/** One question as HTML (number, statement, options, answer, solution). */
/** A figure's SVG at its chosen size; with `tools`, the zoom / open-on-canvas buttons of the editor preview. */
export function figureHtml(figure: QuestionFigure, tools = false): string {
  const scale = figure.scale ?? 1;
  // Scale the picture's own size (width/height of the <svg> tag) and its em-based cap (--fig-scale).
  const svg = figure.svg.replace(/<svg\b[^>]*>/, (tag) =>
    tag
      .replace(/^<svg /, `<svg style="--fig-scale:${scale}" `)
      .replace(/\s(width|height)="([\d.]+)"/g, (_m, name: string, value: string) => ` ${name}="${Math.round(Number(value) * scale * 10) / 10}"`),
  );
  if (!tools) return svg;
  return (
    svg +
    `<span class="ndv-fig-tools" contenteditable="false">` +
    `<button data-fig-act="out" title="Thu nhỏ hình" type="button">−</button>` +
    `<span class="ndv-fig-size">${Math.round(scale * 100)}%</span>` +
    `<button data-fig-act="in" title="Phóng to hình" type="button">+</button>` +
    `<button data-fig-act="open" title="Mở hình này bên khung vẽ để quan sát, xong bấm Quay về đề" type="button">Xem bên khung vẽ</button>` +
    `</span>`
  );
}

export function questionToHtml(
  source: string,
  number: number | null,
  figures: Readonly<Record<string, QuestionFigure>>,
  reveal: RevealLevel,
  options: { readonly figureTools?: boolean } = {},
): string {
  const question = parseQuestion(source);
  const resolve = (id: string) => {
    const figure = figures[id];
    return figure ? figureHtml(figure, options.figureTools) : null;
  };
  const tex = (text: string) => latexToHtml(text, resolve);
  const showAnswer = reveal !== "none";
  const label = number === null ? "" : `<b class="ndv-q-number">Câu ${number}.</b> `;
  let html = `<div class="ndv-q-body">${label}${tex(question.body)}</div>`;

  if (question.kind === "choice" && question.options.length > 0) {
    html += `<div class="ndv-q-options" style="--cols:${optionColumns(question)}">`;
    question.options.forEach((option, index) => {
      const correct = showAnswer && option.correct;
      html += `<div class="ndv-q-option${correct ? " is-correct" : ""}"><b class="ndv-q-letter">${optionLabel("choice", index)}</b> <span>${tex(option.text)}</span></div>`;
    });
    html += "</div>";
  }

  if (question.kind === "true-false" && question.options.length > 0) {
    html += '<table class="ndv-q-tf"><thead><tr><th></th><th>Đúng</th><th>Sai</th></tr></thead><tbody>';
    question.options.forEach((option, index) => {
      const statement = /^[a-d]\)\s*/.test(option.text) ? option.text.replace(/^[a-d]\)\s*/, "") : option.text;
      const mark = (yes: boolean) => (showAnswer && option.correct === yes ? '<span class="ndv-q-tick">✓</span>' : "");
      html += `<tr><td><b class="ndv-q-letter">${optionLabel("true-false", index)}</b> ${tex(statement)}</td><td>${mark(true)}</td><td>${mark(false)}</td></tr>`;
    });
    html += "</tbody></table>";
  }

  if (question.kind === "short") {
    html += `<div class="ndv-q-short">Đáp số: <span class="ndv-q-short-box">${showAnswer && question.shortAnswer ? tex(question.shortAnswer) : "&nbsp;"}</span></div>`;
  }

  if (question.sideFigure) {
    html = `<div class="ndv-immini"><div class="ndv-immini-text">${html}</div><div class="ndv-immini-fig">${tex(question.sideFigure)}</div></div>`;
  }

  if (reveal === "solution" && question.solution) {
    html += `<div class="ndv-q-solution"><b>Lời giải.</b> ${tex(question.solution)}</div>`;
  }

  return html;
}

/** The correct letters, for the answer key ("B", "Đ S S Đ", "2,5"). */
export function answerKey(source: string): string {
  const question = parseQuestion(source);
  if (question.kind === "choice") {
    const letters = question.options.map((option, index) => (option.correct ? String.fromCharCode(65 + index) : "")).filter(Boolean);
    return letters.join(", ") || "—";
  }
  if (question.kind === "true-false") return question.options.map((option) => (option.correct ? "Đ" : "S")).join(" ");
  if (question.kind === "short") return question.shortAnswer ?? "—";
  return "Tự luận";
}
