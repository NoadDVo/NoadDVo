import { clsx } from "clsx";

import { useViewportStore } from "../../app/store/viewportStore";

const PRESETS = [
  { label: "Nhạt", value: 0.6 },
  { label: "Vừa", value: 1 },
  { label: "Đậm", value: 2.2 },
  { label: "Trình chiếu", value: 4 },
] as const;

/** Grid strength: a slider plus quick presets (for TV / projector use "Trình chiếu"). */
export function GridStrengthControl() {
  const strength = useViewportStore((state) => state.gridStrength);
  const update = useViewportStore((state) => state.updateCanvasSettings);

  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-arctic-muted">
        <span id="grid-strength-label">Độ đậm lưới</span>
        <span className="font-mono normal-case tracking-normal">{Math.round(strength * 100)}%</span>
      </div>
      <input
        aria-labelledby="grid-strength-label"
        className="w-full accent-[rgb(var(--color-active))]"
        max={5}
        min={0.3}
        onChange={(event) => update({ gridStrength: Number(event.target.value) })}
        step={0.1}
        type="range"
        value={strength}
      />
      <div className="grid grid-cols-2 gap-1 min-[400px]:grid-cols-4">
        {PRESETS.map((preset) => {
          const active = Math.abs(strength - preset.value) < 0.05;
          return (
            <button
              aria-pressed={active}
              className={clsx(
                "h-7 whitespace-nowrap rounded-control border px-1 text-[10.5px] font-semibold",
                active ? "border-arctic-active bg-arctic-active text-arctic-surface" : "border-arctic-border bg-arctic-surface text-arctic-text hover:bg-arctic-raised",
              )}
              key={preset.label}
              onClick={() => update({ gridStrength: preset.value, showGrid: true })}
              type="button"
            >
              {preset.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
