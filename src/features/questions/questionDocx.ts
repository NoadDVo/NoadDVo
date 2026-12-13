import JSZip from "jszip";
import katex from "katex";
import { mml2omml } from "mathml2omml";

import { isExSource, optionLabel, parseQuestion, questionNumbers } from "../../core/questions/exParser";
import { commandArgs, factorTreeSvg, KATEX_MACROS, parseFactorArg, parseTree, treeId, treeSvg } from "../../core/questions/latexExtras";
import { factorTreeId, latexToParagraphs, type Inline, type Paragraph } from "../../core/questions/latexRuns";
import { arrangeQuestions, type TexExportOptions } from "./questionExport";
import { answerKey, optionColumns } from "./questionHtml";
import type { ParsedQuestion } from "../../core/questions/exParser";
import type { QuestionDeck } from "./questionStore";

/**
 * The exam as a Word document (.docx): Vietnamese text, equations as real Word
 * equations (editable with Equation), figures as pictures, options laid out in
 * columns, true/false tables, optional answers and solutions, answer key.
 */
export type FigureImage = { readonly data: Uint8Array; readonly width: number; readonly height: number };
/** A picture for the document: its size factor (figures) or a fixed width in px (factor trees). */
type DocImage = FigureImage & { readonly scale?: number; readonly widthPx?: number };
export type Rasterize = (svg: string) => Promise<FigureImage | null>;
export type DocxOptions = TexExportOptions & { readonly reveal: "none" | "answer" | "solution" };

const TEXT_WIDTH = 9638; // A4, 2 cm margins, in twips
const EMU_PER_PX = 9525;
const esc = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

type Run = { readonly bold?: boolean; readonly italic?: boolean; readonly underline?: boolean; readonly color?: string };
function run(text: string, style: Run = {}): string {
  // Word requires this order inside w:rPr: b, i, color, u.
  const props = `${style.bold ? "<w:b/>" : ""}${style.italic ? "<w:i/>" : ""}${style.color ? `<w:color w:val="${style.color}"/>` : ""}${style.underline ? '<w:u w:val="single"/>' : ""}`;
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

/**
 * mathml2omml leaves a few things Word refuses (it is stricter than LibreOffice):
 * attributes with the value "undefined", <m:nor/> together with <m:sty>, and an
 * empty <w:rPr/> before <m:rPr> (wrong order). Clean them up.
 */
/** mathml2omml leaves the siblings after an n-ary operator (∑, ∫) as bare text inside <m:e>;
 * wrap any text that is not inside <m:t> into its own math run. */
export function wrapStrayText(omml: string): string {
  let depthInT = 0;
  return omml.replace(/(<[^>]+>)|([^<]+)/g, (_all, tag: string | undefined, text: string | undefined) => {
    if (tag) {
      if (/^<m:t[\s>]/.test(tag) && !tag.endsWith("/>")) depthInT++;
      else if (tag === "</m:t>") depthInT = Math.max(0, depthInT - 1);
      return tag;
    }
    const t = text ?? "";
    if (depthInT > 0 || !t.trim()) return t;
    return `<m:r><m:t xml:space="preserve">${t}</m:t></m:r>`;
  });
}

export function sanitizeOmml(omml: string): string {
  return wrapStrayText(omml)
    .replace(/<m:\w+ m:val="undefined"\/>/g, "")
    // <m:argPr> may only hold <m:argSz>; the scrLvl it gets is the default anyway.
    .replace(/<m:argPr>(?:(?!<\/m:argPr>).)*<\/m:argPr>/g, "")
    .replace(/<w:rPr\/>/g, "")
    // <m:chr m:val="x" m:pos="top"/> → position belongs in its own <m:pos> element
    .replace(/<m:chr m:val="([^"]*)" m:pos="(\w+)"\/>/g, '<m:chr m:val="$1"/><m:pos m:val="$2"/>')
    .replace(/(<w:rPr>(?:(?!<\/w:rPr>).)*<\/w:rPr>)(<m:rPr>(?:(?!<\/m:rPr>).)*<\/m:rPr>)/g, "$2$1")
    .replace(/<m:rPr>((?:(?!<\/m:rPr>).)*)<\/m:rPr>/g, (_match, inner: string) => {
      const cleaned = inner.includes("<m:nor/>") ? inner.replace(/<m:sty m:val="\w+"\/>/g, "").replace(/<m:scr m:val="\w+"\/>/g, "") : inner;
      return cleaned ? `<m:rPr>${cleaned}</m:rPr>` : "";
    });
}

