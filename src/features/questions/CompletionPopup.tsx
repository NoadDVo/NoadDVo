import { clsx } from "clsx";
import katex from "katex";

import { KATEX_MACROS } from "../../core/questions/latexExtras";

import { useIsBrutalTheme } from "../../app/store/uiStore";
import type { Completion } from "./latexTyping";

const previews = new Map<string, string>();
const preview = (tex: string) => {
  let html = previews.get(tex);
  if (!html) {
    html = katex.renderToString(tex, { macros: { ...KATEX_MACROS }, output: "html", strict: "ignore", throwOnError: false });
    previews.set(tex, html);
  }
  return html;
};

/** Pixel position of a character in a textarea (mirror element technique). */
export function caretPosition(area: HTMLTextAreaElement, index: number): { readonly left: number; readonly top: number } {
  const style = getComputedStyle(area);
  const mirror = document.createElement("div");
  for (const name of ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "paddingTop", "paddingLeft", "paddingRight", "borderLeftWidth", "borderTopWidth", "tabSize", "boxSizing"] as const) {
    mirror.style[name] = style[name];
  }
  mirror.style.position = "absolute";
  mirror.style.visibility = "hidden";
  mirror.style.whiteSpace = "pre-wrap";
  mirror.style.overflowWrap = "break-word";
  mirror.style.width = `${area.clientWidth}px`;
  mirror.textContent = area.value.slice(0, index);
  const marker = document.createElement("span");
  marker.textContent = "​";
  mirror.appendChild(marker);
  document.body.appendChild(mirror);
  const position = { left: marker.offsetLeft, top: marker.offsetTop + parseFloat(style.lineHeight || "18") };
  document.body.removeChild(mirror);
  return { left: position.left - area.scrollLeft, top: position.top - area.scrollTop };
}

/** Suggestions after "\": ↑ ↓ to choose, Enter or Tab to insert, Esc to close. */
export function CompletionPopup({ items, active, left, top, onPick }: { readonly items: readonly Completion[]; readonly active: number; readonly left: number; readonly top: number; readonly onPick: (item: Completion) => void }) {
  const isBrutal = useIsBrutalTheme();
  if (items.length === 0) return null;
  return (
    <div
      className={clsx(
        "absolute z-40 w-[260px] overflow-hidden text-[12px]",
        isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface shadow-brutal-sm" : "rounded-[10px] border border-arctic-border/50 bg-arctic-surface shadow-xl",
      )}
      role="listbox"
      style={{ left, top }}
    >
      {items.map((item, index) => (
        <button
          aria-selected={index === active}
          className={clsx("flex w-full items-center gap-2 px-2.5 py-1 text-left", index === active ? (isBrutal ? "bg-arctic-primary" : "bg-arctic-raised") : "hover:bg-arctic-raised/60")}
          key={item.name}
          onClick={() => onPick(item)}
          onMouseDown={(event) => event.preventDefault()}
          role="option"
          type="button"
        >
          <span className="font-mono font-semibold">\{item.name}</span>
          {item.preview ? (
            <span className="ml-auto shrink-0 text-[13px]" dangerouslySetInnerHTML={{ __html: preview(item.preview) }} />
          ) : (
            <span className="ml-auto truncate text-arctic-muted">{item.hint}</span>
          )}
        </button>
      ))}
      <div className="border-t border-arctic-border/40 px-2.5 py-1 text-[10.5px] text-arctic-muted">↑↓ chọn · Enter chèn · Esc đóng</div>
    </div>
  );
}
