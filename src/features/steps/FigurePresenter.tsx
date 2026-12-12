import { clsx } from "clsx";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Grid3x3,
  Maximize,
  Minus,
  Pause,
  Play,
  Plus,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { useGeometryStore } from "../../app/store/geometryStore";
import { useViewportStore } from "../../app/store/viewportStore";
import { fitViewportToObjects } from "../../core/context/actions/CanvasActions";
import { buildConstructionSteps } from "../../core/geometry/constructionSteps";
import { Canvas } from "../canvas";
import { useStepStore } from "./stepStore";
import {
  AnnotationControls,
  AnnotationOverlay,
  handleAnnotationKey,
  useAnnotations,
} from "../presentation/Annotations";

/**
 * "Trình chiếu hình vẽ": the canvas alone, full screen, revealing the figure one
 * construction step at a time with a large caption. The figure stays live (points
 * can still be dragged). ← → steps, Space plays, F fits, + − zoom, L grid, Esc exits.
 */
export function FigurePresenter() {
  const objects = useGeometryStore((state) => state.objects);
  const limit = useStepStore((state) => state.limit);
  const playing = useStepStore((state) => state.playing);
  const showGrid = useViewportStore((state) => state.showGrid);
  const steps = useMemo(() => buildConstructionSteps(objects), [objects]);
  const current = limit ?? steps.length;
  const [controlsVisible, setControlsVisible] = useState(true);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const store = useStepStore.getState();
  const notes = useAnnotations("figure", false);
  const penHeld = useRef(false);
  penHeld.current = notes.tool !== null;
  const notesRef = useRef(notes);
  notesRef.current = notes;

  const go = (value: number) => {
    store.setPlaying(false);
    store.setLimit(value >= steps.length ? null : Math.max(1, value));
  };
  const fit = () => fitViewportToObjects(useGeometryStore.getState().objects);
  const zoom = (factor: number) => {
    const viewport = useViewportStore.getState();
    viewport.zoomAt(
      { x: viewport.viewport.width / 2, y: viewport.viewport.height / 2 },
      factor,
    );
  };
  const toggleGrid = () => {
    const viewport = useViewportStore.getState();
    viewport.updateCanvasSettings({
      showAxes: !viewport.showGrid,
      showGrid: !viewport.showGrid,
    });
  };
  const exit = () => {
    if (document.fullscreenElement)
      void document.exitFullscreen().catch(() => undefined);
    useStepStore.getState().setPresenting(false);
  };

  // Enter: full screen, start at the first step, fit the figure.
  useEffect(() => {
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
    useGeometryStore.getState().clearSelection();
    const count = buildConstructionSteps(
      useGeometryStore.getState().objects,
    ).length;
    useStepStore.getState().setLimit(count > 1 ? 1 : null);
    const timer = setTimeout(fit, 250);
    const onFullscreen = () => {
      if (!document.fullscreenElement && !penHeld.current)
        useStepStore.getState().setPresenting(false);
      if (penHeld.current) notesRef.current.setTool(null);
      setTimeout(fit, 150);
    };
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, []);

  // Auto play.
  useEffect(() => {
    if (!playing) return undefined;
    const timer = setInterval(() => {
      const state = useStepStore.getState();
      const next = (state.limit ?? steps.length) + 1;
      if (next >= steps.length) {
        state.setLimit(null);
        state.setPlaying(false);
      } else state.setLimit(next);
    }, 1400);
    return () => clearInterval(timer);
  }, [playing, steps.length]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA")
      )
        return;
      if (handleAnnotationKey(event, notes)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const key = event.key;
      if (["ArrowRight", "PageDown", "ArrowDown"].includes(key))
        go(current + 1);
      else if (["ArrowLeft", "PageUp", "ArrowUp"].includes(key))
        go(current - 1);
      else if (key === "Home") go(1);
      else if (key === "End") go(steps.length);
      else if (key === " ") {
        if (!playing && current >= steps.length) store.setLimit(1);
        store.setPlaying(!playing);
      } else if (key === "f" || key === "F") fit();
      else if (key === "+" || key === "=") zoom(1.2);
      else if (key === "-" || key === "_") zoom(1 / 1.2);
      else if (key === "l" || key === "L") toggleGrid();
      else if (key === "Escape") exit();
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  const wake = () => {
    setControlsVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControlsVisible(false), 3000);
  };
  useEffect(() => {
    wake();
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, []);

  const description =
    current > 0 && current <= steps.length
      ? steps[current - 1]?.description
      : "";
  const button =
    "inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg bg-black/5 px-3 text-[15px] font-semibold hover:bg-black/10";

  return (
    <div
      aria-label="Trình chiếu hình vẽ"
      className="fixed inset-0 z-[80] flex flex-col bg-white text-[#0b0f14]"
      onMouseMove={wake}
      onTouchStart={wake}
      role="dialog"
    >
      {/* Toolbar sits in its own row at the top, out of the drawing's way. */}
      <div
        className={clsx(
          "relative z-10 flex shrink-0 justify-center px-4 pt-3 pb-2 transition-opacity duration-300",
          controlsVisible ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      >
        <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-xl bg-white p-1.5 shadow-sm ring-1 ring-black/10">
          <Control
            className={button}
            label="Bước đầu (Home)"
            onClick={() => go(1)}
          >
            <ChevronsLeft size={18} />
          </Control>
          <Control
            className={button}
            label="Bước trước (←)"
            onClick={() => go(current - 1)}
          >
            <ChevronLeft size={18} />
          </Control>
          <Control
            className={clsx(button, playing && "!bg-green-600 !text-white")}
            label="Tự chạy từng bước (Space)"
            onClick={() => {
              if (!playing && current >= steps.length) store.setLimit(1);
              store.setPlaying(!playing);
            }}
          >
            {playing ? <Pause size={17} /> : <Play size={17} />}
          </Control>
          <Control
            className={button}
            label="Bước sau (→)"
            onClick={() => go(current + 1)}
          >
            <ChevronRight size={18} />
          </Control>
          <Control
            className={button}
            label="Hiện cả hình (End)"
            onClick={() => go(steps.length)}
          >
            <ChevronsRight size={18} />
          </Control>
          <span className="mx-1 h-6 w-px bg-black/10" />
          <Control
            className={button}
            label="Thu nhỏ (−)"
            onClick={() => zoom(1 / 1.2)}
          >
            <Minus size={17} />
          </Control>
          <Control
            className={button}
            label="Phóng to (+)"
            onClick={() => zoom(1.2)}
          >
            <Plus size={17} />
          </Control>
          <Control className={button} label="Vừa khung hình (F)" onClick={fit}>
            <Maximize size={17} />
          </Control>
          <Control
            className={clsx(button, showGrid && "!bg-black/15")}
            label="Bật/tắt lưới và trục (L)"
            onClick={toggleGrid}
          >
            <Grid3x3 size={17} />
          </Control>
          <span className="mx-1 h-6 w-px bg-black/10" />
          <AnnotationControls buttonClass={button} dark={false} notes={notes} />
          <Control
            className={button}
            label="Thoát trình chiếu (Esc)"
            onClick={exit}
          >
            <X size={17} />
          </Control>
        </div>
      </div>
      <div className="relative min-h-0 flex-1">
        <div className="h-full [&>*]:h-full">
          <Canvas />
        </div>
        <AnnotationOverlay notes={notes} />
      </div>
      {steps.length > 0 ? (
        <div className="shrink-0 border-t border-black/10 bg-white px-6 py-3 text-center">
          <span className="mr-3 text-[18px] font-bold text-[#1d4ed8]">
            Bước {current}/{steps.length}
          </span>
          <span className="text-[24px] leading-snug">{description}</span>
        </div>
      ) : null}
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
