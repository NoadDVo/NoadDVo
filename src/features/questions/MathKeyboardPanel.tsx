import { clsx } from "clsx";
import katex from "katex";
import { useMemo, useState } from "react";

import { useIsBrutalTheme } from "../../app/store/uiStore";
import { MATH_KEY_GROUPS, type MathKey } from "./mathKeys";

const rendered = new Map<string, string>();
function typeset(tex: string): string {
  let html = rendered.get(tex);
  if (!html) {
    html = katex.renderToString(tex, { displayMode: false, output: "html", strict: "ignore", throwOnError: false });
    rendered.set(tex, html);
  }
  return html;
}

/** Math keys grouped in tabs; each key shows the formula it inserts. */
export function MathKeyboardPanel({ onKey }: { readonly onKey: (key: MathKey) => void }) {
  const isBrutal = useIsBrutalTheme();
  const [group, setGroup] = useState(0);
  const keys = MATH_KEY_GROUPS[group]!.keys;
  const faces = useMemo(() => keys.map((key) => typeset(key.show)), [keys]);

  return (
    <div className="px-2 pb-1.5">
      <div className="mb-1 flex gap-1 overflow-x-auto" role="tablist">
        {MATH_KEY_GROUPS.map((item, position) => (
          <button
            aria-selected={position === group}
            className={clsx(
              "h-6 shrink-0 whitespace-nowrap px-2 text-[11.5px]",
              isBrutal ? clsx("border-[1.5px] border-arctic-border", position === group ? "bg-arctic-primary font-bold" : "bg-arctic-surface") : clsx("rounded-full", position === group ? "bg-arctic-strong text-arctic-strong-text" : "text-arctic-muted hover:bg-arctic-raised"),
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
      <div className="flex flex-wrap gap-1">
        {keys.map((key, position) => (
          <button
            className={clsx(
              "ndv-mathkey flex h-9 min-w-9 items-center justify-center px-2 text-[14px] leading-none",
              isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface hover:bg-arctic-primary" : "rounded-[8px] border border-arctic-border/60 bg-arctic-surface hover:bg-arctic-raised",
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
    </div>
  );
}
