import JSZip from "jszip";

import { latexToHtml } from "../../core/questions/latexHtml";
import { columnRows, expandFactorCommands, factorColumnRows, factorTreeSvg, factorTreeTikz, listLabeler, parseTabular, parseTree, primeFactors, treeId, treeSvg } from "../../core/questions/latexExtras";
import { factorTreeId, latexToParagraphs } from "../../core/questions/latexRuns";
import { deckToDocx, texToOmml } from "../../features/questions/questionDocx";
import { deckToTex } from "../../features/questions/questionExport";
import { SNIPPET_GROUPS } from "../../features/questions/snippets";
import { assert, assertEqual } from "../assert";

const fill = (source: string) => source.replace("§{", "60{").replace("§", source.includes("\\phantich") ? "60" : "");

export async function runSnippetTests(): Promise<void> {
  // List labels (enumitem short labels and label=…)
  const labels = (option: string) => [0, 1, 3].map((i) => listLabeler(option)!(i)).join(" ");
  assertEqual(labels("a)"), "a) b) d)", "a)");
  assertEqual(labels("(a)"), "(a) (b) (d)", "(a)");
  assertEqual(labels("1)"), "1) 2) 4)", "1)");
  assertEqual(labels("i."), "i. ii. iv.", "i.");
  assertEqual(labels("label=\\alph*)"), "a) b) d)", "label=\\alph*)");
  assert(listLabeler(null) === null && listLabeler("itemsep=0pt") === null, "no label option");

  // tabular
  const table = parseTabular("{|c|ccc|}\n\\hline\n$x$ & $-\\infty$ & $1$ & $+\\infty$ \\\\\n\\hline\n$y$ & & $\\nearrow$ & \\\\\n\\hline\n");
  assert(table !== null, "tabular parsed");
  assertEqual(table!.rows.length, 2, "two rows");
  assertEqual(table!.align.length, 4, "four columns");
  assert(table!.vlines[0] === true && table!.vlines[1] === true && table!.vlines[2] === false && table!.vlines[4] === true, "vertical rules");
  assert(table!.hlines[0] === true && table!.hlines[1] === true && table!.hlines[2] === true, "horizontal rules");
  assertEqual(table!.rows[0]![1], "$-\\infty$", "cells keep math");

  // Prime factorisation
  assertEqual(primeFactors(60)!.join(","), "2,2,3,5", "60");
  assertEqual(primeFactors(97)!.join(","), "97", "a prime");
  assertEqual(primeFactors(1024)!.length, 10, "2^10");
  assert(primeFactors(1) === null && primeFactors(2.5) === null && primeFactors(2_000_000_000) === null, "invalid numbers");
  assertEqual(JSON.stringify(factorColumnRows(12)), "[[12,2],[6,2],[3,3],[1,null]]", "column rows");
  assertEqual((factorTreeSvg(60)!.match(/<circle/g) ?? []).length, 4, "tree: every prime circled");
  assertEqual((factorTreeSvg(7)!.match(/<circle/g) ?? []).length, 1, "tree of a prime: one circle");
  const tikz = factorTreeTikz(60)!;
  assert(tikz.indexOf("\\draw") > tikz.lastIndexOf("\\node"), "tikz: every node before the lines");

  // Hand-made diagrams: \sodocay{[…]} (forest bracket notation) and \sodocot{a & b \\ …}
  const tree = parseTree("[60 [6 [2] [3]] [10 [2] [$5$]]]")!;
  assertEqual(tree.label + ":" + tree.children.map((child) => child.label + "(" + child.children.map((leaf) => leaf.label).join(",") + ")").join(" "), "60:6(2,3) 10(2,5)", "bracket tree parsed");
  assertEqual(parseTree("60 [2] [30]")!.children.length, 2, "outer brackets optional");
  assert(parseTree("") === null, "empty tree");
  assertEqual((treeSvg(tree).match(/<circle/g) ?? []).length, 4, "hand-made tree: leaves circled");
  assertEqual((treeSvg(parseTree("[60 [ ] [ ]]")!).match(/<circle/g) ?? []).length, 2, "blank leaves for students still drawn");
  assertEqual(JSON.stringify(columnRows("60 & 2 \\\\ 30 & \\\\ 1 &")), JSON.stringify([["60", "2"], ["30", ""], ["1", ""]]), "column rows, blanks kept");
  const handHtml = latexToHtml("\\sodocot{60 & 2 \\\\ 30 & \\\\ 1 &} \\sodocay{[60 [6 [2] [3]] [10 [2] [5]]]}");
  assert(handHtml.includes("ndv-factor-column") && handHtml.includes("ndv-factor-tree") && !handHtml.includes("ndv-figure-missing"), "hand-made diagrams in the preview");
  const handTex = expandFactorCommands("\\sodocot{60 & 2 \\\\ 1 &}\n\\sodocay{[60 [6 [2] [3]] [10]]}");
  assert(handTex.startsWith("\\begin{tabular}{r|l}") && handTex.includes("\\node[draw,circle]") && !handTex.includes("sodoca"), ".tex: hand-made diagrams expanded");
  const handWord = latexToParagraphs("\\sodocot{60 & 2 \\\\ 1 &}\\sodocay{[6 [2] [3]]}");
  assert(handWord.some((p) => p.table?.rules === "factor") && handWord.some((p) => p.items.some((item) => item.kind === "figure" && item.id === treeId("[6 [2] [3]]"))), "Word: hand-made column table and tree picture");
  assert(expandFactorCommands("\\phantichcot{60}").startsWith("\\begin{tabular}{r|l}"), ".tex column = tabular");
  assert(expandFactorCommands("\\phantichcot{abc}").startsWith("%"), ".tex: bad number becomes a comment");

  // HTML preview
  const html = latexToHtml("\\begin{enumerate}[a)]\\item Một \\item Hai\\end{enumerate} $\\heva{x+y=1\\\\x-y=3}$ \\hoac{x=1\\\\x=2} \\phantichcot{60} \\phantichcay{60} \\columnbreak");
  assert(html.includes('<span class="ndv-li-label">a)</span>') && html.includes('<span class="ndv-li-label">b)</span>'), "labelled list");
  assert(!html.includes("katex-error") && !html.includes("ndv-tex-error"), "\\heva, \\hoac, \\columnbreak render without errors");
  assertEqual((html.match(/<tr>/g) ?? []).length, 5, "column diagram: 5 rows for 60");
  assert(html.includes("ndv-factor-tree") && /style="height:[\d.]+em/.test(html), "tree sized in em");
  assert(latexToHtml("\\phantichcot{}").includes("Gõ số cần phân tích"), "empty number: a hint");

  // Word reading (text after a block used to be lost)
  const around = latexToParagraphs("trước $$x^2$$ sau \\begin{center}giữa\\end{center} cuối");
  assertEqual(around.map((p) => p.items.map((item) => (item.kind === "text" ? item.text : item.kind)).join("")).join("|"), "trước|math|sau|giữa|cuối", "Word keeps the text after a display formula / center");
  const paragraphs = latexToParagraphs("\\begin{enumerate}[a)]\\item Một\\item Hai\\end{enumerate}\\begin{tabular}{|c|c|}\\hline 1 & 2\\\\\\hline\\end{tabular}\\phantichcot{12}\\phantichcay{12}");
  assertEqual(paragraphs.map((p) => p.prefix ?? "").filter(Boolean).join("|"), "a) |b) ", "Word list labels");
  assertEqual(paragraphs.filter((p) => p.table).map((p) => p.table!.rules).join(","), "grid,factor", "Word tables: grid and factor column");
  assert(paragraphs.some((p) => p.items.some((item) => item.kind === "figure" && item.id === factorTreeId(12))), "Word: tree as a picture");

  // align* in Word: a display formula whose = column is right / left aligned.
  const aligned = texToOmml("\\begin{align*}A &= 1+1\\\\&= 2\\end{align*}");
  assert(aligned !== null && aligned.includes('<m:mcJc m:val="right"/>') && aligned.includes('<m:mcJc m:val="left"/>'), "align* converts with right | left columns");

  // Every ready-made snippet: preview without errors, valid Word, .tex with the needed packages.
  const sources = SNIPPET_GROUPS.flatMap((group) => group.items.map((item) => fill(item.source)));
  for (const source of sources) {
    const out = latexToHtml(source);
    assert(!out.includes("katex-error") && !out.includes("ndv-tex-error") && !out.includes("ndv-figure-missing"), `snippet renders: ${source.slice(0, 40)}`);
  }
  const deck = { figures: {}, questions: [{ id: "s", source: `\\begin{ex}\nMẫu lệnh.\n${sources.join("\n\n")}\n\\end{ex}` }] };
  const tex = deckToTex(deck);
  assert(tex.includes("\\usepackage[shortlabels]{enumitem}") && tex.includes("\\usepackage{multicol}") && tex.includes("\\providecommand{\\heva}"), ".tex preamble has the packages");
  assert(!tex.includes("\\phantichcot") && !tex.includes("\\phantichcay") && tex.includes("\\begin{tikzpicture}"), ".tex: diagrams expanded");
  const docx = await deckToDocx(deck, { reveal: "solution" }, async () => ({ data: new Uint8Array([137, 80, 78, 71]), height: 10, width: 10 }));
  const document = await (await JSZip.loadAsync(docx)).file("word/document.xml")!.async("string");
  assert(document.includes("<w:tbl>") && document.includes('w:insideV w:val="single" w:sz="8"'), "Word: tables and the factor column rule");
  assert(!document.includes("undefined") && !document.includes("[Cần số"), "Word: no broken parts");
}
