import { BrandMark } from "../workspace/layout/BrandMark";
import { clsx } from "clsx";
import {
  ArrowDown,
  ArrowUp,
  ClipboardPaste,
  Copy,
  Download,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Minus,
  Play,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  X,
  FileText,
} from "lucide-react";
import { ListOrdered, ListPlus } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

import "katex/dist/katex.min.css";
import "./questions.css";

import { useIsBrutalTheme } from "../../app/store/uiStore";
import { notify } from "../../core/dialogs/dialogService";
import { parseQuestion, questionNumbers, placeFigure, splitExBlocks, type FigurePlacement } from "../../core/questions/exParser";
import { latexToHtml } from "../../core/questions/latexHtml";
import { Button } from "../../ui/primitives";
import { QuestionPresenter } from "./QuestionPresenter";
import { attachCanvasFigure, openFigureOnCanvas, startDrawing } from "./figureActions";
import { deckToExBlocks, deckToTex, downloadText, figureFromCanvas, printDeck } from "./questionExport";
import { deckToDocx, rasterizeInBrowser } from "./questionDocx";
import { answerKey, questionToHtml } from "./questionHtml";
import { SNIPPET_GROUPS, type Snippet } from "./snippets";
import { currentDeck, isEmptyDeck, NEW_CHOICE_QUESTION, useQuestionStore } from "./questionStore";
import { MathKeyboardPanel } from "./MathKeyboardPanel";
import { CompletionPopup, caretPosition } from "./CompletionPopup";
import { applyCompletion, applyTypingKey, completionPrefix, matchCompletions, wrapSelection, type Completion, type EditState } from "./latexTyping";
import { blockIndexAt, blockStart, deckToDocument, insideMath, numberBlocks } from "../../core/questions/deckText";

const NEW_QUESTIONS: readonly { readonly label: string; readonly source: string }[] = [
  { label: "Trắc nghiệm", source: NEW_CHOICE_QUESTION },
  {
    label: "Đúng/sai",
    source: "\\begin{ex}\n\tCho … Xét tính đúng sai của các mệnh đề sau.\n\t\\choiceTF\n\t{\\True Mệnh đề a}\n\t{Mệnh đề b}\n\t{\\True Mệnh đề c}\n\t{Mệnh đề d}\n\t\\loigiai{\n\t\t\n\t}\n\\end{ex}",
  },
  { label: "Trả lời ngắn", source: "\\begin{ex}\n\tNội dung câu hỏi.\n\t\\shortans{$2$}\n\t\\loigiai{\n\t\t\n\t}\n\\end{ex}" },
  { label: "Tự luận", source: "\\begin{ex}\n\tNội dung câu hỏi.\n\t\\loigiai{\n\t\t\n\t}\n\\end{ex}" },
];

export function QuestionComposer() {
  const open = useQuestionStore((state) => state.open);
  const presenting = useQuestionStore((state) => state.presenting);

  if (!open) return null;
  return presenting ? <QuestionPresenter /> : <ComposerScreen />;
}

