import { notify } from "../../core/dialogs/dialogService";
import { create } from "zustand";

import type { GeometryObjectRecord } from "../../core/geometry";

/** One question: its ex_test source, exactly as the teacher typed it. */
export type QuestionItem = { readonly id: string; readonly source: string };

/** A figure taken from the canvas: its picture for the screen, its TikZ for the .tex file. */
export type QuestionFigure = {
  readonly id: string;
  readonly svg: string;
  readonly tikz: string;
  readonly objects: GeometryObjectRecord;
  /** Size factor chosen in the exam (1 = default); used by the preview, .tex and Word. */
  readonly scale?: number;
};

/** True when the exam has no question with any text (e.g. after deleting every question). */
export function isEmptyDeck(questions: readonly { readonly source: string }[]): boolean {
  return questions.every((question) => !question.source.trim());
}

export const FIGURE_SCALE_MIN = 0.4;
export const FIGURE_SCALE_MAX = 2.5;

export type QuestionDeck = { readonly questions: readonly QuestionItem[]; readonly figures: Readonly<Record<string, QuestionFigure>> };

/** Drawing on the canvas for a question: insert a new figure, or update figure `figureId`. */
export type PendingFigure = {
  readonly questionId: string;
  readonly placement: "side" | "center" | "cursor";
  readonly cursor?: number;
  readonly figureId?: string;
  /** The drawing that was on the canvas before a figure was opened; put back on return. */
  readonly previousObjects?: GeometryObjectRecord;
};

type QuestionState = QuestionDeck & {
  readonly pendingFigure: PendingFigure | null;
  /** "one": edit the selected question; "all": the whole exam in one editor. */
  readonly editMode: "one" | "all";
  setEditMode: (mode: "one" | "all") => void;
  /** Replaces every question's source (whole-exam editing); ids are kept by position. */
  setSources: (sources: readonly string[]) => void;
  /** Deletes a figure and its \hinhve{…} from the questions. */
  removeFigure: (id: string) => void;
  setFigureScale: (id: string, scale: number) => void;
  readonly listOpen: boolean;
  readonly keysOpen: boolean;
  setKeysOpen: (open: boolean) => void;
  setPendingFigure: (pending: PendingFigure | null) => void;
  setListOpen: (open: boolean) => void;
  readonly open: boolean;
  readonly presenting: boolean;
  readonly currentId: string | null;
  /** Preview size while composing, and size on the projector (px). */
  readonly fontSize: number;
  readonly presentFontSize: number;
  readonly presentDark: boolean;
  readonly showAnswers: boolean;
  readonly editorHeight: number;
  setOpen: (open: boolean) => void;
  setPresenting: (presenting: boolean) => void;
  select: (id: string) => void;
  add: (source?: string, afterId?: string | null) => string;
  update: (id: string, source: string) => void;
  remove: (id: string) => void;
  duplicate: (id: string) => void;
  move: (id: string, delta: number) => void;
  importText: (blocks: readonly string[]) => void;
  saveFigure: (figure: Omit<QuestionFigure, "id">, id?: string) => string;
  setFontSize: (size: number) => void;
  setPresentFontSize: (size: number) => void;
  togglePresentDark: () => void;
  setShowAnswers: (show: boolean) => void;
  setEditorHeight: (height: number) => void;
  loadDeck: (deck: QuestionDeck) => void;
};

export const NEW_CHOICE_QUESTION = String.raw`\begin{ex}
	Nội dung câu hỏi.
	\choice
	{\True $A$}
	{$B$}
	{$C$}
	{$D$}
	\loigiai{
		Lời giải.
	}
\end{ex}`;

const STORAGE_KEY = "noaddvo.questions.v1";
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value)));
let counter = 0;
const newId = () => `q${Date.now().toString(36)}${(counter += 1)}`;

type Saved = QuestionDeck & { keysOpen?: boolean; editMode?: "one" | "all"; listOpen?: boolean; fontSize?: number; presentFontSize?: number; presentDark?: boolean; editorHeight?: number };

