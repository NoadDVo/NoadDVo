import { clsx } from "clsx";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Minus,
  Moon,
  Plus,
  Sun,
  Timer,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { parseQuestion, questionNumbers } from "../../core/questions/exParser";
import { questionToHtml, type RevealLevel } from "./questionHtml";
import {
  AnnotationControls,
  AnnotationOverlay,
  handleAnnotationKey,
  useAnnotations,
} from "../presentation/Annotations";
import { useQuestionStore } from "./questionStore";

/**
 * Projector view: one question at a time, large type, answers hidden until the
 * teacher presses Space. ← → change question, + − change the size, T light/dark,
 * G timer, Esc back to the editor.
 */
export function QuestionPresenter() {
  const questions = useQuestionStore((state) => state.questions);
  const figures = useQuestionStore((state) => state.figures);
  const fontSize = useQuestionStore((state) => state.presentFontSize);
  const dark = useQuestionStore((state) => state.presentDark);
  const startId = useQuestionStore((state) => state.currentId);
  const store = useQuestionStore.getState();
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      questions.findIndex((question) => question.id === startId),
    ),
  );
  const [reveal, setReveal] = useState<RevealLevel>("none");
  const [timerOn, setTimerOn] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStart = useRef<number | null>(null);
  const question = questions[Math.min(index, questions.length - 1)]!;
  const notes = useAnnotations(question.id, dark);
  const penHeld = useRef(false);
  penHeld.current = notes.tool !== null;
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const hasSolution = useMemo(
    () => Boolean(parseQuestion(question.source).solution),
    [question.source],
  );
  // Only \begin{ex} blocks are numbered "Câu k"; plain text is shown without a number.
  const numbers = useMemo(() => questionNumbers(questions.map((item) => item.source)), [questions]);
  const total = numbers.filter((value) => value !== null).length;
  const number = numbers[index] ?? null;
  const html = useMemo(
    () => questionToHtml(question.source, number, figures, reveal),
    [question.source, number, figures, reveal],
  );

  const go = (delta: number) => {
    const next = Math.min(questions.length - 1, Math.max(0, index + delta));
    if (next === index) return;
    setIndex(next);
    setReveal("none");
    setSeconds(0);
    store.select(questions[next]!.id);
  };
  const cycleReveal = () =>
    setReveal((value) =>
      value === "none"
        ? "answer"
        : value === "answer" && hasSolution
          ? "solution"
          : "none",
    );
  const exit = () => {
    if (document.fullscreenElement)
      void document.exitFullscreen().catch(() => undefined);
    store.setPresenting(false);
  };

  useEffect(() => {
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
    const onFullscreen = () => {
      // Esc while holding the pen only puts the pen down (the browser leaves full screen by itself).
      if (!document.fullscreenElement && !penHeld.current)
        useQuestionStore.getState().setPresenting(false);
      if (penHeld.current) notesRef.current.setTool(null);
    };
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => document.removeEventListener("fullscreenchange", onFullscreen);
  }, []);

  useEffect(() => {
    if (!timerOn) return;
    const id = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(id);
  }, [timerOn]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (handleAnnotationKey(event, notes)) {
        event.preventDefault();
        return;
      }
      const key = event.key;
      if (["ArrowRight", "PageDown", "ArrowDown", "n", "N"].includes(key))
        go(1);
      else if (["ArrowLeft", "PageUp", "ArrowUp", "p", "P"].includes(key))
        go(-1);
      else if (key === " " || key === "Enter") cycleReveal();
      else if (key === "+" || key === "=")
        store.setPresentFontSize(
          useQuestionStore.getState().presentFontSize + 4,
        );
      else if (key === "-" || key === "_")
        store.setPresentFontSize(
          useQuestionStore.getState().presentFontSize - 4,
        );
      else if (key === "t" || key === "T") store.togglePresentDark();
      else if (key === "g" || key === "G") setTimerOn((value) => !value);
      else if (key === "Home") go(-questions.length);
      else if (key === "End") go(questions.length);
      else if (key === "Escape") exit();
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const wake = () => {
    setControlsVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControlsVisible(false), 2800);
  };
  useEffect(() => {
    wake();
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, []);

  const button = clsx(
    "inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg px-3 text-[15px] font-semibold",
    dark ? "bg-white/10 hover:bg-white/20" : "bg-black/5 hover:bg-black/10",
  );

  return (
    <div
      aria-label="Trình chiếu câu hỏi"
      className={clsx(
        "fixed inset-0 z-[80] flex flex-col",
        dark
          ? "ndv-present-dark bg-[#0b1220] text-[#f8fafc]"
          : "bg-white text-[#0b0f14]",
      )}
      onMouseMove={wake}
      onTouchEnd={(event) => {
        if (notes.tool) return;
        const start = touchStart.current;
        const end = event.changedTouches[0]?.clientX;
        if (start !== null && end !== undefined && Math.abs(end - start) > 60)
          go(end < start ? 1 : -1);
        touchStart.current = null;
      }}
      onTouchStart={(event) => {
        touchStart.current = event.touches[0]?.clientX ?? null;
        wake();
      }}
      role="dialog"
    >
      {/* Toolbar lives in its own row at the top so it never covers an enlarged question. */}
      <div className="relative z-10 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-3">
        <span className="min-w-[90px] text-[15px] opacity-60">
          {number ? `Câu ${number}/${total}` : ""}
        </span>
        <div
          className={clsx(
            "mx-auto transition-opacity duration-300",
            controlsVisible ? "opacity-100" : "pointer-events-none opacity-0",
          )}
        >
          <div
            className={clsx(
              "flex flex-wrap items-center justify-center gap-1.5 rounded-xl p-1.5 shadow-sm",
              dark ? "bg-[#1e293b]" : "bg-white ring-1 ring-black/10",
            )}
          >
            <Control
              className={button}
              label="Câu trước (←)"
              onClick={() => go(-1)}
            >
              <ChevronLeft size={18} />
            </Control>
            <Control
              className={button}
              label="Câu sau (→)"
              onClick={() => go(1)}
            >
              <ChevronRight size={18} />
            </Control>
            <Control
              className={clsx(
                button,
                reveal !== "none" && "!bg-green-600 !text-white",
              )}
              label="Hiện đáp án, rồi lời giải (Space)"
              onClick={cycleReveal}
            >
              <Eye size={17} />
              {reveal === "none"
                ? "Hiện đáp án"
                : reveal === "answer" && hasSolution
                  ? "Xem lời giải"
                  : "Ẩn"}
            </Control>
            <Control
              className={button}
              label="Chữ nhỏ hơn (−)"
              onClick={() => store.setPresentFontSize(fontSize - 4)}
            >
              <Minus size={17} />
            </Control>
            <span className="w-12 text-center text-[13px] tabular-nums opacity-70">
              {fontSize}px
            </span>
            <Control
              className={button}
              label="Chữ to hơn (+)"
              onClick={() => store.setPresentFontSize(fontSize + 4)}
            >
              <Plus size={17} />
            </Control>
            <Control
              className={button}
              label="Nền sáng / tối (T)"
              onClick={() => store.togglePresentDark()}
            >
              {dark ? <Sun size={17} /> : <Moon size={17} />}
            </Control>
            <Control
              className={clsx(button, timerOn && "!bg-amber-500 !text-white")}
              label="Đồng hồ đếm giờ (G)"
              onClick={() => setTimerOn((value) => !value)}
            >
              <Timer size={17} />
            </Control>
            <AnnotationControls
              buttonClass={button}
              dark={dark}
              notes={notes}
            />
            <Control
              className={button}
              label="Thoát trình chiếu (Esc)"
              onClick={exit}
            >
              <X size={17} />
            </Control>
          </div>
        </div>
        <span className="min-w-[90px] text-right font-mono text-[22px] tabular-nums">
          {timerOn
            ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
            : ""}
        </span>
      </div>
      <div className="flex min-h-0 flex-1 overflow-auto px-[4vw] pb-[3vh] pt-[2vh]">
        <div
          className="ndv-q m-auto w-full max-w-[1600px]"
          dangerouslySetInnerHTML={{ __html: html }}
          style={{
            fontSize,
            ["--ndv-q-accent" as string]: dark ? "#7dd3fc" : "#1d4ed8",
          }}
        />
      </div>

      <AnnotationOverlay notes={notes} />
    </div>
  );
}

function Control({
  label,
  onClick,
  className,
  children,
}: {
  readonly label: string;
  readonly onClick: () => void;
  readonly className: string;
  readonly children: ReactNode;
}) {
  return (
    <button
      aria-label={label}
      className={className}
      onClick={onClick}
      title={label}
      type="button"
    >
      {children}
    </button>
  );
}
