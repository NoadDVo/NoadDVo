import clsx from "clsx";
import { ArrowLeft, ArrowRight, CornerDownLeft, Delete, X } from "lucide-react";
import { useState } from "react";

import { useIsBrutalTheme } from "../../app/store/uiStore";
import { keyboardAction, typeIntoField, useMathKeyboardStore } from "./mathKeyboardStore";

type Key = { readonly label: string; readonly insert?: string; readonly hint?: string; readonly wide?: boolean };

/** `|` in `insert` = where the caret lands. */
const TABS: readonly { readonly id: string; readonly label: string; readonly keys: readonly Key[] }[] = [
  {
    id: "numbers",
    keys: [
      { label: "7" }, { label: "8" }, { label: "9" }, { label: "(" }, { label: ")" }, { label: "√", hint: "căn bậc hai", insert: "√(|)" },
      { label: "4" }, { label: "5" }, { label: "6" }, { label: "×", insert: "*" }, { label: "÷", insert: "/" }, { label: "π", insert: "pi" },
      { label: "1" }, { label: "2" }, { label: "3" }, { label: "+" }, { label: "−", insert: "-" }, { label: "x²", insert: "^2" },
      { label: "0" }, { label: "." }, { label: ";", hint: "ngăn cách tọa độ" }, { label: ":", hint: "tỉ số" }, { label: "a/b", hint: "phân số", insert: "(|)/()" }, { label: "xⁿ", insert: "^" },
    ],
    label: "Số",
  },
  {
    id: "functions",
    keys: [
      { label: "x" }, { label: "y =", insert: "y = " }, { label: "sin", insert: "sin(|)" }, { label: "cos", insert: "cos(|)" }, { label: "tan", insert: "tan(|)" }, { label: "|x|", insert: "abs(|)" },
      { label: "ln", insert: "ln(|)" }, { label: "log", insert: "log(|)" }, { label: "eˣ", insert: "exp(|)" }, { label: "ⁿ√", hint: "căn bậc n: x^(1/n)", insert: "^(1/|)" }, { label: "π/2", insert: "pi/2" }, { label: "2π", insert: "2pi" },
      { label: "x từ … đến …", insert: " x từ | đến ", wide: true }, { label: "√2", insert: "√2" }, { label: "√3", insert: "√3" }, { label: "√3/2", insert: "√3/2" }, { label: "1/2", insert: "1/2" },
    ],
    label: "Hàm số",
  },
  {
    id: "symbols",
    keys: [
      { label: "°" }, { label: "′", hint: "dấu phẩy trên (A′)", insert: "'" }, { label: "⊥" }, { label: "∥" }, { label: "∠" }, { label: "△" },
      { label: "∈" }, { label: "∉" }, { label: "⊂" }, { label: "∩" }, { label: "∪" }, { label: "≡" },
      { label: "≈" }, { label: "≠" }, { label: "≤" }, { label: "≥" }, { label: "⇒" }, { label: "⇔" },
      { label: "α" }, { label: "β" }, { label: "γ" }, { label: "φ" }, { label: "Δ" }, { label: "∞" },
    ],
    label: "Ký hiệu",
  },
  {
    id: "latex",
    keys: [
      { label: "\\frac", insert: "\\frac{|}{}" }, { label: "\\sqrt", insert: "\\sqrt{|}" }, { label: "^\\circ", insert: "^\\circ" }, { label: "\\widehat", insert: "\\widehat{|}" },
      { label: "\\perp", insert: "\\perp " }, { label: "\\parallel", insert: "\\parallel " }, { label: "\\triangle", insert: "\\triangle " }, { label: "\\in", insert: "\\in " },
      { label: "\\vec", insert: "\\vec{|}" }, { label: "\\overline", insert: "\\overline{|}" }, { label: "\\pi", insert: "\\pi " }, { label: "\\alpha", insert: "\\alpha " },
      { label: "$ … $", insert: "$|$" },
    ],
    label: "LaTeX",
  },
  {
    id: "commands",
    keys: [
      { label: "A( ; )", hint: "điểm theo tọa độ", insert: "A(|; )" }, { label: "M chia AB", insert: "M chia AB |:" }, { label: "tam giác đều", insert: "tam giác đều |" },
      { label: "tam giác vuông", insert: "tam giác vuông |" }, { label: "hình vuông", insert: "hình vuông |" }, { label: "thang cân", insert: "thang cân |" },
      { label: "chóp tứ giác đều", insert: "chóp tứ giác đều |" }, { label: "lăng trụ", insert: "lăng trụ tam giác đều |" }, { label: "hình nón", insert: "hình nón |" },
      { label: "hình trụ", insert: "hình trụ |" }, { label: "hình cầu", insert: "hình cầu |" }, { label: "y = f(x)", insert: "y = |" },
    ],
    label: "Lệnh",
  },
];

