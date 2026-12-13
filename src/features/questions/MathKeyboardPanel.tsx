import { clsx } from "clsx";
import katex from "katex";

import { KATEX_MACROS } from "../../core/questions/latexExtras";
import { X } from "lucide-react";
import { useMemo, useState } from "react";

import { useIsBrutalTheme } from "../../app/store/uiStore";
import { MATH_KEY_GROUPS, type MathKey } from "./mathKeys";

const rendered = new Map<string, string>();
function typeset(tex: string): string {
  let html = rendered.get(tex);
  if (!html) {
    html = katex.renderToString(tex, { macros: { ...KATEX_MACROS }, displayMode: false, output: "html", strict: "ignore", throwOnError: false });
    rendered.set(tex, html);
  }
  return html;
}

/** Pop-up math keyboard above the LaTeX editor: groups as tabs, keys show the formula they insert. */
export function MathKeyboardPanel({ onKey, onClose }: { readonly onKey: (key: MathKey) => void; readonly onClose: () => void }) {
  const isBrutal = useIsBrutalTheme();
  const [group, setGroup] = useState(0);
  const keys = MATH_KEY_GROUPS[group]!.keys;
  const faces = useMemo(() => keys.map((key) => typeset(key.show)), [keys]);

  return (
    <aside
      aria-label="Bàn phím toán"
      className={clsx(
        "flex max-h-[min(46vh,340px)] w-[min(640px,100%)] flex-col",
        isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface shadow-brutal" : "rounded-[14px] border border-arctic-border/50 bg-arctic-surface shadow-2xl",
      )}
    >
      <div className="flex items-center gap-1 px-2 pt-1.5">
        <span className="text-[12px] font-bold">∑ Bàn phím toán</span>
        <button aria-label="Đóng bàn phím toán" className="ml-auto rounded-control p-1 text-arctic-muted hover:bg-arctic-raised hover:text-arctic-text" onClick={onClose} title="Đóng bàn phím toán" type="button">
          <X size={14} />
        </button>
      </div>
      <div className="flex flex-wrap gap-1 px-2 pb-1.5 pt-1" role="tablist">
        {MATH_KEY_GROUPS.map((item, position) => (
          <button
            aria-selected={position === group}
            className={clsx(
              "h-6 whitespace-nowrap px-2 text-[11px]",
              isBrutal
                ? clsx("border-[1.5px] border-arctic-border", position === group ? "bg-arctic-primary font-bold" : "bg-arctic-surface hover:bg-arctic-raised")
                : clsx("rounded-full", position === group ? "bg-arctic-strong text-arctic-strong-text" : "text-arctic-muted hover:bg-arctic-raised hover:text-arctic-text"),
            )}
            key={item.name}
            onClick={() => setGroup(position)}
            role="tab"
            type="button"
          >
            {item.name}
          </button>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 auto-rows-[minmax(38px,auto)] grid-cols-[repeat(auto-fill,minmax(46px,1fr))] content-start gap-1 overflow-y-auto px-2 pb-2">
        {keys.map((key, position) => (
          <button
            className={clsx(
              "ndv-mathkey flex items-center justify-center overflow-hidden px-1 py-1 text-[14px] leading-none",
              key.show.length > 16 && "col-span-2",
              isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-background hover:bg-arctic-primary" : "rounded-[8px] border border-arctic-border/50 bg-arctic-background hover:bg-arctic-raised",
            )}
            dangerouslySetInnerHTML={{ __html: faces[position]! }}
            key={key.tex}
            onClick={() => onKey(key)}
            onMouseDown={(event) => event.preventDefault()}
            title={`${key.title}: ${key.tex.replace("§", "…")}`}
            type="button"
          />
        ))}
      </div>
    </aside>
  );
}
