import clsx from "clsx";
import { ChevronUp, Copy } from "lucide-react";
import { useMemo, useState } from "react";

import { useGeometryStore } from "../../app/store/geometryStore";
import { useIsBrutalTheme, useUiStore } from "../../app/store/uiStore";
import { generateTikz } from "../../core/tikz";

const MODE_LABELS: Record<string, string> = {
  academic: "đầy đủ",
  colorful: "đầy đủ",
  olympiad: "đen trắng",
  minimal: "tối giản",
  "tkz-euclide": "tkz-euclide",
};

/** The TikZ panel folded into one line: size, mode, copy, open. */
export function TikzBar({ onExpand }: { readonly onExpand: () => void }) {
  const isBrutal = useIsBrutalTheme();
  const objects = useGeometryStore((state) => state.objects);
  const mode = useUiStore((state) => state.tikzMode);
  const code = useMemo(() => generateTikz(objects, mode).code, [objects, mode]);
  const [copied, setCopied] = useState(false);
  const lines = code ? code.split("\n").length : 0;

  return (
    <div
      className={clsx(
        "flex min-h-0 items-center gap-3 px-3 text-[12px]",
        isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface" : "rounded-card border border-arctic-border/60 bg-arctic-surface/95",
      )}
    >
      <button className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={onExpand} title="Mở bảng TikZ" type="button">
        <ChevronUp className="shrink-0 text-arctic-muted" size={15} />
        <span className={clsx(isBrutal ? "font-bold uppercase tracking-wide" : "font-semibold")}>TikZ</span>
        <span className="truncate text-arctic-muted">
          {lines} dòng · {MODE_LABELS[mode] ?? mode}
        </span>
      </button>
      <button
        className={clsx(
          "flex h-8 shrink-0 items-center gap-1.5 px-3 font-semibold",
          isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-primary" : "rounded-control bg-arctic-strong text-arctic-strong-text",
        )}
        disabled={!code}
        onClick={() => {
          void navigator.clipboard?.writeText(code).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
        type="button"
      >
        <Copy size={13} />
        {copied ? "Đã chép" : "Sao chép"}
      </button>
    </div>
  );
}