/** KaTeX wraps some constructs (e.g. \overset) in token elements like <mi><mover>…</mover></mi>;
 * token elements may only hold text, so turn any token that contains child elements into <mrow>. */
export function unwrapTokenElements(mathml: string): string {
  const tokens = new Set(["mi", "mo", "mn", "mtext", "ms"]);
  const tagRe = /<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>/g;
  const stack: { name: string; start: number; nameEnd: number; hasChild: boolean }[] = [];
  const renames: { at: number; len: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(mathml))) {
    const closing = m[1] ?? "";
    const name = m[2] ?? "";
    const selfClosing = m[4] ?? "";
    if (closing) {
      const open = stack.pop();
      if (open && open.hasChild && tokens.has(open.name)) {
        renames.push({ at: open.start + 1, len: open.name.length });
        renames.push({ at: m.index + 2, len: name.length });
      }
      continue;
    }
    const parent = stack[stack.length - 1];
    if (parent) parent.hasChild = true;
    if (!selfClosing) stack.push({ name, start: m.index, nameEnd: m.index + 1 + name.length, hasChild: false });
  }
  renames.sort((x, y) => y.at - x.at);
  let out = mathml;
  for (const r of renames) {
    const end = out.indexOf(">", r.at);
    // drop token-only attributes (lspace, mathvariant…) along with the rename
    const isClose = out[r.at - 1] === "/";
    out = out.slice(0, r.at) + "mrow" + (isClose ? out.slice(r.at + r.len) : out.slice(end));
  }
  return out;
}

/**
 * mathml2omml centres every column of a matrix; align / aligned / cases need their own
 * alignment (right | left …) so the = signs line up. Takes it from the MathML tables, in order.
 */
export function alignMatrixColumns(omml: string, mathml: string): string {
  const aligns = [...mathml.matchAll(/<mtable\b([^>]*)>/g)].map((match) => /columnalign="([^"]*)"/.exec(match[1] ?? "")?.[1]?.trim().split(/\s+/) ?? null);
  let k = 0;
  return omml.replace(/<m:mcs>[\s\S]*?<\/m:mcs>/g, (block) => {
    const columns = aligns[k];
    k += 1;
    const count = Number(/<m:count m:val="(\d+)"\/>/.exec(block)?.[1] ?? 0);
    if (!columns || count === 0 || columns.every((value) => value === "center")) return block;
    const jc = (value: string) => (value === "right" || value === "left" ? value : "center");
    const cells = Array.from({ length: count }, (_, c) => `<m:mc><m:mcPr><m:count m:val="1"/><m:mcJc m:val="${jc(columns[c % columns.length]!)}"/></m:mcPr></m:mc>`);
    return `<m:mcs>${cells.join("")}</m:mcs>`;
  });
}

