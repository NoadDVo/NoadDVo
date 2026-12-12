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
  PencilRuler,
  Play,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { ListOrdered } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import "katex/dist/katex.min.css";
import "./questions.css";

import { useGeometryStore } from "../../app/store/geometryStore";
import { useIsBrutalTheme } from "../../app/store/uiStore";
import { notify } from "../../core/dialogs/dialogService";
import { parseQuestion, placeFigure, splitExBlocks, type FigurePlacement } from "../../core/questions/exParser";
import { Button } from "../../ui/primitives";
import { QuestionPresenter } from "./QuestionPresenter";
import { attachCanvasFigure, startDrawing } from "./figureActions";
import { deckToExBlocks, deckToTex, downloadText, figureFromCanvas, printDeck } from "./questionExport";
import { answerKey, questionToHtml } from "./questionHtml";
import { currentDeck, NEW_CHOICE_QUESTION, useQuestionStore } from "./questionStore";

/* Quick inserts: § marks where the selection (or the cursor) goes. */
type Snippet = { readonly label: ReactNode; readonly title: string; readonly text: string; readonly mono?: boolean };

const QUESTION_SNIPPETS: readonly Snippet[] = [
  { label: "\\begin{ex}…\\end{ex}", mono: true, text: "\\begin{ex}\n\t§\n\\end{ex}", title: "Khung một câu hỏi (bao quanh phần đang chọn)" },
  { label: "\\choice{}{}{}{}", mono: true, text: "\\choice\n\t{\\True §}\n\t{}\n\t{}\n\t{}", title: "Bốn phương án A, B, C, D" },
  { label: "\\True", mono: true, text: "\\True §", title: "Đánh dấu phương án đúng (đặt ngay sau dấu {)" },
  { label: "\\loigiai{}", mono: true, text: "\\loigiai{\n\t§\n}", title: "Lời giải (ẩn khi trình chiếu, bấm Space để hiện)" },
  { label: "\\choiceTF", mono: true, text: "\\choiceTF\n\t{\\True §}\n\t{}\n\t{}\n\t{}", title: "Câu đúng/sai: bốn mệnh đề a), b), c), d)" },
  { label: "\\shortans{}", mono: true, text: "\\shortans{§}", title: "Câu trả lời ngắn: đáp số" },
  { label: "\\immini{}{}", mono: true, text: "\\immini{§}{\n\t\n}", title: "Đề bên trái, hình bên phải" },
];