function load(): Saved | null {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

const saved = load();
const firstQuestion: QuestionItem = { id: newId(), source: NEW_CHOICE_QUESTION };

export const useQuestionStore = create<QuestionState>((set, get) => ({
  add: (source = NEW_CHOICE_QUESTION, afterId = get().currentId) => {
    const item = { id: newId(), source };
    set((state) => {
      // Adding to an empty exam replaces its blank slot.
      if (isEmptyDeck(state.questions)) return { currentId: item.id, questions: [item] };
      const index = afterId ? state.questions.findIndex((question) => question.id === afterId) : -1;
      const questions = [...state.questions];
      questions.splice(index >= 0 ? index + 1 : questions.length, 0, item);
      return { currentId: item.id, questions };
    });
    return item.id;
  },
  currentId: saved?.questions?.[0]?.id ?? firstQuestion.id,
  duplicate: (id) => {
    const question = get().questions.find((item) => item.id === id);
    if (question) get().add(question.source, id);
  },
  editorHeight: saved?.editorHeight ?? 200,
  figures: saved?.figures ?? {},
  fontSize: saved?.fontSize ?? 28,
  importText: (blocks) => {
    if (blocks.length === 0) return;
    const items = blocks.map((source) => ({ id: newId(), source }));
    set((state) => {
      // Replace the untouched starter question instead of keeping it.
      const keep = state.questions.filter((question) => question.source !== NEW_CHOICE_QUESTION && question.source.trim() !== "");
      return { currentId: items[0]!.id, questions: [...keep, ...items] };
    });
  },
  loadDeck: (deck) =>
    set({
      currentId: deck.questions[0]?.id ?? null,
      figures: deck.figures ?? {},
      questions: deck.questions.length > 0 ? deck.questions : [{ id: newId(), source: "" }],
    }),
  move: (id, delta) =>
    set((state) => {
      const index = state.questions.findIndex((question) => question.id === id);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= state.questions.length) return {};
      const questions = [...state.questions];
      const [item] = questions.splice(index, 1);
      questions.splice(target, 0, item!);
      return { questions };
    }),
  open: false,
  editMode: saved?.editMode ?? "one",
  setEditMode: (editMode) => set({ editMode }),
  setSources: (sources) =>
    set((state) => {
      const list = sources.length > 0 ? sources : [""];
      const questions = list.map((source, index) => ({ id: state.questions[index]?.id ?? newId(), source }));
      const currentStill = questions.some((question) => question.id === state.currentId);
      return { currentId: currentStill ? state.currentId : questions[0]!.id, questions };
    }),
  removeFigure: (id) =>
    set((state) => {
      const figures = { ...state.figures };
      delete figures[id];
      const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const centered = new RegExp(`[ \\t]*\\\\begin\\{center\\}\\s*\\\\hinhve\\{${escaped}\\}\\s*\\\\end\\{center\\}[ \\t]*\\n?`, "g");
      const bare = new RegExp(`\\\\hinhve\\{${escaped}\\}`, "g");
      return { figures, questions: state.questions.map((question) => ({ ...question, source: question.source.replace(centered, "").replace(bare, "") })) };
    }),
  listOpen: saved?.listOpen ?? (typeof window === "undefined" || window.innerWidth >= 1024),
  keysOpen: saved?.keysOpen ?? true,
  setKeysOpen: (keysOpen) => set({ keysOpen }),
  pendingFigure: null,
  setPendingFigure: (pendingFigure) => set({ pendingFigure }),
  setListOpen: (listOpen) => set({ listOpen }),
  presentDark: saved?.presentDark ?? false,
  presentFontSize: saved?.presentFontSize ?? 44,
  presenting: false,
  questions: saved?.questions?.length ? saved.questions : [firstQuestion],
  remove: (id) =>
    set((state) => {
      const index = state.questions.findIndex((question) => question.id === id);
      const questions = state.questions.filter((question) => question.id !== id);
      // Deleting the last question leaves an empty exam (one blank slot), not the sample question.
      const next = questions.length > 0 ? questions : [{ id: newId(), source: "" }];
      return { currentId: next[Math.min(Math.max(index, 0), next.length - 1)]!.id, questions: next };
    }),
  saveFigure: (figure, id) => {
    const figureId = id ?? `H${Object.keys(get().figures).length + 1}`;
    let unique = figureId;
    let n = Object.keys(get().figures).length + 1;
    while (!id && get().figures[unique]) unique = `H${(n += 1)}`;
    // Updating a figure keeps the size chosen for it in the exam.
    set((state) => {
      const scale = state.figures[unique]?.scale;
      return { figures: { ...state.figures, [unique]: { ...figure, ...(scale === undefined ? {} : { scale }), id: unique } } };
    });
    return unique;
  },
  select: (id) => set({ currentId: id }),
  setEditorHeight: (height) => set({ editorHeight: clamp(height, 96, 560) }),
  setFontSize: (size) => set({ fontSize: clamp(size, 14, 80) }),
  // Opening the composer (N logo, Esc…) ends any figure drawing/viewing on the canvas.
  setOpen: (open) => set(open ? { open, pendingFigure: null } : { open }),
  setFigureScale: (id, scale) =>
    set((state) => {
      const figure = state.figures[id];
      if (!figure) return {};
      const next = Math.round(Math.min(FIGURE_SCALE_MAX, Math.max(FIGURE_SCALE_MIN, scale)) * 100) / 100;
      return { figures: { ...state.figures, [id]: { ...figure, scale: next } } };
    }),
  setPresentFontSize: (size) => set({ presentFontSize: clamp(size, 18, 120) }),
  setPresenting: (presenting) => set({ presenting }),
  setShowAnswers: (showAnswers) => set({ showAnswers }),
  showAnswers: true,
  togglePresentDark: () => set((state) => ({ presentDark: !state.presentDark })),
  update: (id, source) => set((state) => ({ questions: state.questions.map((question) => (question.id === id ? { ...question, source } : question)) })),
}));

// Keep the deck between visits.
let storageWarned = false;
let timer: ReturnType<typeof setTimeout> | null = null;
useQuestionStore.subscribe((state) => {
  if (typeof localStorage === "undefined") return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      const { editMode, editorHeight, figures, fontSize, keysOpen, listOpen, presentDark, presentFontSize, questions } = state;
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ editMode, editorHeight, figures, fontSize, keysOpen, listOpen, presentDark, presentFontSize, questions }));
    } catch {
      // Browser storage full (many figures): warn once, the project file (.ndv) still keeps everything.
      if (!storageWarned) {
        storageWarned = true;
        notify("Bộ nhớ trình duyệt đã đầy nên câu hỏi chưa tự lưu được. Hãy lưu dự án (Dự án → Lưu) để không mất câu hỏi.", "error");
      }
    }
  }, 400);
});

export function currentDeck(): QuestionDeck {
  const { figures, questions } = useQuestionStore.getState();
  return { figures, questions };
}
