import { assert, assertEqual } from "../assert";
import { exLayoutForTex, parseQuestion, questionNumbers, placeFigure, reorderOptions, splitExBlocks } from "../../core/questions/exParser";
import { latexToHtml } from "../../core/questions/latexHtml";
import { answerKey, optionColumns, questionToHtml } from "../../features/questions/questionHtml";
import { arrangeQuestions, deckToTex, scaleTikz } from "../../features/questions/questionExport";
import { blockIndexAt, deckToDocument, insideMath, numberBlocks } from "../../core/questions/deckText";
import { isEmptyDeck, useQuestionStore } from "../../features/questions/questionStore";
import { deckToDocx, texToOmml } from "../../features/questions/questionDocx";
import { latexToParagraphs } from "../../core/questions/latexRuns";
import JSZip from "jszip";
import { applyCompletion, applyTypingKey, completionPrefix, matchCompletions } from "../../features/questions/latexTyping";

const CHOICE = String.raw`\begin{ex}%[Đề KT 15']
	Cho tam giác $ABC$ vuông tại $A$, $AB=3$, $AC=4$. Độ dài $BC$ là
	\choice
	{$7$}
	{\True $5$}
	{$\sqrt{7}$}
	{$25$}
	\loigiai{ $BC=\sqrt{3^2+4^2}=5$. }
\end{ex}`;

/** Minimal XML well-formedness check: balanced tags and no stray '<' or '&'. */
function isWellFormed(xml: string): boolean {
  const stack: string[] = [];
  const re = /<(\/?)([\w:-]+)(?:\s+[\w:-]+="[^"<]*")*\s*(\/?)>|<|&(?!(?:lt|gt|amp|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    if (!m[2]) return false;
    if (m[3]) continue;
    if (m[1]) { if (stack.pop() !== m[2]) return false; } else stack.push(m[2]);
  }
  return stack.length === 0;
}

