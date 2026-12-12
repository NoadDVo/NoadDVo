import { clsx } from "clsx";
import { Eraser, Highlighter, PenLine, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Pen marks drawn over a presentation (question or figure): pen, highlighter,
 * eraser, clear. Marks are kept per page (`pageKey`), so going back to a question
 * shows what was written on it. Keys: B pen, H highlighter, E eraser, X clear,
 * Esc puts the pen down.
 */
export type AnnotationTool = "pen" | "highlighter" | "eraser" | null;
type Stroke = { readonly tool: "pen" | "highlighter"; readonly color: string; readonly width: number; readonly points: readonly (readonly [number, number])[] };

export const PEN_COLORS = ["#dc2626", "#2563eb", "#16a34a", "#111827", "#f59e0b"] as const;

export function useAnnotations(pageKey: string, dark: boolean) {
  const [tool, setTool] = useState<AnnotationTool>(null);
  const [color, setColor] = useState<string>(PEN_COLORS[0]);
  const [width, setWidth] = useState(4);
  const [pages, setPages] = useState<Record<string, Stroke[]>>({});
  const strokes = pages[pageKey] ?? [];
  const setStrokes = useCallback((update: (list: Stroke[]) => Stroke[]) => setPages((all) => ({ ...all, [pageKey]: update(all[pageKey] ?? []) })), [pageKey]);
  const clear = () => setStrokes(() => []);
  // The dark-colour pen becomes white on a dark background.
  const ink = dark && color === "#111827" ? "#f8fafc" : color;
  return { clear, color, ink, pages, setColor, setStrokes, setTool, setWidth, strokes, tool, width };
}

export type Annotations = ReturnType<typeof useAnnotations>;

/** Handles B / H / E / X / Esc. Returns true when the key was used. */
export function handleAnnotationKey(event: KeyboardEvent, notes: Annotations): boolean {
  const key = event.key.toLowerCase();
  if (key === "b") notes.setTool(notes.tool === "pen" ? null : "pen");
  else if (key === "h") notes.setTool(notes.tool === "highlighter" ? null : "highlighter");
  else if (key === "e") notes.setTool(notes.tool === "eraser" ? null : "eraser");
  else if (key === "x") notes.clear();
  else if (key === "escape" && notes.tool) notes.setTool(null);
  else return false;
  return true;
}

function pathOf(points: readonly (readonly [number, number])[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) {
    const [x, y] = points[0]!;
    return `M ${x} ${y} l 0.01 0`;
  }
  let d = `M ${points[0]![0]} ${points[0]![1]}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const [x, y] = points[i]!;
    const [nx, ny] = points[i + 1]!;
    d += ` Q ${x} ${y} ${(x + nx) / 2} ${(y + ny) / 2}`;
  }
  const last = points[points.length - 1]!;
  return `${d} L ${last[0]} ${last[1]}`;
}

/** The drawing surface, above the presentation. Lets clicks through when no pen is held. */
export function AnnotationOverlay({ notes }: { readonly notes: Annotations }) {
  const [current, setCurrent] = useState<Stroke | null>(null);
  const drawing = useRef(false);
  const { ink, setStrokes, strokes, tool, width } = notes;

  useEffect(() => {
    if (!tool) setCurrent(null);
  }, [tool]);

  const at = (event: React.PointerEvent): [number, number] => {
    const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
    return [Math.round((event.clientX - box.left) * 10) / 10, Math.round((event.clientY - box.top) * 10) / 10];
  };
  const eraseAt = (x: number, y: number) =>
    setStrokes((list) => list.filter((stroke) => !stroke.points.some(([px, py]) => Math.hypot(px - x, py - y) < Math.max(14, stroke.width))));

  return (
    <svg
      aria-hidden={!tool}
      className="absolute inset-0 z-[5] h-full w-full"
      onPointerDown={(event) => {
        if (!tool) return;
        event.preventDefault();
        (event.currentTarget as SVGSVGElement).setPointerCapture(event.pointerId);
        drawing.current = true;
        const point = at(event);
        if (tool === "eraser") eraseAt(...point);
        else setCurrent({ color: tool === "highlighter" ? "#facc15" : ink, points: [point], tool, width: tool === "highlighter" ? width * 5 : width });
      }}
      onPointerMove={(event) => {
        if (!drawing.current || !tool) return;
        const events = (event.nativeEvent.getCoalescedEvents?.() ?? [event.nativeEvent]) as PointerEvent[];
        const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
        const points = events.map((item) => [Math.round((item.clientX - box.left) * 10) / 10, Math.round((item.clientY - box.top) * 10) / 10] as [number, number]);
        if (tool === "eraser") points.forEach(([x, y]) => eraseAt(x, y));
        else setCurrent((stroke) => (stroke ? { ...stroke, points: [...stroke.points, ...points] } : stroke));
      }}
      onPointerUp={() => {
        drawing.current = false;
        if (current && current.points.length > 0) setStrokes((list) => [...list, current]);
        setCurrent(null);
      }}
      style={{ cursor: tool === "eraser" ? "cell" : tool ? "crosshair" : "default", pointerEvents: tool ? "auto" : "none", touchAction: tool ? "none" : "auto" }}
    >
      {[...strokes, ...(current ? [current] : [])].map((stroke, index) => (
        <path
          d={pathOf(stroke.points)}
          fill="none"
          key={index}
          stroke={stroke.color}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity={stroke.tool === "highlighter" ? 0.38 : 1}
          strokeWidth={stroke.width}
        />
      ))}
    </svg>
  );
}

/** Pen buttons for a presenter's control bar. */
export function AnnotationControls({ notes, buttonClass, dark }: { readonly notes: Annotations; readonly buttonClass: string; readonly dark: boolean }) {
  const active = (tool: AnnotationTool) => clsx(buttonClass, notes.tool === tool && "!bg-amber-500 !text-white");
  return (
    <>
      <ToolButton className={active("pen")} label="Bút (B)" onClick={() => notes.setTool(notes.tool === "pen" ? null : "pen")}>
        <PenLine size={17} />
      </ToolButton>
      <ToolButton className={active("highlighter")} label="Bút dạ quang (H)" onClick={() => notes.setTool(notes.tool === "highlighter" ? null : "highlighter")}>
        <Highlighter size={17} />
      </ToolButton>
      <ToolButton className={active("eraser")} label="Tẩy nét (E)" onClick={() => notes.setTool(notes.tool === "eraser" ? null : "eraser")}>
        <Eraser size={17} />
      </ToolButton>
      <ToolButton className={buttonClass} label="Xóa hết nét vẽ (X)" onClick={notes.clear}>
        <Trash2 size={17} />
      </ToolButton>
      {notes.tool === "pen" ? (
        <span className="flex items-center gap-1 px-1">
          {PEN_COLORS.slice(0, 4).map((color) => (
            <button
              aria-label={`Màu bút ${color}`}
              className={clsx("size-6 rounded-full ring-offset-2", notes.color === color && "ring-2 ring-amber-500", dark ? "ring-offset-[#1e293b]" : "ring-offset-white")}
              key={color}
              onClick={() => notes.setColor(color)}
              style={{ background: dark && color === "#111827" ? "#f8fafc" : color }}
              title="Màu bút"
              type="button"
            />
          ))}
          {[3, 6, 10].map((size) => (
            <button
              aria-label={`Nét ${size}px`}
              className={clsx("flex size-7 items-center justify-center rounded-md", notes.width === size ? "bg-black/15" : "hover:bg-black/10")}
              key={size}
              onClick={() => notes.setWidth(size)}
              title="Độ dày nét"
              type="button"
            >
              <span className="rounded-full" style={{ background: "currentColor", height: size, width: size }} />
            </button>
          ))}
        </span>
      ) : null}
    </>
  );
}

function ToolButton({ label, onClick, className, children }: { readonly label: string; readonly onClick: () => void; readonly className: string; readonly children: ReactNode }) {
  return (
    <button aria-label={label} className={className} onClick={onClick} title={label} type="button">
      {children}
    </button>
  );
}