function ComposerScreen() {
  const isBrutal = useIsBrutalTheme();
  const questions = useQuestionStore((state) => state.questions);
  const figures = useQuestionStore((state) => state.figures);
  const currentId = useQuestionStore((state) => state.currentId);
  const fontSize = useQuestionStore((state) => state.fontSize);
  const showAnswers = useQuestionStore((state) => state.showAnswers);
  const editorHeight = useQuestionStore((state) => state.editorHeight);
  const store = useQuestionStore.getState();
  const current = questions.find((question) => question.id === currentId) ?? questions[0]!;
  const empty = isEmptyDeck(questions);
  // Only \begin{ex}…\end{ex} blocks are questions ("Câu k"); other text is shown without a number.
  const numbers = useMemo(() => questionNumbers(questions.map((question) => question.source)), [questions]);
  const questionCount = numbers.filter((value) => value !== null).length;
  /** Presenting or exporting an empty exam only explains why nothing happens. */
  const guardEmpty = (action: string): boolean => {
    if (!empty) return false;
    notify(`Đề đang trống — chưa có câu nào để ${action}.`, "info");
    return true;
  };
  const index = questions.findIndex((question) => question.id === current.id);
  const editor = useRef<HTMLTextAreaElement>(null);
  const listOpen = useQuestionStore((state) => state.listOpen);
  const setListOpen = store.setListOpen;
  const [figureMenu, setFigureMenu] = useState(false);
  const [snippetMenu, setSnippetMenu] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(true);
  // The math keyboard pops up above the editor only when asked for.
  const [keysOpen, setKeysOpen] = useState(false);
  const [completion, setCompletion] = useState<{ prefix: string; items: Completion[]; active: number; left: number; top: number } | null>(null);
  const keysOpenRef = useRef(keysOpen);
  keysOpenRef.current = keysOpen;
  const editMode = useQuestionStore((state) => state.editMode);
  const reveal = showAnswers ? "solution" : "none";

  /* Whole-exam editing: one text with every \begin{ex}…\end{ex}; questions follow it. */
  const [docText, setDocText] = useState(() => deckToDocument(questions.map((question) => question.source)));
  const lastSynced = useRef<string>(questions.map((question) => question.source).join("\u0000"));
  useEffect(() => {
    // Questions changed from elsewhere (list buttons, figures…): rebuild the text.
    const joined = questions.map((question) => question.source).join("\u0000");
    if (joined !== lastSynced.current) {
      lastSynced.current = joined;
      setDocText(deckToDocument(questions.map((question) => question.source)));
    }
  }, [questions]);
  const onDocChange = (text: string) => {
    setDocText(text);
    const sources = splitExBlocks(text);
    lastSynced.current = sources.join("\u0000");
    store.setSources(sources);
    const area = editor.current;
    if (area) {
      const at = blockIndexAt(text, area.selectionStart);
      const target = useQuestionStore.getState().questions[at];
      if (target) store.select(target.id);
    }
  };

  const value = editMode === "all" ? docText : current.source;
  const setValue = (text: string) => (editMode === "all" ? onDocChange(text) : store.update(current.id, text));

  const html = useMemo(() => (editMode === "one" ? questionToHtml(current.source, numbers[index] ?? null, figures, reveal, { figureTools: true }) : ""), [editMode, current.source, index, numbers, figures, reveal]);
  const allHtml = useMemo(
    () => (editMode === "all" ? questions.map((question, position) => questionToHtml(question.source, numbers[position] ?? null, figures, reveal, { figureTools: true })) : []),
    [editMode, questions, figures, reveal],
  );
  const previewBox = useRef<HTMLDivElement>(null);
  /** Figures in the preview: − / + resize, a click on the picture (or "Xem bên khung vẽ") opens it on the canvas.
   *  Returns true when the click was on a figure, so the "whole exam" preview does not also jump. */
  const onPreviewFigureClick = (event: React.MouseEvent, questionId: string): boolean => {
    const target = event.target as HTMLElement;
    const holder = target.closest<HTMLElement>("[data-figure]");
    const id = holder?.dataset.figure;
    if (!holder || !id) return false;
    event.stopPropagation();
    const action = target.closest<HTMLElement>("[data-fig-act]")?.dataset.figAct;
    const figure = useQuestionStore.getState().figures[id];
    if (!figure) return true;
    if (action === "in" || action === "out") store.setFigureScale(id, (figure.scale ?? 1) + (action === "in" ? 0.1 : -0.1));
    else if (!target.closest(".ndv-fig-tools") || action === "open") openFigureOnCanvas(id, questionId);
    return true;
  };
  useEffect(() => {
    if (editMode !== "all") return;
    previewBox.current?.querySelector(`[data-q="${index}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [editMode, index]);

  const followCursor = () => {
    if (editMode !== "all" || !editor.current) return;
    const target = questions[blockIndexAt(docText, editor.current.selectionStart)];
    if (target && target.id !== current.id) store.select(target.id);
  };

  /** Click in the list while editing the whole exam: jump to that question in the text. */
  const jumpTo = (position: number) => {
    store.select(questions[position]!.id);
    const area = editor.current;
    if (editMode !== "all" || !area) return;
    const at = blockStart(docText, position);
    if (at < 0) return;
    area.focus();
    area.setSelectionRange(at, at);
    const line = docText.slice(0, at).split("\n").length - 1;
    area.scrollTop = Math.max(0, line * 19.5 - 8);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && keysOpenRef.current) {
        setKeysOpen(false);
        return;
      }
      if (event.key === "Escape" && (pasteOpen || exportOpen)) {
        setPasteOpen(false);
        setExportOpen(false);
        return;
      }
      if (event.key === "Escape") store.setOpen(false);
      if (event.key === "F5" || (event.key === "Enter" && event.ctrlKey && event.shiftKey)) {
        event.preventDefault();
        if (isEmptyDeck(useQuestionStore.getState().questions)) notify("Đề đang trống — chưa có câu nào để trình chiếu.", "info");
        else store.setPresenting(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store, pasteOpen, exportOpen]);

  const insert = (snippet: string, mathKey = false) => {
    const area = editor.current;
    if (!area) return;
    const { selectionEnd: end, selectionStart: start } = area;
    // A math key typed outside $…$ comes wrapped in $…$ so it shows at once.
    const space = start > 0 && !/[\s(\[{$]/.test(value[start - 1]!) ? " " : "";
    const text = mathKey && !insideMath(value, start) ? `${space}$${snippet.includes("§") ? snippet : `${snippet}§`}$` : snippet;
    const selected = value.slice(start, end);
    const [before, after = ""] = text.includes("§") ? text.split("§") : [text, ""];
    const next = value.slice(0, start) + before + selected + after + value.slice(end);
    setValue(next);
    requestAnimationFrame(() => {
      area.focus();
      const cursor = start + before!.length + selected.length;
      area.setSelectionRange(selected ? start + before!.length : cursor, cursor);
    });
  };

  /** A ready-made block: starts on its own line, then goes in like any snippet. */
  const insertSnippet = (snippet: Snippet) => {
    setSnippetMenu(false);
    const area = editor.current;
    const start = area?.selectionStart ?? value.length;
    const lineStart = start === 0 || value[start - 1] === "\n";
    insert(snippet.block && !lineStart ? `\n${snippet.source}` : snippet.source);
  };

  /** Puts an edit into the editor and moves the cursor. */
  const applyEdit = (edit: EditState) => {
    // Commit the new text at once, then place the cursor, so fast typing lands in the right place.
    flushSync(() => setValue(edit.value));
    const area = editor.current;
    if (!area) return;
    area.focus();
    area.setSelectionRange(edit.start, edit.end);
    refreshCompletion();
  };

  /** Shows command suggestions while a \command is being typed. */
  const refreshCompletion = () => {
    const area = editor.current;
    if (!area || area.selectionStart !== area.selectionEnd) return setCompletion(null);
    const prefix = completionPrefix(area.value, area.selectionStart);
    const items = prefix !== null ? matchCompletions(prefix, insideMath(area.value, area.selectionStart)) : [];
    if (prefix === null || items.length === 0 || (items.length === 1 && items[0]!.name === prefix)) return setCompletion(null);
    const caret = caretPosition(area, area.selectionStart);
    const box = area.getBoundingClientRect();
    const left = Math.min(Math.max(0, caret.left + area.offsetLeft), Math.max(0, box.width - 270));
    // Below the caret, or above it when the window has no room below (the editor sits at the bottom).
    const below = caret.top + area.offsetTop + 2;
    const height = 30 * Math.min(8, items.length) + 30;
    const roomBelow = window.innerHeight - (box.top + caret.top + 2);
    const top = roomBelow < height + 8 ? below - height - 22 : below;
    setCompletion((old) => ({ active: old && old.prefix === prefix ? Math.min(old.active, items.length - 1) : 0, items, left, prefix, top }));
  };

  const pickCompletion = (item: Completion) => {
    const area = editor.current;
    if (!area || !completion) return;
    setCompletion(null);
    applyEdit(applyCompletion({ end: area.selectionEnd, start: area.selectionStart, value: area.value }, completion.prefix, item));
  };

  const onEditorKey = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const area = event.currentTarget;
    const state: EditState = { end: area.selectionEnd, start: area.selectionStart, value: area.value };

    if (completion) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        setCompletion({ ...completion, active: (completion.active + step + completion.items.length) % completion.items.length });
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        pickCompletion(completion.items[completion.active]!);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setCompletion(null);
        return;
      }
    }

    if (event.ctrlKey || event.metaKey) {
      const wrap: Record<string, [string, string]> = { b: ["\\textbf{", "}"], i: ["\\textit{", "}"], m: ["$", "$"], u: ["\\underline{", "}"] };
      const pair = wrap[event.key.toLowerCase()];
      if (pair) {
        event.preventDefault();
        applyEdit(wrapSelection(state, pair[0], pair[1]));
      }
      return;
    }

    if (event.key === "Tab") {
      event.preventDefault();
      insert("\t§");
      return;
    }

    const edit = applyTypingKey(state, event.key);
    if (edit) {
      event.preventDefault();
      applyEdit(edit);
    }
  };

  const insertFigure = (placement: FigurePlacement) => {
    setFigureMenu(false);
    const raw = editor.current?.selectionStart;
    // In whole-exam mode the cursor counts from the start of that question's block.
    const cursor = raw === undefined ? undefined : editMode === "all" ? raw - Math.max(0, blockStart(docText, index)) : raw;
    if (!attachCanvasFigure(current.id, placement, cursor)) {
      // Nothing drawn yet: go to the canvas, the bar there brings the figure back.
      startDrawing({ placement, questionId: current.id, ...(cursor !== undefined ? { cursor } : {}) });
    }
  };

  const startDrag = (event: React.PointerEvent) => {
    const startY = event.clientY;
    const startHeight = editorHeight;
    const move = (moveEvent: PointerEvent) => store.setEditorHeight(startHeight + (startY - moveEvent.clientY));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const chip = clsx(
    "h-7 shrink-0 whitespace-nowrap px-2 text-[12px]",
    isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface font-semibold hover:bg-arctic-primary" : "rounded-control border border-arctic-border/60 bg-arctic-surface hover:bg-arctic-raised",
  );

  return (
    <div aria-label="Soạn câu hỏi" className="fixed inset-0 z-[60] flex flex-col bg-arctic-background text-arctic-text" role="dialog">
      {/* Header */}
      <header className={clsx("flex h-14 shrink-0 items-center gap-1.5 px-2 sm:gap-2 sm:px-4", isBrutal ? "border-b-[1.5px] border-arctic-border bg-arctic-header" : "border-b border-arctic-border/40")}>
        <BrandMark brutal={isBrutal} label="Về khung vẽ" onClick={() => store.setOpen(false)} title="Bấm để về khung vẽ (Esc)" />
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <Button aria-label={showAnswers ? "Đang hiện đáp án" : "Đang ẩn đáp án"} icon={showAnswers ? <Eye size={15} /> : <EyeOff size={15} />} onClick={() => store.setShowAnswers(!showAnswers)} size="xs" title="Hiện/ẩn đáp án và lời giải ở phần xem trước" variant="panel-toggle">
            <span className="hidden md:inline">{showAnswers ? "Đang hiện đáp án" : "Đang ẩn đáp án"}</span>
          </Button>
          <Button active={listOpen} aria-label="Danh sách câu" icon={<ListOrdered size={15} />} onClick={() => setListOpen(!listOpen)} size="xs" title="Ẩn/hiện danh sách câu" variant="panel-toggle">
            <span className="hidden md:inline">Danh sách</span>
          </Button>
          <Button aria-label="Dán đề" icon={<ClipboardPaste size={15} />} onClick={() => setPasteOpen(true)} size="xs" title="Dán cả đề có sẵn (nhiều \\begin{ex}…\\end{ex})" variant="panel-toggle">
            <span className="hidden md:inline">Dán đề</span>
          </Button>
          <Button aria-label="Xuất đề" icon={<Download size={15} />} onClick={() => {
              if (!guardEmpty("xuất")) setExportOpen(true);
            }} size="xs" title="Xuất .tex, in hoặc lưu PDF, trộn mã đề" variant="panel-toggle">
            <span className="hidden md:inline">Xuất đề</span>
          </Button>
          <Button aria-label="Trình chiếu câu hỏi" icon={<Play size={15} />} onClick={() => {
              if (!guardEmpty("trình chiếu")) store.setPresenting(true);
            }} size="xs" title="Trình chiếu toàn màn hình (F5)" variant="primary">
            <span className="hidden sm:inline">Trình chiếu</span>
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Preview */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center gap-2 px-3 pt-2 text-[12px] text-arctic-muted sm:px-6">
            <span className="whitespace-nowrap">
              {empty
                ? "Đề đang trống"
                : editMode === "all"
                  ? `Cả đề · ${questionCount} câu${numbers[index] ? ` · đang ở câu ${numbers[index]}` : ""}`
                  : numbers[index]
                    ? `Câu ${numbers[index]}/${questionCount}`
                    : "Đoạn văn (chưa là câu hỏi)"}
              {empty || !numbers[index] ? null : <span className="hidden sm:inline"> · {kindName(current.source)}</span>}
            </span>
            <div className="ml-auto flex items-center gap-1.5">
              <span className="hidden sm:inline">Cỡ chữ</span>
              <button aria-label="Giảm cỡ chữ" className={chip} onClick={() => store.setFontSize(fontSize - 2)} type="button">
                <Minus size={13} />
              </button>
              <input aria-label="Cỡ chữ xem trước" className="w-20 sm:w-32" max={80} min={14} onChange={(event) => store.setFontSize(Number(event.target.value))} type="range" value={fontSize} />
              <button aria-label="Tăng cỡ chữ" className={chip} onClick={() => store.setFontSize(fontSize + 2)} type="button">
                <Plus size={13} />
              </button>
              <span className="w-9 text-right tabular-nums">{fontSize}px</span>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto px-3 py-3 sm:px-8 sm:py-5">
            {empty || (editMode === "one" && !current.source.trim()) ? (
              <div className="mx-auto mt-[8vh] max-w-[520px] text-center text-[14px] leading-relaxed text-arctic-muted">
                <p className="text-[16px] font-bold text-arctic-text">{empty ? "Đề đang trống" : `Câu ${index + 1} đang trống`}</p>
                <p className="mt-1">Gõ câu hỏi vào khung LaTeX bên dưới, dán cả đề vào chế độ “Cả đề”, hoặc bấm “+ Trắc nghiệm”… ở cột Danh sách câu.</p>
              </div>
            ) : editMode === "one" ? (
              <div className="mx-auto max-w-[1400px]">
                <div className="ndv-q" dangerouslySetInnerHTML={{ __html: html }} onClick={(event) => onPreviewFigureClick(event, current.id)} style={{ fontSize }} />
                {numbers[index] ? null : (
                  <p className="mt-4 text-[13px] text-arctic-muted">
                    Chưa đánh số “Câu …” vì nội dung chưa nằm trong <code>\begin{"{ex}"} … \end{"{ex}"}</code>. Bấm “+ Trắc nghiệm”… ở cột Danh sách câu để có sẵn khung câu hỏi.
                  </p>
                )}
              </div>
            ) : (
              <div className="mx-auto flex max-w-[1400px] flex-col gap-[0.8em]" ref={previewBox} style={{ fontSize }}>
                {allHtml.map((questionHtml, position) => (
                  <div
                    className={clsx("ndv-q cursor-pointer rounded-[0.4em] px-[0.4em] py-[0.2em] transition-colors", position === index ? "bg-arctic-primary/10 ring-2 ring-arctic-primary/50" : "hover:bg-arctic-raised/60")}
                    dangerouslySetInnerHTML={{ __html: questionHtml }}
                    data-q={position}
                    key={questions[position]!.id}
                    onClick={(event) => {
                      if (!onPreviewFigureClick(event, questions[position]!.id)) jumpTo(position);
                    }}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Small LaTeX editor */}
          <div className={clsx("relative shrink-0", isBrutal ? "border-t-[1.5px] border-arctic-border bg-arctic-surface" : "border-t border-arctic-border/40 bg-arctic-surface")}>
            {keysOpen ? (
              <div className="absolute bottom-full left-2 right-2 z-30 mb-2 flex justify-start">
                <MathKeyboardPanel onClose={() => setKeysOpen(false)} onKey={(key) => insert(key.tex, !key.raw)} />
              </div>
            ) : null}
            <div aria-label="Kéo để đổi chiều cao khung gõ" className="h-1.5 cursor-ns-resize hover:bg-arctic-primary/40" onPointerDown={startDrag} role="separator" />
            <div className="flex items-center gap-1 overflow-x-auto px-2 pb-1.5 pt-0.5">
              <button className={clsx(chip, "font-bold")} onClick={() => setEditorOpen(!editorOpen)} title="Thu gọn/mở khung gõ LaTeX" type="button">
                {editorOpen ? "▾ LaTeX" : "▸ LaTeX"}
              </button>
              <span className={clsx("inline-flex shrink-0 overflow-hidden", isBrutal ? "border-[1.5px] border-arctic-border" : "rounded-control border border-arctic-border/60")} role="group">
                {(["one", "all"] as const).map((mode) => (
                  <button
                    aria-pressed={editMode === mode}
                    className={clsx("h-[26px] px-2.5 text-[12px]", editMode === mode ? (isBrutal ? "bg-arctic-primary font-bold" : "bg-arctic-strong text-arctic-strong-text") : "bg-arctic-surface hover:bg-arctic-raised")}
                    key={mode}
                    onClick={() => {
                      if (mode === "all") setDocText(deckToDocument(useQuestionStore.getState().questions.map((question) => question.source)));
                      store.setEditMode(mode);
                    }}
                    title={mode === "one" ? "Soạn từng câu (chọn câu ở danh sách)" : "Soạn cả đề trong một khung: nhiều \\begin{ex}…\\end{ex}, có % Câu k"}
                    type="button"
                  >
                    {mode === "one" ? "Từng câu" : "Cả đề"}
                  </button>
                ))}
              </span>
              <span className="relative shrink-0">
                <button
                  aria-expanded={figureMenu}
                  className={clsx(chip, "inline-flex items-center gap-1", figureMenu && (isBrutal ? "!bg-arctic-primary" : "!bg-arctic-strong !text-arctic-strong-text"))}
                  onClick={() => {
                    setSnippetMenu(false);
                    setFigureMenu(!figureMenu);
                  }}
                  title="Đưa hình vẽ vào câu hỏi"
                  type="button"
                >
                  <ImageIcon size={13} /> Chèn hình ▾
                </button>
              </span>
              <button
                aria-expanded={snippetMenu}
                className={clsx(chip, "inline-flex shrink-0 items-center gap-1", snippetMenu && (isBrutal ? "!bg-arctic-primary" : "!bg-arctic-strong !text-arctic-strong-text"))}
                onClick={() => {
                  setFigureMenu(false);
                  setSnippetMenu(!snippetMenu);
                }}
                title="Chèn sẵn: ý a) b), biến đổi thẳng dấu =, hệ, bảng, sơ đồ phân tích thừa số"
                type="button"
              >
                <ListPlus size={13} /> Mẫu lệnh {snippetMenu ? "▴" : "▾"}
              </button>
              <button
                aria-expanded={keysOpen}
                className={clsx(chip, "inline-flex items-center gap-1", keysOpen && (isBrutal ? "!bg-arctic-primary" : "!bg-arctic-strong !text-arctic-strong-text"))}
                onClick={() => {
                  setFigureMenu(false);
                  setKeysOpen(!keysOpen);
                }}
                title="Bàn phím toán"
                type="button"
              >
                ∑ Bàn phím toán {keysOpen ? "▴" : "▾"}
              </button>
            </div>
            {snippetMenu ? (
              <div className={clsx("mx-2 mb-1.5 max-h-[45vh] overflow-y-auto p-1.5 text-[12px]", isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface" : "rounded-md border border-arctic-border/60 bg-arctic-raised")} role="menu">
                {SNIPPET_GROUPS.map((group) => (
                  <div className="mb-1 last:mb-0" key={group.title}>
                    <div className="px-2 pb-0.5 pt-1 text-[11px] font-bold uppercase tracking-wide text-arctic-muted">{group.title}</div>
                    {group.note ? <p className="px-2 pb-1 text-[11px] leading-snug text-arctic-muted">{group.note}</p> : null}
                    <div className="grid gap-0.5 sm:grid-cols-2 lg:grid-cols-4">
                      {group.items.map((item) => (
                        <MenuItem key={item.label} onClick={() => insertSnippet(item)} title={item.hint}>
                          {item.label}
                        </MenuItem>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
            {figureMenu ? (
              <div className={clsx("mx-2 mb-1.5 grid gap-1 p-1.5 text-[12px] sm:grid-cols-2", isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface" : "rounded-md border border-arctic-border/60 bg-arctic-raised")} role="menu">
                <MenuItem onClick={() => insertFigure("side")} title="\\immini{đề + phương án}{hình}">Hình đang vẽ → bên phải đề</MenuItem>
                <MenuItem onClick={() => insertFigure("center")} title="\\begin{center}\\hinhve{…}\\end{center} trước các phương án">Hình đang vẽ → giữa, dưới đề</MenuItem>
                <MenuItem onClick={() => insertFigure("cursor")} title="Đặt \\hinhve{…} đúng chỗ con trỏ trong khung gõ">Hình đang vẽ → tại con trỏ</MenuItem>
                <MenuItem
                  onClick={() => {
                    setFigureMenu(false);
                    startDrawing({ placement: "side", questionId: current.id });
                  }}
                  title="Sang khung vẽ; vẽ xong bấm “Đưa vào câu” ở thanh phía trên"
                >
                  Sang khung vẽ để vẽ hình mới…
                </MenuItem>
              </div>
            ) : null}
            {editorOpen ? (
              <div className="relative flex min-w-0 items-stretch" style={{ height: editorHeight }}>
              <textarea
                aria-label={editMode === "all" ? "Mã LaTeX của cả đề" : "Mã LaTeX của câu hỏi"}
                className="block h-full min-w-0 flex-1 resize-none border-0 bg-arctic-background/60 px-3 py-2 font-mono text-[13px] leading-[1.5] text-arctic-text outline-none"
                onBlur={() => {
                  if (editMode === "all") {
                    const numbered = numberBlocks(docText);
                    if (numbered !== docText) setDocText(numbered);
                  }
                }}
                onChange={(event) => setValue(event.target.value)}
                onClick={() => {
                  followCursor();
                  setCompletion(null);
                }}
                onKeyUp={(event) => {
                  followCursor();
                  if (!["ArrowDown", "ArrowUp", "Enter", "Tab", "Escape"].includes(event.key)) refreshCompletion();
                }}
                onKeyDown={onEditorKey}
                ref={editor}
                spellCheck={false}
                value={value}
              />
              {completion ? <CompletionPopup active={completion.active} items={completion.items} left={completion.left} onPick={pickCompletion} top={completion.top} /> : null}
              </div>
            ) : null}
          </div>
        </div>

        {/* Question list */}
        {listOpen ? (
          <aside className={clsx("flex w-[260px] shrink-0 flex-col max-lg:absolute max-lg:bottom-0 max-lg:right-0 max-lg:top-14 max-lg:z-10 max-lg:shadow-2xl", isBrutal ? "border-l-[1.5px] border-arctic-border bg-arctic-surface" : "border-l border-arctic-border/40 bg-arctic-surface")}>
            <div className="flex items-center gap-1 px-2 py-2">
              <span className="text-[12px] font-bold">Danh sách câu</span>
              <button aria-label="Ẩn danh sách" className="ml-auto p-1" onClick={() => setListOpen(false)} title="Ẩn danh sách" type="button">
                <X size={14} />
              </button>
            </div>
            <ol className="min-h-0 flex-1 overflow-y-auto px-2">
              {empty ? <li className="px-2 py-3 text-[12px] text-arctic-muted">Chưa có câu nào.</li> : null}
              {(empty ? [] : questions).map((question, position) => (
                <li key={question.id}>
                  <button
                    className={clsx(
                      "mb-1 w-full px-2 py-1.5 text-left text-[12px]",
                      isBrutal ? "border-[1.5px]" : "rounded-control border",
                      question.id === current.id
                        ? isBrutal
                          ? "border-arctic-border bg-arctic-primary text-arctic-text"
                          : "border-arctic-border/60 bg-arctic-raised text-arctic-text ring-2 ring-arctic-border/40"
                        : "border-transparent hover:bg-arctic-raised",
                    )}
                    onClick={(event) => {
                      if (!onPreviewFigureClick(event, questions[position]!.id)) jumpTo(position);
                    }}
                    type="button"
                  >
                    {numbers[position] ? (
                      <>
                        <span className="font-bold">Câu {numbers[position]}</span> <span className="opacity-70">· {kindName(question.source)}</span>
                      </>
                    ) : (
                      <span className="font-bold opacity-70">Đoạn văn</span>
                    )}
                    {keyText(question.source) ? <span className="ndv-q opacity-70" dangerouslySetInnerHTML={{ __html: ` · ${latexToHtml(keyText(question.source))}` }} /> : null}
                    <span className="block truncate opacity-70">{preview(question.source)}</span>
                  </button>
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap gap-1 border-t border-arctic-border/40 p-2">
              <IconAction label="Lên" onClick={() => store.move(current.id, -1)}>
                <ArrowUp size={13} />
              </IconAction>
              <IconAction label="Xuống" onClick={() => store.move(current.id, 1)}>
                <ArrowDown size={13} />
              </IconAction>
              <IconAction label="Nhân bản" onClick={() => store.duplicate(current.id)}>
                <Copy size={13} />
              </IconAction>
              <IconAction label="Xóa câu" onClick={() => store.remove(current.id)}>
                <Trash2 size={13} />
              </IconAction>
            </div>
            <div className="grid grid-cols-2 gap-1 px-2 pb-2">
              {NEW_QUESTIONS.map((kind) => (
                <button className={clsx(chip, "inline-flex items-center justify-center gap-1")} key={kind.label} onClick={() => store.add(kind.source)} type="button">
                  <Plus size={12} /> {kind.label}
                </button>
              ))}
            </div>
            <FigureShelf />
          </aside>
        ) : null}
      </div>

      {pasteOpen ? <PasteDialog onClose={() => setPasteOpen(false)} /> : null}
      {exportOpen ? <ExportDialog onClose={() => setExportOpen(false)} /> : null}
    </div>
  );
}

function IconAction({ label, onClick, children }: { readonly label: string; readonly onClick: () => void; readonly children: ReactNode }) {
  return (
    <button aria-label={label} className="inline-flex h-7 items-center gap-1 rounded-control px-2 text-[11px] text-arctic-muted hover:bg-arctic-raised hover:text-arctic-text" onClick={onClick} title={label} type="button">
      {children}
      {label}
    </button>
  );
}

/** Figures inserted in questions: open one on the canvas to edit it, or retake it from the canvas. */
function FigureShelf() {
  const figures = useQuestionStore((state) => state.figures);
  const list = Object.values(figures);
  if (list.length === 0) return null;

  return (
    <div className="max-h-[34%] overflow-y-auto border-t border-arctic-border/40 p-2">
      <div className="mb-1 text-[12px] font-bold">Hình đã chèn</div>
      {list.map((figure) => (
        <div className="mb-1.5 flex items-center gap-1 text-[11px]" key={figure.id}>
          <span className="ndv-q flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden rounded bg-white text-black [&_svg]:max-h-10 [&_svg]:max-w-14" dangerouslySetInnerHTML={{ __html: figure.svg }} />
          <span className="font-mono font-bold">{figure.id}</span>
          <button
            className="ml-auto rounded-control px-1.5 py-0.5 hover:bg-arctic-raised"
            onClick={() => openFigureOnCanvas(figure.id)}
            title="Mở hình này trên khung vẽ để xem hoặc sửa"
            type="button"
          >
            Sửa
          </button>
          <button
            className="rounded-control px-1.5 py-0.5 hover:bg-arctic-raised"
            onClick={() => {
              const state = useQuestionStore.getState();
              const question = state.questions.find((item) => item.id === state.currentId);
              if (question) state.update(question.id, placeFigure(question.source, figure.id, "center"));
            }}
            title="Chèn hình này vào câu đang soạn"
            type="button"
          >
            Chèn
          </button>
          <button
            className="inline-flex items-center gap-0.5 rounded-control px-1.5 py-0.5 hover:bg-arctic-raised"
            onClick={() => {
              const figureNow = figureFromCanvas();
              if (!figureNow) return notify("Khung vẽ đang trống.", "info");
              useQuestionStore.getState().saveFigure(figureNow, figure.id);
              notify(`Đã cập nhật hình ${figure.id} từ khung vẽ.`, "success");
            }}
            title="Thay hình này bằng hình đang vẽ trên khung vẽ"
            type="button"
          >
            <RefreshCw size={11} /> Cập nhật
          </button>
          <button
            aria-label={`Xóa hình ${figure.id}`}
            className="rounded-control p-1 text-arctic-muted hover:bg-red-500/15 hover:text-red-600"
            onClick={() => {
              const state = useQuestionStore.getState();
              const used = state.questions.map((question, position) => (question.source.includes(`\\hinhve{${figure.id}}`) ? position + 1 : 0)).filter(Boolean);
              state.removeFigure(figure.id);
              notify(used.length > 0 ? `Đã xóa hình ${figure.id} (và bỏ khỏi câu ${used.join(", ")}).` : `Đã xóa hình ${figure.id}.`, "success");
            }}
            title="Xóa hình này"
            type="button"
          >
            <Trash2 size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}

function Modal({ title, onClose, children }: { readonly title: string; readonly onClose: () => void; readonly children: ReactNode }) {
  const isBrutal = useIsBrutalTheme();
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-3" onClick={onClose} role="presentation">
      <div
        aria-label={title}
        className={clsx("flex max-h-[90dvh] w-full max-w-[640px] flex-col gap-3 bg-arctic-surface p-4", isBrutal ? "border-[1.5px] border-arctic-border shadow-brutal" : "rounded-[14px] shadow-2xl")}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="flex items-center">
          <h3 className="text-[15px] font-bold">{title}</h3>
          <button aria-label="Đóng" className="ml-auto p-1" onClick={onClose} type="button">
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function PasteDialog({ onClose }: { readonly onClose: () => void }) {
  const [text, setText] = useState("");
  const count = splitExBlocks(text).length;
  return (
    <Modal onClose={onClose} title="Dán đề có sẵn">
      <p className="text-[12px] text-arctic-muted">Dán nội dung tệp .tex (nhiều khối \begin{"{ex}"}…\end{"{ex}"}). Mỗi khối thành một câu, thêm vào cuối danh sách.</p>
      <textarea autoFocus className="h-64 w-full resize-y rounded-control border border-arctic-border/60 bg-arctic-background p-2 font-mono text-[12px] outline-none" onChange={(event) => setText(event.target.value)} spellCheck={false} value={text} />
      <div className="flex items-center gap-2">
        <span className="text-[12px] text-arctic-muted">{count} câu</span>
        <Button
          className="ml-auto"
          disabled={count === 0}
          onClick={() => {
            useQuestionStore.getState().importText(splitExBlocks(text));
            notify(`Đã thêm ${count} câu.`, "success");
            onClose();
          }}
          size="sm"
          variant="primary"
        >
          Thêm {count} câu
        </Button>
      </div>
    </Modal>
  );
}

function ExportDialog({ onClose }: { readonly onClose: () => void }) {
  const [code, setCode] = useState("");
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [reveal, setReveal] = useState<"none" | "answer" | "solution">("none");
  const [wordBusy, setWordBusy] = useState(false);
  const options = { code: code.trim() || undefined, shuffleOptions, shuffleQuestions };
  const deck = currentDeck();
  const name = (suffix: string) => `de-${code.trim() || "goc"}${suffix}.tex`;
  const row = "flex items-center gap-2 text-[13px]";

  return (
    <Modal onClose={onClose} title="Xuất đề">
      <label className={row}>
        Mã đề
        <input className="h-8 w-28 rounded-control border border-arctic-border/60 bg-arctic-background px-2 outline-none" onChange={(event) => setCode(event.target.value.replace(/[^\w-]/g, ""))} placeholder="vd. 101" value={code} />
        <span className="text-[11px] text-arctic-muted">cùng mã thì trộn giống nhau</span>
      </label>
      <label className={row}>
        <input checked={shuffleQuestions} onChange={(event) => setShuffleQuestions(event.target.checked)} type="checkbox" /> Trộn thứ tự câu
      </label>
      <label className={row}>
        <input checked={shuffleOptions} onChange={(event) => setShuffleOptions(event.target.checked)} type="checkbox" /> Trộn phương án A, B, C, D (đáp án tự đổi theo)
      </label>
      <label className={row}>
        Khi in / xuất Word:
        <select className="h-8 rounded-control border border-arctic-border/60 bg-arctic-background px-2" onChange={(event) => setReveal(event.target.value as typeof reveal)} value={reveal}>
          <option value="none">Đề cho học sinh (đáp án ở trang cuối)</option>
          <option value="answer">Có đánh dấu đáp án</option>
          <option value="solution">Có đáp án và lời giải</option>
        </select>
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button
          disabled={wordBusy}
          icon={<FileText size={14} />}
          onClick={() => {
            setWordBusy(true);
            void deckToDocx(deck, { ...options, reveal }, rasterizeInBrowser)
              .then((bytes) => {
                const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
                const anchor = document.createElement("a");
                anchor.href = url;
                anchor.download = name("").replace(/\.tex$/, ".docx");
                anchor.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                notify("Đã tạo tệp Word. Công thức mở được bằng Equation của Word.", "success");
              })
              .catch(() => notify("Không tạo được tệp Word.", "error"))
              .finally(() => setWordBusy(false));
          }}
          size="sm"
          title="Tệp Word: công thức là Equation sửa được, hình chèn thành ảnh, kèm bảng đáp án (hoặc đáp án, lời giải theo lựa chọn “Khi in”)"
          variant="primary"
        >
          {wordBusy ? "Đang tạo…" : "Tải Word (.docx)"}
        </Button>
        <Button icon={<Download size={14} />} onClick={() => downloadText(deckToTex(deck, options), name(""))} size="sm" title="Tệp .tex đầy đủ dùng gói ex_test, kèm TikZ của hình và bảng đáp án" variant="secondary">
          Tải .tex
        </Button>
        <Button icon={<Printer size={14} />} onClick={() => printDeck(deck, reveal, options) || notify("Trình duyệt chặn cửa sổ in. Cho phép cửa sổ bật lên rồi thử lại.", "error")} size="sm" title="In hoặc chọn “Lưu thành PDF”" variant="secondary">
          In / PDF
        </Button>
        <Button
          icon={<Copy size={14} />}
          onClick={() =>
            void navigator.clipboard.writeText(deckToExBlocks(deck)).then(
              () => notify("Đã chép các khối \\begin{ex}… để dán vào tệp của thầy/cô.", "success"),
              () => notify("Không chép được.", "error"),
            )
          }
          size="sm"
          title="Chép các khối \\begin{ex}…\\end{ex} (không có phần đầu tài liệu)"
          variant="secondary"
        >
          Chép các câu
        </Button>
      </div>
      <p className="text-[11px] text-arctic-muted">Tệp .tex dùng gói ex_test và \usepackage[utf8]{"{vietnam}"}. Hình chèn từ khung vẽ được ghi thành TikZ thật.</p>
    </Modal>
  );
}

function MenuItem({ onClick, title, children }: { readonly onClick: () => void; readonly title: string; readonly children: ReactNode }) {
  return (
    <button className="rounded-control px-2 py-1.5 text-left hover:bg-arctic-primary/40" onClick={onClick} role="menuitem" title={title} type="button">
      {children}
    </button>
  );
}

function keyText(source: string): string {
  return parseQuestion(source).kind === "essay" ? "" : answerKey(source);
}

function kindName(source: string): string {
  return { choice: "Trắc nghiệm", essay: "Tự luận", short: "Trả lời ngắn", "true-false": "Đúng/sai" }[parseQuestion(source).kind];
}

function preview(source: string): string {
  return (
    parseQuestion(source)
      .body.replace(/\\(begin|end)\{[^}]*\}|\\hinhve\{[^}]*\}/g, " ")
      .replace(/\$[^$]*\$/g, "…")
      .replace(/\\[A-Za-z]+/g, "")
      .replace(/[{}]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60) || "(trống)"
  );
}
