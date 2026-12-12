import JSZip from "jszip";
import katex from "katex";
import { mml2omml } from "mathml2omml";

import { optionLabel, parseQuestion } from "../../core/questions/exParser";
import { latexToParagraphs, type Inline, type Paragraph } from "../../core/questions/latexRuns";
import { arrangeQuestions, type TexExportOptions } from "./questionExport";
import { answerKey, optionColumns } from "./questionHtml";
import type { QuestionDeck } from "./questionStore";

/**
 * The exam as a Word document (.docx): Vietnamese text, equations as real Word
 * equations (editable with Equation), figures as pictures, options laid out in
 * columns, true/false tables, optional answers and solutions, answer key.
 */
export type FigureImage = { readonly data: Uint8Array; readonly width: number; readonly height: number };
export type Rasterize = (svg: string) => Promise<FigureImage | null>;
export type DocxOptions = TexExportOptions & { readonly reveal: "none" | "answer" | "solution" };

const TEXT_WIDTH = 9638; // A4, 2 cm margins, in twips
const EMU_PER_PX = 9525;
const esc = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

type Run = { readonly bold?: boolean; readonly italic?: boolean; readonly underline?: boolean; readonly color?: string };
function run(text: string, style: Run = {}): string {
  const props = `${style.bold ? "<w:b/>" : ""}${style.italic ? "<w:i/>" : ""}${style.underline ? '<w:u w:val="single"/>' : ""}${style.color ? `<w:color w:val="${style.color}"/>` : ""}`;
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

export function texToOmml(tex: string): string | null {
  try {
    const html = katex.renderToString(tex, { displayMode: false, output: "mathml", strict: "ignore", throwOnError: true });
    const mathml = /<math[\s\S]*<\/math>/.exec(html)?.[0];
    if (!mathml) return null;
    return mml2omml(mathml.replace(/<annotation[\s\S]*?<\/annotation>/g, ""));
  } catch {
    return null;
  }
}

class DocBuilder {
  readonly media: { readonly name: string; readonly data: Uint8Array }[] = [];
  readonly rels: string[] = [];
  private readonly figureRel = new Map<string, { rId: string; image: FigureImage }>();
  private drawingId = 0;

  constructor(private readonly images: ReadonlyMap<string, FigureImage>) {}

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
    // Every figure at the same printed size (it is rasterised at high resolution).
    const scale = maxWidthPx / rel.image.width;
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

  paragraph(content: string, options: { readonly align?: "center"; readonly after?: number; readonly keepNext?: boolean } = {}): string {
    const props = `${options.keepNext ? "<w:keepNext/>" : ""}<w:spacing w:after="${options.after ?? 60}"/>${options.align ? `<w:jc w:val="${options.align}"/>` : ""}`;
    return `<w:p><w:pPr>${props}</w:pPr>${content}</w:p>`;
  }

  paragraphs(list: readonly Paragraph[], lead = "", figureWidth = 330): string[] {
    if (list.length === 0) return lead ? [this.paragraph(lead)] : [];
    return list.map((paragraph, index) => {
      const display = paragraph.items.length === 1 && paragraph.items[0]?.kind === "math" && paragraph.items[0].display;
      const body = display ? `<m:oMathPara>${texToOmml((paragraph.items[0] as { tex: string }).tex) ?? run((paragraph.items[0] as { tex: string }).tex)}</m:oMathPara>` : this.inline(paragraph.items, figureWidth);
      const prefix = paragraph.prefix ? run(paragraph.prefix) : "";
      return this.paragraph(`${index === 0 ? lead : ""}${prefix}${body}`, paragraph.align ? { align: paragraph.align } : {});
    });
  }

  table(rows: readonly (readonly string[])[], widths: readonly number[], borders: boolean): string {
    const border = borders ? "single" : "nil";
    const edges = ["top", "left", "bottom", "right", "insideH", "insideV"].map((edge) => `<w:${edge} w:val="${border}" w:sz="4" w:space="0" w:color="808080"/>`).join("");
    const grid = widths.map((width) => `<w:gridCol w:w="${width}"/>`).join("");
    const body = rows
      // A cell must end with a paragraph (Word / LibreOffice drop the layout otherwise).
      .map((cells) => `<w:tr>${cells.map((cell, index) => `<w:tc><w:tcPr><w:tcW w:w="${widths[index]}" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr>${cell}${!cell || cell.endsWith("</w:tbl>") ? this.paragraph("", { after: 0 }) : ""}</w:tc>`).join("")}</w:tr>`)
      .join("");
    return `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblBorders>${edges}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${body}</w:tbl>`;
  }

  /** Flattens an option's paragraphs into one line (breaks between them). */
  optionInline(text: string): string {
    const list = latexToParagraphs(text);
    return list.map((paragraph) => this.inline(paragraph.items, 200)).join("<w:r><w:br/></w:r>");
  }

  question(source: string, number: number, reveal: DocxOptions["reveal"], width: number): string {
    const question = parseQuestion(source);
    const showAnswer = reveal !== "none";
    const lead = run(`Câu ${number}. `, { bold: true, color: "1F3A93" });
    const parts: string[] = [];
    const figureWidth = question.sideFigure ? 200 : 330;
    const inner = question.sideFigure ? Math.round(width * 0.62) - 120 : width;
    parts.push(...this.paragraphs(latexToParagraphs(question.body), lead, figureWidth));

    if (question.kind === "choice" && question.options.length > 0) {
      const columns = optionColumns(question);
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
  const images = new Map<string, FigureImage>();
  for (const id of used) {
    const figure = deck.figures[id];
    const image = figure ? await rasterize(figure.svg) : null;
    if (image) images.set(id, image);
  }

  const builder = new DocBuilder(images);
  const title = options.code ? builder.paragraph(run(`MÃ ĐỀ ${options.code}`, { bold: true }), { align: "center", after: 160 }) : "";
  const body = sources.map((source, index) => builder.question(source, index + 1, options.reveal, TEXT_WIDTH)).join(builder.paragraph("", { after: 80 }));
  const key = options.reveal === "none" ? builder.answerKey(sources) : "";

  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${title}${body}${key}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;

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