const MATH_SNIPPETS: readonly Snippet[] = [
  { label: "$x$", text: "$§$", title: "Công thức trong dòng" },
  { label: "$$x$$", text: "$$§$$", title: "Công thức riêng một dòng" },
  { label: "a/b", text: "\\dfrac{§}{}", title: "Phân số \\dfrac{}{}" },
  { label: "√", text: "\\sqrt{§}", title: "Căn bậc hai" },
  { label: "xⁿ", text: "^{§}", title: "Số mũ" },
  { label: "xₙ", text: "_{§}", title: "Chỉ số dưới" },
  { label: "vectơ", text: "\\overrightarrow{§}", title: "Vectơ" },
  { label: "∠", text: "\\widehat{§}", title: "Góc (mũ)" },
  { label: "{ hệ", text: "\\begin{cases}\n\t§ \\\\\n\t\n\\end{cases}", title: "Hệ phương trình" },
  { label: "°", text: "^\\circ", title: "Độ" },
  { label: "≤", text: "\\le ", title: "Nhỏ hơn hoặc bằng" },
  { label: "≥", text: "\\ge ", title: "Lớn hơn hoặc bằng" },
  { label: "≠", text: "\\ne ", title: "Khác" },
  { label: "⇒", text: "\\Rightarrow ", title: "Suy ra" },
  { label: "∈", text: "\\in ", title: "Thuộc" },
  { label: "⊥", text: "\\perp ", title: "Vuông góc" },
  { label: "∥", text: "\\parallel ", title: "Song song" },
  { label: "π", text: "\\pi ", title: "Pi" },
  { label: "∞", text: "\\infty ", title: "Vô cực" },
  { label: "∫", text: "\\displaystyle\\int_{§}^{} ", title: "Tích phân" },
  { label: "lim", text: "\\lim\\limits_{x\\to §} ", title: "Giới hạn" },
];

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
  const index = questions.findIndex((question) => question.id === current.id);
  const editor = useRef<HTMLTextAreaElement>(null);
  const listOpen = useQuestionStore((state) => state.listOpen);
  const setListOpen = store.setListOpen;
  const [figureMenu, setFigureMenu] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(true);

  const html = useMemo(() => questionToHtml(current.source, index + 1, figures, showAnswers ? "solution" : "none"), [current.source, index, figures, showAnswers]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pasteOpen && !exportOpen) store.setOpen(false);
      if (event.key === "F5" || (event.key === "Enter" && event.ctrlKey && event.shiftKey)) {
        event.preventDefault();
        store.setPresenting(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store, pasteOpen, exportOpen]);

  const insert = (snippet: string) => {
    const area = editor.current;
    if (!area) return;
    const { selectionEnd: end, selectionStart: start, value } = area;
    const selected = value.slice(start, end);
    const [before, after = ""] = snippet.split("§");
    const next = value.slice(0, start) + before + selected + after + value.slice(end);
    store.update(current.id, next);
    requestAnimationFrame(() => {
      area.focus();
      const cursor = start + before!.length + selected.length;
      area.setSelectionRange(selected ? start + before!.length : cursor, cursor);
    });
  };

  const insertFigure = (placement: FigurePlacement) => {
    setFigureMenu(false);
    const cursor = editor.current?.selectionStart;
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
        <Button icon={<PencilRuler size={15} />} onClick={() => store.setOpen(false)} size="xs" title="Quay về khung vẽ hình (Esc)" variant="panel-toggle">
          <span className="hidden sm:inline">Về khung vẽ</span>
        </Button>
        <h2 className={clsx("ml-1 truncate text-[15px]", isBrutal ? "font-black uppercase tracking-wide" : "font-display font-semibold")}>Soạn câu hỏi</h2>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <Button icon={showAnswers ? <Eye size={15} /> : <EyeOff size={15} />} onClick={() => store.setShowAnswers(!showAnswers)} size="xs" title="Hiện/ẩn đáp án và lời giải ở phần xem trước" variant="panel-toggle">
            <span className="hidden md:inline">{showAnswers ? "Đang hiện đáp án" : "Đang ẩn đáp án"}</span>
          </Button>
          <Button active={listOpen} icon={<ListOrdered size={15} />} onClick={() => setListOpen(!listOpen)} size="xs" title="Ẩn/hiện danh sách câu" variant="panel-toggle">
            <span className="hidden md:inline">Danh sách</span>
          </Button>
          <Button icon={<ClipboardPaste size={15} />} onClick={() => setPasteOpen(true)} size="xs" title="Dán cả đề có sẵn (nhiều \\begin{ex}…\\end{ex})" variant="panel-toggle">
            <span className="hidden md:inline">Dán đề</span>
          </Button>
          <Button icon={<Download size={15} />} onClick={() => setExportOpen(true)} size="xs" title="Xuất .tex, in hoặc lưu PDF, trộn mã đề" variant="panel-toggle">
            <span className="hidden md:inline">Xuất đề</span>
          </Button>
          <Button icon={<Play size={15} />} onClick={() => store.setPresenting(true)} size="xs" title="Trình chiếu toàn màn hình (F5)" variant="primary">
            <span className="hidden sm:inline">Trình chiếu</span>
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Preview */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center gap-2 px-3 pt-2 text-[12px] text-arctic-muted sm:px-6">
            <span className="whitespace-nowrap">
              Câu {index + 1}/{questions.length}
              <span className="hidden sm:inline"> · {kindName(current.source)}</span>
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
            <div className="ndv-q mx-auto max-w-[1400px]" dangerouslySetInnerHTML={{ __html: html }} style={{ fontSize }} />
          </div>

          {/* Small LaTeX editor */}
          <div className={clsx("shrink-0", isBrutal ? "border-t-[1.5px] border-arctic-border bg-arctic-surface" : "border-t border-arctic-border/40 bg-arctic-surface")}>
            <div aria-label="Kéo để đổi chiều cao khung gõ" className="h-1.5 cursor-ns-resize hover:bg-arctic-primary/40" onPointerDown={startDrag} role="separator" />
            <div className="flex items-center gap-1 overflow-x-auto px-2 pb-1.5 pt-0.5">
              <button className={clsx(chip, "font-bold")} onClick={() => setEditorOpen(!editorOpen)} title="Thu gọn/mở khung gõ LaTeX" type="button">
                {editorOpen ? "▾ LaTeX" : "▸ LaTeX"}
              </button>
              {QUESTION_SNIPPETS.map((snippet) => (
                <button className={clsx(chip, snippet.mono && "font-mono")} key={snippet.text} onClick={() => insert(snippet.text)} title={snippet.title} type="button">
                  {snippet.label}
                </button>
              ))}
              <span className="relative shrink-0">
                <button aria-expanded={figureMenu} className={clsx(chip, "inline-flex items-center gap-1 !bg-arctic-primary/70")} onClick={() => setFigureMenu(!figureMenu)} title="Đưa hình vẽ vào câu hỏi" type="button">
                  <ImageIcon size={13} /> Chèn hình ▾
                </button>
              </span>
              <span className="mx-1 h-5 w-px shrink-0 bg-arctic-border/50" />
              {MATH_SNIPPETS.map((snippet) => (
                <button className={chip} key={snippet.text} onClick={() => insert(snippet.text)} title={`${snippet.title}: ${snippet.text.replace("§", "")}`} type="button">
                  {snippet.label}
                </button>
              ))}
            </div>
            {figureMenu ? (
              <div className={clsx("mx-2 mb-1.5 grid gap-1 p-1.5 text-[12px] sm:grid-cols-2", isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface" : "rounded-control border border-arctic-border/60 bg-arctic-raised")} role="menu">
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
              <textarea
                aria-label="Mã LaTeX của câu hỏi"
                className="block w-full resize-none border-0 bg-arctic-background/60 px-3 py-2 font-mono text-[13px] leading-[1.5] text-arctic-text outline-none"
                onChange={(event) => store.update(current.id, event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Tab") {
                    event.preventDefault();
                    insert("\t§");
                  }
                }}
                ref={editor}
                spellCheck={false}
                style={{ height: editorHeight }}
                value={current.source}
              />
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
              {questions.map((question, position) => (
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
                    onClick={() => store.select(question.id)}
                    type="button"
                  >
                    <span className="font-bold">Câu {position + 1}</span> <span className="opacity-70">· {kindName(question.source)}{keyText(question.source)}</span>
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
        <div className="mb-1.5 flex items-center gap-2 text-[11px]" key={figure.id}>
          <span className="ndv-q flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden rounded bg-white text-black [&_svg]:max-h-10 [&_svg]:max-w-14" dangerouslySetInnerHTML={{ __html: figure.svg }} />
          <span className="font-mono font-bold">{figure.id}</span>
          <button
            className="ml-auto rounded-control px-1.5 py-0.5 hover:bg-arctic-raised"
            onClick={() => {
              const state = useQuestionStore.getState();
              useGeometryStore.getState().setObjects(Object.values(figure.objects), `Sửa hình ${figure.id}`, []);
              startDrawing({ figureId: figure.id, placement: "center", questionId: state.currentId ?? state.questions[0]!.id });
            }}
            title="Mở hình này trên khung vẽ để sửa"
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
        Khi in:
        <select className="h-8 rounded-control border border-arctic-border/60 bg-arctic-background px-2" onChange={(event) => setReveal(event.target.value as typeof reveal)} value={reveal}>
          <option value="none">Đề cho học sinh (đáp án ở trang cuối)</option>
          <option value="answer">Có đánh dấu đáp án</option>
          <option value="solution">Có đáp án và lời giải</option>
        </select>
      </label>
      <div className="grid gap-2 sm:grid-cols-3">
        <Button icon={<Download size={14} />} onClick={() => downloadText(deckToTex(deck, options), name(""))} size="sm" title="Tệp .tex đầy đủ dùng gói ex_test, kèm TikZ của hình và bảng đáp án" variant="primary">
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
  if (parseQuestion(source).kind === "essay") return "";
  return ` · ${answerKey(source).replace(/\$/g, "")}`;
}

function kindName(source: string): string {
  return { choice: "Trắc nghiệm", essay: "Tự luận", short: "Trả lời ngắn", "true-false": "Đúng/sai" }[parseQuestion(source).kind];
}

function preview(source: string): string {
  return (
    parseQuestion(source)
      .body.replace(/\$[^$]*\$/g, "…")
      .replace(/\\[A-Za-z]+/g, "")
      .replace(/[{}]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60) || "(trống)"
  );
}
