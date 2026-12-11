import { create } from "zustand";

/** The on-screen math keyboard and the text field it types into. */
type MathKeyboardState = {
  readonly open: boolean;
  readonly toggle: () => void;
  readonly setOpen: (open: boolean) => void;
};

export const useMathKeyboardStore = create<MathKeyboardState>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
  toggle: () => set((state) => ({ open: !state.open })),
}));

let lastField: HTMLInputElement | HTMLTextAreaElement | null = null;

const isTextField = (element: EventTarget | null): element is HTMLInputElement | HTMLTextAreaElement =>
  element instanceof HTMLTextAreaElement ||
  (element instanceof HTMLInputElement && ["text", "search", "number", ""].includes(element.type));

if (typeof document !== "undefined") {
  document.addEventListener("focusin", (event) => {
    if (isTextField(event.target) && !event.target.closest("[data-math-keyboard]")) {
      lastField = event.target;
    }
  });
}

/** The field to type into: the last focused text field, else the command bar. */
function targetField(): HTMLInputElement | HTMLTextAreaElement | null {
  if (lastField && lastField.isConnected && !lastField.disabled && !lastField.readOnly) {
    return lastField;
  }

  return document.querySelector<HTMLInputElement>('input[aria-label="Lệnh dựng hình"]');
}

/** Set a value the way typing does, so React's onChange sees it. */
function setNativeValue(field: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const prototype = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(field, value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * Insert text at the caret. `|` inside `text` marks where the caret ends up
 * (e.g. "sqrt(|)" leaves it between the brackets).
 */
export function typeIntoField(text: string): void {
  const field = targetField();

  if (!field) return;

  // A number input cannot hold √ or π: switch it to text first.
  if (field instanceof HTMLInputElement && field.type === "number") field.type = "text";

  field.focus();
  const caretMark = text.indexOf("|");
  const clean = text.replace("|", "");
  const start = field.selectionStart ?? field.value.length;
  const end = field.selectionEnd ?? field.value.length;
  const next = field.value.slice(0, start) + clean + field.value.slice(end);
  const caret = start + (caretMark >= 0 ? caretMark : clean.length);

  setNativeValue(field, next);
  field.setSelectionRange(caret, caret);
}

export function keyboardAction(action: "backspace" | "left" | "right" | "clear" | "enter"): void {
  const field = targetField();

  if (!field) return;

  field.focus();
  const start = field.selectionStart ?? field.value.length;
  const end = field.selectionEnd ?? start;

  switch (action) {
    case "backspace": {
      if (start === end && start === 0) return;
      const from = start === end ? start - 1 : start;
      setNativeValue(field, field.value.slice(0, from) + field.value.slice(end));
      field.setSelectionRange(from, from);
      break;
    }
    case "left":
      field.setSelectionRange(Math.max(0, start - 1), Math.max(0, start - 1));
      break;
    case "right":
      field.setSelectionRange(Math.min(field.value.length, end + 1), Math.min(field.value.length, end + 1));
      break;
    case "clear":
      setNativeValue(field, "");
      break;
    case "enter":
      field.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
      break;
  }
}
