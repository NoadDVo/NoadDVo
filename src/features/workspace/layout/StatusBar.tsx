import { useUiStore, useIsBrutalTheme } from "../../../app/store/uiStore";
import { useViewportStore } from "../../../app/store/viewportStore";
import clsx from "clsx";
import { CommandBar } from "./CommandBar";
import { useMathKeyboardStore } from "../../math-keyboard/mathKeyboardStore";

function formatCoordinate(value: number): string {
  const rounded = Number(value.toFixed(2));

  return Object.is(rounded, -0) ? "0" : String(rounded);
}

export function StatusBar() {
  const viewport = useViewportStore((state) => state.viewport);
  const pointerWorld = useViewportStore((state) => state.pointerWorld);
  const snapEnabled = useViewportStore((state) => state.snapEnabled);
  const snapTemporarilyDisabled = useViewportStore(
    (state) => state.snapTemporarilyDisabled,
  );
  const gridSize = useViewportStore((state) => state.gridSize);
  const keyboardModeHint = useUiStore((state) => state.keyboardModeHint);
  const effectiveSnapEnabled = snapEnabled && !snapTemporarilyDisabled;
  const modeLabel =
    keyboardModeHint === "pan"
      ? "Kéo trang"
      : keyboardModeHint === "snap-off"
        ? "Tắt bắt điểm"
        : keyboardModeHint === "constraint"
          ? "Ràng buộc"
          : "Sẵn sàng";
  const statusItems = [
    ["Thu phóng", `${Math.round((viewport.scale / 48) * 100)}%`],
    ["X", formatCoordinate(pointerWorld.x)],
    ["Y", formatCoordinate(pointerWorld.y)],
    ["Bắt điểm", effectiveSnapEnabled ? `Lưới ${gridSize}` : "Tắt"],
    ...(modeLabel && modeLabel !== "Sẵn sàng" ? [["Chế độ", modeLabel] as [string, string]] : []),
  ] as const;

  const isBrutal = useIsBrutalTheme();

  return (
    <footer className={clsx(
      "relative z-30 flex h-10 shrink-0 items-center gap-2 border-t px-2 font-mono text-[11px] backdrop-blur-panel md:h-8 md:gap-4 md:px-4",
      isBrutal ? "border-arctic-border/10 bg-arctic-surface text-arctic-text" : "",
      !isBrutal ? "border-arctic-border bg-arctic-background text-arctic-muted" : ""
    )}>
      <CommandBar />
      <button
        className={clsx("shrink-0 px-2 text-[11px]", isBrutal ? "border border-arctic-border" : "rounded-control bg-arctic-raised hover:bg-arctic-active")}
        onClick={() => useMathKeyboardStore.getState().toggle()}
        onMouseDown={(event) => event.preventDefault()}
        aria-label="Bàn phím toán học"
        title="Bàn phím toán học (Ctrl+M)"
        type="button"
      >
        ⌨<span className="hidden sm:inline"> Bàn phím</span>
      </button>
      <div className="ml-auto hidden shrink-0 items-center gap-4 md:flex">
      {statusItems.map(([label, value]) => (
        <div className="flex items-center gap-1.5" key={label}>
          <span className={clsx(
            "uppercase tracking-[0.12em]",
            isBrutal ? "text-arctic-text/60" : "text-arctic-muted"
          )}>
            {label}
          </span>
          <span className={clsx(
            isBrutal ? "text-arctic-text" : "text-arctic-text"
          )}>{value}</span>
        </div>
      ))}
      </div>
    </footer>
  );
}