export function texToOmml(tex: string): string | null {
  try {
    const render = (displayMode: boolean) => katex.renderToString(tex, { displayMode, macros: { ...KATEX_MACROS }, output: "mathml", strict: "ignore", throwOnError: true });
    let html: string;
    try {
      html = render(false);
    } catch {
      // align*, gather… exist only as display formulas.
      html = render(true);
    }
    const mathml = /<math[\s\S]*<\/math>/.exec(html)?.[0];
    if (!mathml) return null;
    // mathml2omml decodes &lt; &gt; &amp; but never re-escapes them, which yields
    // broken XML (Word refuses the file). Shield them with private-use characters.
    const shielded = unwrapTokenElements(mathml)
      .replace(/<annotation[\s\S]*?<\/annotation>/g, "")
      .replace(/&lt;|&#60;|&#x3[cC];/g, "\uE000")
      .replace(/&gt;|&#62;|&#x3[eE];/g, "\uE001")
      .replace(/&amp;|&#38;|&#x26;/g, "\uE002");
    const omml = mml2omml(shielded).replace(/\uE000/g, "&lt;").replace(/\uE001/g, "&gt;").replace(/\uE002/g, "&amp;");
    return alignMatrixColumns(sanitizeOmml(omml), shielded);
  } catch {
    return null;
  }
}

/** Rough visible length of an option. */
function visibleLength(text: string): number {
  return text
    .replace(/\\(frac|dfrac|tfrac)\{([^}]*)\}\{([^}]*)\}/g, "$2/$3")
    .replace(/\\[A-Za-z]+/g, "x")
    .replace(/[{}$^_\\]/g, "").length;
}

/** Word tables cannot reflow, so without \begin{ex}[n] / \choice[k] pick 4, 2 or 1 columns like ex_test. */
export function docxColumns(question: ParsedQuestion): number {
  if (question.kind === "true-false" || question.columns) return optionColumns(question);
  const longest = Math.max(0, ...question.options.map((option) => visibleLength(option.text)));
  if (question.options.some((option) => /\\hinhve|tikzpicture/.test(option.text))) return 2;
  if (question.sideFigure) return longest <= 10 ? 2 : 1;
  return longest <= 14 ? 4 : longest <= 34 ? 2 : 1;
}

class DocBuilder {
  readonly media: { readonly name: string; readonly data: Uint8Array }[] = [];
  readonly rels: string[] = [];
  private readonly figureRel = new Map<string, { rId: string; image: FigureImage }>();
  private drawingId = 0;

  constructor(private readonly images: ReadonlyMap<string, DocImage>) {}

  private picture(id: string, maxWidthPx: number): string {
    const image = this.images.get(id);
    if (!image) return run(`[hình ${id}]`, { italic: true });
    let rel = this.figureRel.get(id);
    if (!rel) {
      const index = this.media.length + 1;
      const rId = `rIdImg${index}`;
      this.media.push({ data: image.data, name: `image${index}.png` });
      this.rels.push(`<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${index}.png"/>`);
      rel = { image, rId };
      this.figureRel.set(id, rel);
    }
    // Every figure at the same printed size (it is rasterised at high resolution), times the
    // size chosen in the exam, never wider than the text column (≈ 640 px).
    const target = Math.min(image.widthPx ?? maxWidthPx * (image.scale ?? 1), TEXT_WIDTH / 15);
    const scale = target / rel.image.width;
    const cx = Math.round(rel.image.width * scale * EMU_PER_PX);
    const cy = Math.round(rel.image.height * scale * EMU_PER_PX);
    this.drawingId += 1;
    const n = this.drawingId;
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Hinh ${n}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="${id}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rel.rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }

  inline(items: readonly Inline[], figureWidth = 330): string {
    return items
      .map((item) => {
        if (item.kind === "text") return run(item.text, item);
        if (item.kind === "break") return "<w:r><w:br/></w:r>";
        if (item.kind === "figure") return this.picture(item.id, figureWidth);
        const omml = texToOmml(item.tex);
        return omml ?? run(item.tex, { italic: true });
      })
      .join("");
  }

  paragraph(content: string, options: { readonly align?: "center" | "right"; readonly after?: number; readonly keepNext?: boolean } = {}): string {
    const props = `${options.keepNext ? "<w:keepNext/>" : ""}<w:spacing w:after="${options.after ?? 60}"/>${options.align ? `<w:jc w:val="${options.align}"/>` : ""}`;
    return `<w:p><w:pPr>${props}</w:pPr>${content}</w:p>`;
  }

  paragraphs(list: readonly Paragraph[], lead = "", figureWidth = 330): string[] {
    if (list.length === 0) return lead ? [this.paragraph(lead)] : [];
    return list.flatMap((paragraph, index) => {
      if (paragraph.table) {
        const table = paragraph.table;
        const columns = table.align.length;
        // Narrow columns for short content (signs, numbers); never wider than the text.
        const width = Math.min(Math.floor(TEXT_WIDTH / columns), table.rules === "factor" ? 1100 : 1900);
        const cells = table.rows.map((row) =>
          row.map((cell, c) => {
            const align = table.align[c] === "left" ? undefined : table.align[c];
            return cell.length === 0 ? this.paragraph("", { after: 0, ...(align ? { align } : {}) }) : cell.map((item) => this.paragraph(this.inline(item.items, 200), { after: 0, ...(align ? { align } : {}) })).join("");
          }),
        );
        const block = this.table(cells, Array.from({ length: columns }, () => width), table.rules === "none" ? false : table.rules === "grid" ? true : "factor", true);
        // A question that starts with a table still shows "Câu k." first.
        return index === 0 && lead ? [this.paragraph(lead), block] : [block];
      }
      const display = paragraph.items.length === 1 && paragraph.items[0]?.kind === "math" && paragraph.items[0].display;
      const displayTex = display ? (paragraph.items[0] as { tex: string }).tex : "";
      const displayOmml = display ? texToOmml(displayTex) : null;
      // A formula Word cannot take stays as text (a run may not sit inside <m:oMathPara>).
      const body = display ? (displayOmml ? `<m:oMathPara>${displayOmml}</m:oMathPara>` : run(displayTex, { italic: true })) : this.inline(paragraph.items, figureWidth);
      const prefix = paragraph.prefix ? run(paragraph.prefix) : "";
      return this.paragraph(`${index === 0 ? lead : ""}${prefix}${body}`, paragraph.align ? { align: paragraph.align } : {});
    });
  }

  table(rows: readonly (readonly string[])[], widths: readonly number[], borders: boolean | "factor", center = false): string {
    // "factor": only the vertical rule between the columns (the column diagram of a factorisation).
    const edges = ["top", "left", "bottom", "right", "insideH", "insideV"]
      .map((edge) => {
        const on = borders === "factor" ? edge === "insideV" : borders;
        return `<w:${edge} w:val="${on ? "single" : "nil"}" w:sz="${borders === "factor" ? 8 : 4}" w:space="0" w:color="${borders === "factor" ? "000000" : "808080"}"/>`;
      })
      .join("");
    const grid = widths.map((width) => `<w:gridCol w:w="${width}"/>`).join("");
    const body = rows
      // A cell must end with a paragraph (Word / LibreOffice drop the layout otherwise).
      .map((cells) => `<w:tr>${cells.map((cell, index) => `<w:tc><w:tcPr><w:tcW w:w="${widths[index]}" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr>${cell}${!cell || cell.endsWith("</w:tbl>") ? this.paragraph("", { after: 0 }) : ""}</w:tc>`).join("")}</w:tr>`)
      .join("");
    return `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/>${center ? '<w:jc w:val="center"/>' : ""}<w:tblBorders>${edges}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${body}</w:tbl>`;
  }

  /** Flattens an option's paragraphs into one line (breaks between them). */
  optionInline(text: string): string {
    const list = latexToParagraphs(text);
    return list.map((paragraph) => this.inline(paragraph.items, 200)).join("<w:r><w:br/></w:r>");
  }

  question(source: string, number: number | null, reveal: DocxOptions["reveal"], width: number): string {
    const question = parseQuestion(source);
    const showAnswer = reveal !== "none";
    const lead = number === null ? "" : run(`Câu ${number}. `, { bold: true, color: "1F3A93" });
    const parts: string[] = [];
    const figureWidth = question.sideFigure ? 200 : 330;
    const inner = question.sideFigure ? Math.round(width * 0.62) - 120 : width;
    parts.push(...this.paragraphs(latexToParagraphs(question.body), lead, figureWidth));

    if (question.kind === "choice" && question.options.length > 0) {
      const columns = docxColumns(question);
      const cells = question.options.map((option, index) => {
        const correct = showAnswer && option.correct;
        return this.paragraph(`${run(`${optionLabel("choice", index)} `, { bold: true, color: correct ? "C00000" : "1F3A93", underline: correct })}${this.optionInline(option.text)}`);
      });
      const rows: string[][] = [];
      for (let i = 0; i < cells.length; i += columns) rows.push(cells.slice(i, i + columns));
      while ((rows.at(-1)?.length ?? columns) < columns) rows.at(-1)!.push("");
      const cell = Math.floor(inner / columns);
      parts.push(this.table(rows, Array.from({ length: columns }, () => cell), false));
    }

    if (question.kind === "true-false" && question.options.length > 0) {
      const head = ["Mệnh đề", "Đúng", "Sai"].map((title) => this.paragraph(run(title, { bold: true }), { align: "center" }));
      const rows = question.options.map((option, index) => {
        const statement = option.text.replace(/^[a-d]\)\s*/, "");
        const mark = (yes: boolean) => this.paragraph(showAnswer && option.correct === yes ? run("X", { bold: true, color: "C00000" }) : "", { align: "center" });
        return [this.paragraph(`${run(`${optionLabel("true-false", index)} `, { bold: true })}${this.optionInline(statement)}`), mark(true), mark(false)];
      });
      parts.push(this.table([head, ...rows], [inner - 1600, 800, 800], true));
    }

    if (question.kind === "short") {
      parts.push(this.paragraph(`${run("Đáp số: ", { bold: true })}${showAnswer && question.shortAnswer ? this.optionInline(question.shortAnswer) : run("……………………")}`));
    }

    let html = parts.join("");
    if (question.sideFigure) {
      const figure = this.paragraphs(latexToParagraphs(question.sideFigure), "", 210).join("") || this.paragraph("");
      const left = Math.round(width * 0.62);
      html = this.table([[html, figure]], [left, width - left], false);
    }

    if (reveal === "solution" && question.solution) {
      html += this.paragraphs(latexToParagraphs(question.solution), run("Lời giải. ", { bold: true, italic: true })).join("");
    }

    return html;
  }

  answerKey(sources: readonly string[]): string {
    const rows: string[][] = [];
    for (let i = 0; i < sources.length; i += 8) {
      const chunk = sources.slice(i, i + 8);
      rows.push(chunk.map((_, k) => this.paragraph(run(`Câu ${i + k + 1}`, { bold: true }), { align: "center" })));
      rows.push(chunk.map((source) => this.paragraph(run(answerKey(source).replace(/\$/g, "")), { align: "center" })));
    }
    const columns = Math.min(8, Math.max(1, sources.length));
    rows.forEach((row) => {
      while (row.length < columns) row.push("");
    });
    return `<w:p><w:pPr><w:pageBreakBefore/><w:spacing w:after="120"/><w:jc w:val="center"/></w:pPr>${run("ĐÁP ÁN", { bold: true })}</w:p>${this.table(rows, Array.from({ length: columns }, () => Math.floor(TEXT_WIDTH / columns)), true)}`;
  }
}

export async function deckToDocx(deck: QuestionDeck, options: DocxOptions, rasterize: Rasterize): Promise<Uint8Array> {
  const sources = arrangeQuestions(deck, options);
  const used = new Set<string>();
  sources.forEach((source) => source.replace(/\\hinhve\{([^}]*)\}/g, (_match, id: string) => (used.add(id.trim()), "")));
  const images = new Map<string, DocImage>();
  for (const id of used) {
    const figure = deck.figures[id];
    const image = figure ? await rasterize(figure.svg) : null;
    if (image) images.set(id, figure?.scale === undefined ? image : { ...image, scale: figure.scale });
  }
  // Factor trees (\phantichcay{n}) become pictures at their natural size.
  const trees = new Set<number>();
  sources.forEach((source) => source.replace(/\\phantichcay\{([^}]*)\}/g, (_match, arg: string) => (trees.add(parseFactorArg(arg)), "")));
  for (const n of trees) {
    const svg = factorTreeSvg(n);
    const image = svg ? await rasterize(svg) : null;
    if (svg && image) images.set(factorTreeId(n), { ...image, widthPx: Number(/width="(\d+)"/.exec(svg)?.[1] ?? 200) * 0.9 });
  }
  // Hand-made trees (\sodocay{[…]}).
  for (const found of sources.flatMap((source) => commandArgs(source, "sodocay"))) {
    const tree = parseTree(found.content);
    const id = treeId(found.content);
    if (!tree || images.has(id)) continue;
    const svg = treeSvg(tree);
    const image = await rasterize(svg);
    if (image) images.set(id, { ...image, widthPx: Number(/width="(\d+)"/.exec(svg)?.[1] ?? 200) * 0.9 });
  }

  const builder = new DocBuilder(images);
  const title = options.code ? builder.paragraph(run(`MÃ ĐỀ ${options.code}`, { bold: true }), { align: "center", after: 160 }) : "";
  const numbers = questionNumbers(sources);
  const body = sources.map((source, index) => builder.question(source, numbers[index] ?? null, options.reveal, TEXT_WIDTH)).join(builder.paragraph("", { after: 80 }));
  const key = options.reveal === "none" ? builder.answerKey(sources.filter(isExSource)) : "";

  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${title}${body}${key}<w:p/><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;

  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${builder.rels.join("")}</Relationships>`,
  );
  zip.file(
    "word/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="60" w:line="288" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`,
  );
  zip.file("word/document.xml", document);
  builder.media.forEach((item) => zip.file(`word/media/${item.name}`, item.data));
  return zip.generateAsync({ type: "uint8array" });
}

/** Browser: SVG figure → PNG at 2× for a sharp print. */
export const rasterizeInBrowser: Rasterize = (svg) =>
  new Promise((resolve) => {
    const parsed = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
    const view = parsed.getAttribute("viewBox")?.split(/\s+/).map(Number);
    const width = Number(parsed.getAttribute("width")) || view?.[2] || 400;
    const height = Number(parsed.getAttribute("height")) || view?.[3] || 300;
    const image = new Image();
    image.onload = () => {
      const scale = Math.max(2, 900 / width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const context = canvas.getContext("2d");
      if (!context) return resolve(null);
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(async (blob) => resolve(blob ? { data: new Uint8Array(await blob.arrayBuffer()), height, width } : null), "image/png");
    };
    image.onerror = () => resolve(null);
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