export async function runQuestionDocxTests(): Promise<void> {
  assert(texToOmml("\\dfrac{a}{b}")?.includes("<m:f>") === true, "fraction becomes a Word equation");
  // Word refuses the whole file on any of these, so check formulas that used to break it.
  for (const tex of ["x<1", "a>b", "a\\le b", "\\overset{\\frown}{AB}", "\\displaystyle\\sum_{k=1}^{n}k=2", "\\int_0^1 x\\,dx=\\dfrac12", "\\text{với } x\\in\\mathbb{R}", "\\mathrm{C}_n^k"]) {
    const omml = texToOmml(tex);
    assert(omml !== null, `${tex} converts`);
    assert(isWellFormed(omml!), `${tex} gives well-formed XML`);
    assert(!omml!.includes("undefined"), `${tex} has no undefined values`);
    assert(!/<m:argPr>/.test(omml!), `${tex} has no <m:argPr>`);
    assert(!/<m:t[^>]*>[^<]*<m:/.test(omml!), `${tex} keeps elements out of <m:t>`);
    assert(!/m:pos="/.test(omml!), `${tex} has no m:pos attribute`);
    assert(!/<w:rPr>(?:(?!<\/w:rPr>).)*<\/w:rPr><m:rPr>/.test(omml!), `${tex}: m:rPr comes before w:rPr`);
  }
  assert(texToOmml("x<1")!.includes("&lt;"), "< is escaped");
  const paragraphs = latexToParagraphs("Cho $x^2$ và \\textbf{đậm}.\n\n$$y=1$$");
  assertEqual(paragraphs.length, 2, "blank line / display math split paragraphs");
  assert(paragraphs[0]!.items.some((item) => item.kind === "math") && paragraphs[0]!.items.some((item) => item.kind === "text" && item.bold === true), "text, bold and math runs");
  const deck = { figures: { H1: { id: "H1", objects: {}, svg: "<svg/>", tikz: "" } }, questions: [{ id: "a", source: CHOICE }, { id: "b", source: String.raw`\begin{ex}\immini{Hình bên. \choice{\True $1$}{$2$}{$3$}{$4$}}{\hinhve{H1}}\end{ex}` }] };
  const bytes = await deckToDocx(deck, { code: "101", reveal: "none" }, async () => ({ data: new Uint8Array([137, 80, 78, 71]), height: 10, width: 10 }));
  const zip = await JSZip.loadAsync(bytes);
  const xml = await zip.file("word/document.xml")!.async("string");
  assert(xml.includes("<m:oMath") && xml.includes("<wp:inline") && xml.includes("MÃ ĐỀ 101") && xml.includes("ĐÁP ÁN"), "docx has equations, the figure, code and key");
  assert(zip.file("word/media/image1.png") !== null, "figure image stored");

  // The size chosen in the exam reaches Word: twice the scale → twice the picture width.
  const centered = (scale?: number) => ({ figures: { H1: { id: "H1", objects: {}, svg: "<svg/>", tikz: "", ...(scale ? { scale } : {}) } }, questions: [{ id: "c", source: String.raw`\begin{ex} Hình. \begin{center}\hinhve{H1}\end{center} \end{ex}` }] });
  const widthOf = async (scale?: number) => {
    const out = await deckToDocx(centered(scale), { reveal: "none" }, async () => ({ data: new Uint8Array([137, 80, 78, 71]), height: 10, width: 10 }));
    const doc = await (await JSZip.loadAsync(out)).file("word/document.xml")!.async("string");
    return Number(/<wp:extent cx="(\d+)"/.exec(doc)?.[1]);
  };
  const normal = await widthOf();
  const half = await widthOf(0.5);
  assert(normal > 0 && Math.abs(half - normal / 2) < 2, "Word figure width follows the chosen scale");
  assert((await widthOf(2.5)) <= Math.round((9638 / 15) * 9525), "a big scale never exceeds the text width");
}

export function runQuestionTests(): void {
  const q = parseQuestion(CHOICE);
  assertEqual(q.kind, "choice", "\\choice is a multiple-choice question");
  assertEqual(q.options.length, 4, "four options");
  assert(q.options[1]!.correct && !q.options[0]!.correct, "\\True marks option B");
  assertEqual(q.options[1]!.text, "$5$", "\\True is removed from the option text");
  assert(q.solution?.includes("BC=") === true, "\\loigiai is read");
  assert(!q.body.includes("Đề KT"), "% comments are dropped");
  assertEqual(answerKey(CHOICE), "B", "answer key letter");
  assertEqual(optionColumns(q), 4, "short options go on one row");

  // \begin{ex}[n]: n rows of options (default: one row of 4)
  const two = String.raw`\begin{ex}[2] Tính. \choice{$-3;-7;0;5$}{\True $7$}{$0$}{$5$} \end{ex}`;
  const pq2 = parseQuestion(two);
  assertEqual(optionColumns(pq2), 2, "\\begin{ex}[2] → 2 rows (2 per row)");
  assert(!pq2.body.includes("[2]"), "[2] is not shown in the statement");
  assertEqual(optionColumns(parseQuestion(two.replace("[2]", "[4]"))), 1, "\\begin{ex}[4] → one option per row");
  assertEqual(optionColumns(parseQuestion(two.replace("[2]", ""))), 4, "no [n] → one row of 4");
  assertEqual(optionColumns(parseQuestion(two.replace("\\choice", "\\choice[4]"))), 4, "\\choice[k] wins over [n]");
  assertEqual(optionColumns(parseQuestion(String.raw`\begin{ex}[2] Tính. \choiceTF {\True a} {b} {c} {d} \end{ex}`)), 1, "true/false stays a table");
  const forTex = exLayoutForTex(two);
  assert(forTex.startsWith("\\begin{ex} Tính.") && forTex.includes("\\choice[2]{"), "tex export: \\begin{ex}[2] → \\choice[2]");
  assertEqual(exLayoutForTex(two.replace("[2]", "[4]")).includes("\\choice[1]{"), true, "tex export: [4] → \\choice[1]");
  assertEqual(exLayoutForTex(two.replace("[2]", "")), two.replace("[2]", ""), "tex export leaves plain blocks alone");

  const tf = parseQuestion(String.raw`\begin{ex} Xét. \choiceTF {\True a) $x>0$} {b) y} {c) z} {\True d) t} \end{ex}`);
  assertEqual(tf.kind, "true-false", "\\choiceTF");
  assertEqual(answerKey(String.raw`\begin{ex} X \choiceTF {\True a} {b} {c} {\True d} \end{ex}`), "Đ S S Đ", "true/false key");

  const short = parseQuestion(String.raw`\begin{ex} Tính. \shortans[oly]{$2{,}5$} \end{ex}`);
  assertEqual(short.kind, "short", "\\shortans");
  assertEqual(short.shortAnswer, "$2{,}5$", "short answer with optional argument");

  assertEqual(splitExBlocks(`${CHOICE}\n\n${CHOICE}`).length, 2, "a pasted exam splits into blocks");

  const reordered = reorderOptions(CHOICE, [1, 0, 2, 3]);
  assertEqual(answerKey(reordered), "A", "shuffling options moves the answer");

  const html = questionToHtml(CHOICE, 3, {}, "none");
  assert(html.includes("Câu 3."), "question number");
  assert(html.includes("katex"), "math is typeset");
  assert(!html.includes("is-correct"), "answer hidden when not revealed");
  assert(questionToHtml(CHOICE, 1, {}, "answer").includes("is-correct"), "answer highlighted when revealed");
  assert(!questionToHtml(CHOICE, 1, {}, "answer").includes("Lời giải"), "solution only at the last step");
  assert(questionToHtml(CHOICE, 1, {}, "solution").includes("Lời giải"), "solution shown");

  const text = latexToHtml(String.raw`\textbf{Đậm} <b> 50\% \immini{A}{\hinhve{H1}}`, (id) => (id === "H1" ? "<svg id='h1'></svg>" : null));
  assert(text.includes("<b>Đậm</b>"), "\\textbf");
  assert(text.includes("&lt;b&gt;"), "plain text is escaped");
  assert(text.includes("50%"), "\\%");
  assert(text.includes("ndv-immini") && text.includes("id='h1'"), "\\immini with a figure");

  const deck = { figures: { H1: { id: "H1", objects: {}, svg: "<svg/>", tikz: "\\begin{tikzpicture}\\draw (0,0)--(1,1);\\end{tikzpicture}" } }, questions: [{ id: "a", source: CHOICE }, { id: "b", source: String.raw`\begin{ex} Hình \hinhve{H1} \shortans{1} \end{ex}` }] };
  const tex = deckToTex(deck, { code: "101", shuffleOptions: true, shuffleQuestions: true });
  assert(tex.includes("\\usepackage{ex_test}") && tex.includes("\\usepackage[utf8]{vietnam}"), "ex_test document");
  assert(tex.includes("\\draw (0,0)--(1,1)") && !tex.includes("\\hinhve"), "figures become TikZ");
  assert(tex.includes("MÃ ĐỀ 101") && tex.includes("Đáp án"), "code and answer key");
  assertEqual(arrangeQuestions(deck, { code: "101", shuffleOptions: true, shuffleQuestions: true }).join("|"), arrangeQuestions(deck, { code: "101", shuffleOptions: true, shuffleQuestions: true }).join("|"), "same code, same shuffle");

  // \immini{đề + \choice…}{hình}: options stay readable, the figure goes beside.
  const side = parseQuestion(String.raw`\begin{ex}\immini{Tính góc $A$. \choice {\True $30^\circ$}{$45^\circ$}{$60^\circ$}{$90^\circ$}}{\hinhve{H1}} \loigiai{x}\end{ex}`);
  assertEqual(side.kind, "choice", "options inside \\immini are found");
  assertEqual(side.options.length, 4, "four options inside \\immini");
  assertEqual(side.sideFigure, "\\hinhve{H1}", "the figure of \\immini");
  assertEqual(side.body, "Tính góc $A$.", "statement inside \\immini");
  assert(questionToHtml(String.raw`\begin{ex}\immini{Đề \choice{a}{b}{c}{d}}{\hinhve{H1}}\end{ex}`, 1, { H1: { id: "H1", objects: {}, svg: "<svg id='f'></svg>", tikz: "" } }, "none").includes("id='f'"), "side figure rendered");

  const placedSide = placeFigure(CHOICE, "H7", "side");
  const parsedSide = parseQuestion(placedSide);
  assertEqual(parsedSide.sideFigure, "\\hinhve{H7}", "placing beside wraps the question in \\immini");
  assertEqual(answerKey(placedSide), "B", "answer kept after placing a figure");
  assert(parsedSide.solution !== null, "solution stays outside \\immini");
  const replaced = placeFigure(placedSide, "H8", "side");
  assert(replaced.includes("H8") && !replaced.includes("H7"), "placing again replaces the figure beside");
  const centered = placeFigure(CHOICE, "H9", "center");
  assert(parseQuestion(centered).body.includes("\\hinhve{H9}"), "centered figure goes into the statement");
  assert(parseQuestion(placeFigure(CHOICE, "H5", "cursor", CHOICE.length)).body.includes("H5"), "a cursor after \\end{ex} falls back to the statement");

  // Whole-exam text: numbered "% Câu k", cursor → question, math detection for the keyboard.
  const doc = deckToDocument([CHOICE, "\\begin{ex} Hai \\end{ex}"]);
  assert(doc.startsWith("% Câu 1\n\\begin{ex}") && doc.includes("% Câu 2\n\\begin{ex} Hai"), "numbered whole-exam text");
  assertEqual(splitExBlocks(doc).length, 2, "the numbered text splits back into two questions");
  assertEqual(blockIndexAt(doc, doc.indexOf("Hai")), 1, "cursor in the second block");
  assert(numberBlocks("% Câu 9\n\\begin{ex}a\\end{ex}").startsWith("% Câu 1"), "renumbering");
  assert(insideMath("Cho $x+", 6) && !insideMath("Cho $x$ và ", 10), "inside / outside $…$");
  assert(deckToTex({ figures: {}, questions: [{ id: "a", source: CHOICE }] }).includes("% Câu 1\n\\begin{ex}"), ".tex marks each question with % Câu k");

  // Deleting a figure removes it from the questions that used it.
  const qs = useQuestionStore.getState();
  qs.loadDeck({ figures: { H1: { id: "H1", objects: {}, svg: "", tikz: "" } }, questions: [{ id: "x", source: "\\begin{ex} A\n\t\\begin{center}\\hinhve{H1}\\end{center}\n\t\\immini{B}{\\hinhve{H1}} \\end{ex}" }] });
  useQuestionStore.getState().removeFigure("H1");
  const after = useQuestionStore.getState();
  assert(!after.figures.H1 && !after.questions[0]!.source.includes("hinhve") && !after.questions[0]!.source.includes("center"), "figure and its references removed");

  // Only \begin{ex} blocks are numbered; plain text in between keeps no "Câu k".
  assertEqual(JSON.stringify(questionNumbers(["ty", CHOICE, "% \\begin{ex} trong ghi chú", CHOICE])), JSON.stringify([null, 1, null, 2]), "numbers count questions only");
  assert(!questionToHtml("ty", null, {}, "none").includes("Câu"), "plain text: no Câu label");
  assert(questionToHtml(CHOICE, 2, {}, "none").includes("Câu 2."), "question keeps its label");
  const mixedTex = deckToTex({ figures: {}, questions: [{ id: "t", source: "Phần I. Trắc nghiệm" }, { id: "q", source: CHOICE }] });
  assert(mixedTex.includes("Phần I. Trắc nghiệm") && mixedTex.includes("% Câu 1\n") && !mixedTex.includes("% Câu 2"), ".tex numbers only the question");
  assert(mixedTex.includes("Câu 1: ") && !mixedTex.includes("Câu 2: "), ".tex answer key skips plain text");

  // Deleting every question leaves an empty exam; adding then starts again from question 1.
  useQuestionStore.getState().loadDeck({ figures: {}, questions: [{ id: "e1", source: CHOICE }, { id: "e2", source: CHOICE }] });
  useQuestionStore.getState().remove("e1");
  useQuestionStore.getState().remove("e2");
  const emptied = useQuestionStore.getState();
  assert(emptied.questions.length === 1 && emptied.questions[0]!.source === "" && isEmptyDeck(emptied.questions), "no sample question after deleting all");
  const added = useQuestionStore.getState().add(CHOICE);
  assert(useQuestionStore.getState().questions.length === 1 && useQuestionStore.getState().questions[0]!.id === added, "first added question replaces the blank slot");
  useQuestionStore.getState().loadDeck({ figures: {}, questions: [] });
  assert(isEmptyDeck(useQuestionStore.getState().questions), "loading an empty deck stays empty");
  useQuestionStore.getState().importText([CHOICE]);
  assertEqual(useQuestionStore.getState().questions.length, 1, "pasting into an empty exam drops the blank slot");
  assert(!isEmptyDeck([{ source: "" }, { source: CHOICE }]), "a deck with text is not empty");

  // Figure size: − / + in the preview, kept when the figure is updated, clamped, used by .tex.
  const fig = { objects: {}, svg: '<svg class="ndv-figure-svg" viewBox="0 0 10 10"></svg>', tikz: "\\begin{tikzpicture}[line join=round]\n\\draw (0,0)--(1,1);\n\\end{tikzpicture}" };
  const store = useQuestionStore.getState();
  store.loadDeck({ figures: {}, questions: [{ id: "s", source: "\\begin{ex} Hình \\hinhve{H1} \\end{ex}" }] });
  const figId = useQuestionStore.getState().saveFigure(fig);
  useQuestionStore.getState().setFigureScale(figId, 1.3);
  assertEqual(useQuestionStore.getState().figures[figId]!.scale, 1.3, "figure scale stored");
  useQuestionStore.getState().saveFigure(fig, figId);
  assertEqual(useQuestionStore.getState().figures[figId]!.scale, 1.3, "updating the figure keeps its size");
  useQuestionStore.getState().setFigureScale(figId, 9);
  assertEqual(useQuestionStore.getState().figures[figId]!.scale, 2.5, "scale is capped");
  useQuestionStore.getState().setFigureScale(figId, 0.2);
  assertEqual(useQuestionStore.getState().figures[figId]!.scale, 0.4, "scale has a minimum");
  const figures = useQuestionStore.getState().figures;
  const editorHtml = questionToHtml(useQuestionStore.getState().questions[0]!.source, 1, figures, "none", { figureTools: true });
  assert(editorHtml.includes(`data-figure="${figId}"`) && editorHtml.includes("--fig-scale:0.4") && editorHtml.includes('data-fig-act="open"') && editorHtml.includes("40%"), "editor preview: sized figure with zoom / open buttons");
  const presentHtml = questionToHtml(useQuestionStore.getState().questions[0]!.source, 1, figures, "none");
  assert(presentHtml.includes("--fig-scale:0.4") && !presentHtml.includes("ndv-fig-tools"), "presenter: sized figure, no buttons");
  assert(scaleTikz(fig.tikz, 0.4).startsWith("\\begin{tikzpicture}[scale=0.4, line join=round]"), ".tex: scale added to the tikzpicture options");
  assertEqual(scaleTikz("\\begin{tikzpicture}\n\\end{tikzpicture}", 1.5), "\\begin{tikzpicture}[scale=1.5]\n\\end{tikzpicture}", ".tex: scale on a tikzpicture without options");
  assertEqual(scaleTikz(fig.tikz, 1), fig.tikz, ".tex: unchanged at 100%");
  assert(deckToTex({ figures, questions: useQuestionStore.getState().questions }).includes("[scale=0.4, "), "deck .tex uses the figure size");
}

export function runLatexTypingTests(): void {
  const at = (value: string, cursor: number) => ({ end: cursor, start: cursor, value });
  const typed = applyTypingKey(at("x = ", 4), "(")!;
  assertEqual(typed.value, "x = ()", "( adds )");
  assertEqual(typed.start, 5, "cursor between the brackets");
  assertEqual(applyTypingKey(at("x = ()", 5), ")")!.value, "x = ()", "typing ) before ) steps over it");
  assertEqual(applyTypingKey(at("a ", 2), "$")!.value, "a $$", "$ pairs");
  assertEqual(applyTypingKey(at("a $x$", 4), "$")!.start, 5, "closing $ steps over");
  assertEqual(applyTypingKey(at("\\frac", 5), "{")!.value, "\\frac{}", "{ adds }");
  assertEqual(applyTypingKey(at("\\", 1), "{")!.value, "\\{\\}", "\\{ pairs with \\}");
  assertEqual(applyTypingKey({ end: 3, start: 0, value: "abc" }, "(")!.value, "(abc)", "brackets wrap the selection");
  assertEqual(applyTypingKey(at("()", 1), "Backspace")!.value, "", "Backspace removes an empty pair");
  assert(applyTypingKey(at("abc", 0), "(") === null, "no pair before a word");
  const env = applyTypingKey(at("\t\\begin{cases}", 14), "Enter")!;
  assertEqual(env.value, "\t\\begin{cases}\n\t\t\n\t\\end{cases}", "Enter after \\begin adds \\end with indentation");
  assertEqual(applyTypingKey(at("\tab", 3), "Enter")!.value, "\tab\n\t", "Enter keeps indentation");
  assertEqual(completionPrefix("Cho $\\dfr", 9), "dfr", "prefix after backslash");
  assertEqual(completionPrefix("a\\\\b", 4), null, "\\\\ is a line break, not a command");
  assertEqual(matchCompletions("dfr")[0]?.name, "dfrac", "\\dfr suggests \\dfrac");
  assertEqual(matchCompletions("Del")[0]?.name, "Delta", "case-sensitive match first");
  assertEqual(matchCompletions("beg", true)[0]?.name, "begin{cases}", "inside $…$ math environments come first");
  assertEqual(matchCompletions("beg", false)[0]?.name, "begin{ex}", "outside $…$ the question frame comes first");
  const done = applyCompletion(at("$\\sq$", 4), "sq", matchCompletions("sq")[0]!);
  assertEqual(done.value, "$\\sqrt{}$", "completion replaces the typed command");
  assertEqual(done.start, 7, "cursor inside the braces");
}