export function MathKeyboard() {
  const open = useMathKeyboardStore((state) => state.open);
  const setOpen = useMathKeyboardStore((state) => state.setOpen);
  const isBrutal = useIsBrutalTheme();
  const [tab, setTab] = useState(TABS[0]!.id);

  if (!open) return null;

  const keys = TABS.find((item) => item.id === tab)!.keys;
  const keyClass = (extra?: string) =>
    clsx(
      "flex h-9 min-w-0 items-center justify-center px-1.5 text-[14px] transition active:translate-y-px",
      isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface font-bold hover:bg-arctic-active" : "rounded-md bg-arctic-raised hover:bg-arctic-active hover:text-arctic-active-text",
      extra,
    );
  // Keep the caret in the field being typed into.
  const keep = (event: React.MouseEvent) => event.preventDefault();

  return (
    <div
      aria-label="Bàn phím toán học"
      className={clsx(
        "fixed bottom-10 left-1/2 z-[140] w-[min(640px,96vw)] -translate-x-1/2 p-3 text-arctic-text",
        isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface" : "rounded-card border border-arctic-border bg-arctic-surface shadow-2xl backdrop-blur-[var(--blur-panel)]",
      )}
      data-math-keyboard
      onMouseDown={keep}
      role="toolbar"
    >
      <div className="mb-2 flex items-center gap-1">
        {TABS.map((item) => (
          <button
            className={clsx(
              "h-7 px-3 text-[12px]",
              isBrutal
                ? clsx("border-[1.5px] border-arctic-border font-bold", tab === item.id ? "bg-arctic-primary" : "bg-arctic-surface")
                : clsx("rounded-control", tab === item.id ? "bg-arctic-strong text-arctic-strong-text" : "text-arctic-muted hover:bg-arctic-raised"),
            )}
            key={item.id}
            onClick={() => setTab(item.id)}
            onMouseDown={keep}
            type="button"
          >
            {item.label}
          </button>
        ))}
        <span className="ml-auto pr-2 text-[11px] text-arctic-muted">Gõ vào ô đang chọn · Ctrl+M</span>
        <button aria-label="Đóng bàn phím" className="flex size-7 items-center justify-center rounded-md hover:bg-arctic-raised" onClick={() => setOpen(false)} onMouseDown={keep} type="button">
          <X size={15} />
        </button>
      </div>
      <div className="flex gap-2">
        <div className={clsx("grid flex-1 gap-1.5", tab === "commands" || tab === "latex" ? "grid-cols-3" : "grid-cols-6")}>
          {keys.map((key) => (
            <button
              className={keyClass(clsx(key.wide && "col-span-2", (tab === "commands" || tab === "latex") && "text-[12px]"))}
              key={key.label}
              onClick={() => typeIntoField(key.insert ?? key.label)}
              onMouseDown={keep}
              title={key.hint ?? key.insert ?? key.label}
              type="button"
            >
              {key.label}
            </button>
          ))}
        </div>
        <div className="grid w-24 grid-cols-2 content-start gap-1.5">
          <button aria-label="Xóa lùi" className={keyClass("col-span-2")} onClick={() => keyboardAction("backspace")} onMouseDown={keep} type="button"><Delete size={16} /></button>
          <button aria-label="Sang trái" className={keyClass()} onClick={() => keyboardAction("left")} onMouseDown={keep} type="button"><ArrowLeft size={15} /></button>
          <button aria-label="Sang phải" className={keyClass()} onClick={() => keyboardAction("right")} onMouseDown={keep} type="button"><ArrowRight size={15} /></button>
          <button className={keyClass("col-span-2 text-[12px]")} onClick={() => keyboardAction("clear")} onMouseDown={keep} type="button">Xóa hết</button>
          <button
            aria-label="Enter"
            className={keyClass(clsx("col-span-2", isBrutal ? "!bg-arctic-primary" : "!bg-arctic-strong !text-arctic-strong-text"))}
            onClick={() => keyboardAction("enter")}
            onMouseDown={keep}
            type="button"
          >
            <CornerDownLeft size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
