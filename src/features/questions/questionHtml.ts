import { latexToHtml } from "../../core/questions/latexHtml";
import { optionLabel, parseQuestion, type ParsedQuestion } from "../../core/questions/exParser";
import type { QuestionFigure } from "./questionStore";

export type RevealLevel = "none" | "answer" | "solution";

/** Rough visible length of an option, to choose 4, 2 or 1 columns like ex_test does. */
function visibleLength(text: string): number {
  return text
    .replace(/\\(frac|dfrac|tfrac)\{([^}]*)\}\{([^}]*)\}/g, "$2/$3")
    .replace(/\\[A-Za-z]+/g, "x")
    .replace(/[{}$^_\\]/g, "").length;
}

export function optionColumns(question: ParsedQuestion): number {
  if (question.kind === "true-false") return 1;
  if (question.columns && [1, 2, 4].includes(question.columns)) return question.columns;
  if (question.sideFigure) {
    const longestBeside = Math.max(0, ...question.options.map((option) => visibleLength(option.text)));
    return longestBeside <= 10 ? 2 : 1;
  }
  const longest = Math.max(0, ...question.options.map((option) => visibleLength(option.text)));
  if (question.options.some((option) => /\\hinhve|tikzpicture/.test(option.text))) return 2;
  return longest <= 14 ? 4 : longest <= 34 ? 2 : 1;
}

/** One question as HTML (number, statement, options, answer, solution). */
export function questionToHtml(source: string, number: number, figures: Readonly<Record<string, QuestionFigure>>, reveal: RevealLevel): string {
  const question = parseQuestion(source);
  const resolve = (id: string) => figures[id]?.svg ?? null;
  const tex = (text: string) => latexToHtml(text, resolve);
  const showAnswer = reveal !== "none";
  let html = `<div class="ndv-q-body"><b class="ndv-q-number">Câu ${number}.</b> ${tex(question.body)}</div>`;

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
