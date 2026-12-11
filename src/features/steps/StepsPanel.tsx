import clsx from "clsx";
import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import { useEffect, useMemo } from "react";

import { useGeometryStore } from "../../app/store/geometryStore";
import { useIsBrutalTheme } from "../../app/store/uiStore";
import { buildConstructionSteps } from "../../core/geometry/constructionSteps";
import { useStepStore } from "./stepStore";

/**
 * "Các bước dựng hình": the construction protocol with replay — step through or
 * play the figure being built, for teaching on a projector.
 */
export function StepsPanel({ embedded = false }: { readonly embedded?: boolean }) {
  const isBrutal = useIsBrutalTheme();
  const objects = useGeometryStore((state) => state.objects);
  const { open, limit, playing, setLimit, setOpen, setPlaying } = useStepStore();
  const steps = useMemo(() => buildConstructionSteps(objects), [objects]);
  const current = limit ?? steps.length;

  useEffect(() => {
    if (!playing) return undefined;

    const timer = setInterval(() => {
      const state = useStepStore.getState();
      const next = (state.limit ?? 0) + 1;

      if (next >= steps.length) {
        state.setLimit(null);
        state.setPlaying(false);
      } else {
        state.setLimit(next);
      }
    }, 1100);

    return () => clearInterval(timer);
  }, [playing, steps.length]);

  // Leaving the steps tab shows the whole figure again.
  useEffect(() => (embedded ? () => useStepStore.getState().setOpen(false) : undefined), [embedded]);

  if (!open && !embedded) return null;

  const go = (value: number) => {
    setPlaying(false);
    setLimit(value >= steps.length ? null : Math.max(0, value));
  };

  const button = clsx(
    "inline-flex size-8 items-center justify-center",
    isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface hover:bg-arctic-active" : "rounded-control hover:bg-arctic-raised",
  );

  return (
    <aside
      className={clsx(
        "flex flex-col text-[12px] text-arctic-text",
        embedded
          ? "h-full min-h-0"
          : clsx(
              "absolute right-3 top-3 z-20 max-h-[70%] w-[320px]",
              isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface" : "rounded-card border border-arctic-border bg-arctic-surface/95 shadow-xl backdrop-blur-[var(--blur-panel)]",
            ),
      )}
    >
      <header className="flex items-center justify-between gap-2 px-4 pb-2 pt-3">
        <div>
          {embedded ? null : <h2 className={clsx(isBrutal ? "text-[12px] font-bold uppercase tracking-wide" : "font-display text-[15px] font-semibold")}>Các bước dựng hình</h2>}
          <p className="text-[11px] text-arctic-muted">
            Bước {current}/{steps.length}
          </p>
        </div>
        {embedded ? null : (
          <button aria-label="Đóng" className={button} onClick={() => setOpen(false)} type="button">
            <X size={15} />
          </button>
        )}
      </header>
      <div className="flex items-center gap-2 px-4 pb-3">
        <button aria-label="Bước trước" className={button} onClick={() => go(current - 1)} type="button">
          <ChevronLeft size={16} />
        </button>
        <button
          aria-label={playing ? "Tạm dừng" : "Phát"}
          className={clsx(button, !isBrutal && "bg-arctic-strong text-arctic-strong-text hover:bg-arctic-strong")}
          onClick={() => {
            if (playing) {
              setPlaying(false);
            } else {
              setLimit(current >= steps.length ? 0 : current);
              setPlaying(true);
            }
          }}
          type="button"
        >
          {playing ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <button aria-label="Bước sau" className={button} onClick={() => go(current + 1)} type="button">
          <ChevronRight size={16} />
        </button>
        <input
          aria-label="Chọn bước"
          className="min-w-0 flex-1 accent-[rgb(var(--color-primary))]"
          max={steps.length}
          min={0}
          onChange={(event) => go(Number(event.target.value))}
          type="range"
          value={current}
        />
      </div>
      <ol className="min-h-0 flex-1 overflow-auto border-t border-arctic-border/60 py-1">
        {steps.length === 0 ? <li className="px-4 py-3 text-arctic-muted">Chưa có bước nào. Hãy vẽ hình.</li> : null}
        {steps.map((step) => (
          <li key={step.index}>
            <button
              className={clsx(
                "flex w-full gap-2 px-4 py-1.5 text-left",
                step.index <= current ? "text-arctic-text" : "text-arctic-muted/60",
                step.index === current && (isBrutal ? "bg-arctic-active font-bold" : "bg-arctic-active text-arctic-active-text"),
              )}
              onClick={() => go(step.index)}
              type="button"
            >
              <span className="w-6 shrink-0 text-right font-mono text-[11px] opacity-70">{step.index}.</span>
              <span>{step.description}</span>
            </button>
          </li>
        ))}
      </ol>
    </aside>
  );
}
