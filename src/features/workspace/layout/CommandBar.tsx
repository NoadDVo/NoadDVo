import clsx from "clsx";
import { useRef, useState } from "react";

import { useIsBrutalTheme } from "../../../app/store/uiStore";
import { runCommand, SHAPES } from "../../../core/commands/commandLine";
import { SOLIDS } from "../../../core/commands/solids";
import { ROUND_SOLIDS } from "../../../core/commands/roundSolids";

/**
 * Command bar in the status bar: type `A(1; √3)`, `M chia AB 1:2`,
 * `tam giác đều 4`… and press Enter. The "Hình mẫu" menu inserts a shape command.
 */
export function CommandBar() {
  const isBrutal = useIsBrutalTheme();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [shapesOpen, setShapesOpen] = useState(false);


  const execute = () => {
    const result = runCommand(value);
    setFeedback(result);

    if (result.ok) {
      setHistory((items) => [value, ...items.filter((item) => item !== value)].slice(0, 30));
      setHistoryIndex(-1);
      setValue("");
    }
  };

  const insertSolid = (key: string) => {
    const spec = SOLIDS[key];

    setValue(`${key} ${spec?.[2].join(" ") ?? ""}`.trim());
    setFeedback({ message: `Cú pháp: ${spec?.[1] ?? key}. Sửa số rồi nhấn Enter.`, ok: true });
    setShapesOpen(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const insertShape = (key: string) => {
    const usage = SHAPES[key]?.[1] ?? key;
    const defaults: Record<string, string> = {
      "bình hành": "5 3 60",
      "chữ nhật": "5 3",
      "hình vuông": "3",
      "lục giác đều": "2",
      "ngũ giác đều": "2",
      "tam giác": "5 4 60",
      "tam giác cân": "6 4",
      "tam giác vuông": "3 4",
      "tam giác đều": "4",
      "thang cân": "6 3 2",
      "thang vuông": "6 3 3",
      thoi: "4 60",
    };

    setValue(`${key} ${defaults[key] ?? ""}`.trim());
    setFeedback({ message: `Cú pháp: ${usage}. Sửa số rồi nhấn Enter.`, ok: true });
    setShapesOpen(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  return (
    <div className="relative flex min-w-0 flex-1 items-center gap-2 md:flex-none">
      <span className={clsx("shrink-0", isBrutal ? "font-bold" : "text-arctic-muted")}>›</span>
      <input
        aria-label="Lệnh dựng hình"
        className={clsx(
          "h-7 w-full min-w-0 bg-transparent px-1 text-[12px] md:h-5 md:w-[260px] md:text-[11px] text-arctic-text outline-none placeholder:text-arctic-muted/70",
          isBrutal ? "border-b border-arctic-border" : "rounded-control border border-arctic-border px-2",
        )}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          event.stopPropagation();

          if (event.key === "Enter") {
            execute();
          } else if (event.key === "Escape") {
            setValue("");
            setFeedback(null);
            (event.target as HTMLInputElement).blur();
          } else if (event.key === "ArrowUp" && history.length > 0) {
            event.preventDefault();
            const next = Math.min(history.length - 1, historyIndex + 1);
            setHistoryIndex(next);
            setValue(history[next] ?? "");
          } else if (event.key === "ArrowDown") {
            event.preventDefault();
            const next = Math.max(-1, historyIndex - 1);
            setHistoryIndex(next);
            setValue(next === -1 ? "" : history[next] ?? "");
          }
        }}
        ref={inputRef}
        title="Gõ lệnh rồi nhấn Enter. ↑/↓ xem lại lệnh cũ."
        value={value}
      />
      <button
        className={clsx(
          "shrink-0 px-2 text-[11px]",
          isBrutal ? "border border-arctic-border" : "rounded-control bg-arctic-raised hover:bg-arctic-active",
        )}
        onClick={() => setShapesOpen((open) => !open)}
        type="button"
      >
        Lệnh mẫu
      </button>
      {shapesOpen ? (
        <div
          className={clsx(
            "absolute bottom-8 left-0 z-50 grid max-h-[70vh] w-[min(380px,calc(100vw-16px))] grid-cols-2 gap-1 overflow-auto p-2 text-[12px]",
            isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface" : "rounded-card border border-arctic-border bg-arctic-surface shadow-xl",
          )}
        >
          <p className="col-span-2 px-2 pt-1 text-[10px] font-semibold text-arctic-muted">Hình phẳng (chèn lệnh, sửa số rồi Enter)</p>
          {Object.keys(SHAPES).map((key) => (
            <button
              className={clsx("px-2 py-1.5 text-left capitalize hover:bg-arctic-active hover:text-arctic-active-text", !isBrutal && "rounded-md")}
              key={key}
              onClick={() => insertShape(key)}
              type="button"
            >
              {key}
            </button>
          ))}
          <p className="col-span-2 px-2 pt-2 text-[10px] font-semibold text-arctic-muted">Hình không gian (cạnh khuất nét đứt)</p>
          {Object.keys(SOLIDS).map((key) => (
            <button
              className={clsx("px-2 py-1.5 text-left capitalize hover:bg-arctic-active hover:text-arctic-active-text", !isBrutal && "rounded-md")}
              key={key}
              onClick={() => insertSolid(key)}
              type="button"
            >
              {key === "chóp sa vuông góc" ? "chóp SA ⊥ đáy" : key}
            </button>
          ))}
          {Object.keys(ROUND_SOLIDS).map((key) => (
            <button
              className={clsx("px-2 py-1.5 text-left capitalize hover:bg-arctic-active hover:text-arctic-active-text", !isBrutal && "rounded-md")}
              key={key}
              onClick={() => {
                setValue(`${key} ${ROUND_SOLIDS[key]![1].join(" ")}`);
                setFeedback({ message: `Cú pháp: ${ROUND_SOLIDS[key]![0]}. Sửa số rồi nhấn Enter.`, ok: true });
                setShapesOpen(false);
                requestAnimationFrame(() => inputRef.current?.focus());
              }}
              type="button"
            >
              {key}
            </button>
          ))}
          <p className="col-span-2 px-2 pt-2 text-[10px] font-semibold text-arctic-muted">Đồ thị: gõ y = x^2 - 2x, y = sin(x) x từ -pi đến 2pi</p>
        </div>
      ) : null}
      {feedback ? (
        <span className={clsx("truncate", feedback.ok ? "text-arctic-muted" : "text-[rgb(var(--color-danger))]")} title={feedback.message}>
          {feedback.message}
        </span>
      ) : null}
    </div>
  );
}
