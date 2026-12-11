import { create } from "zustand";

import { evaluateExpression } from "../geometry/exactNumber";

/**
 * In-app replacement for window.prompt / window.alert.
 *
 * `requestValues` opens a small form and calls `onSubmit` with the typed values.
 * When no <DialogHost> is mounted (unit tests, scripts) it calls `onSubmit`
 * immediately with the defaults, so tools keep working without a UI.
 */
export type DialogFieldKind = "text" | "number" | "select";

export type DialogField = {
  readonly key: string;
  readonly label: string;
  readonly defaultValue: string;
  readonly kind?: DialogFieldKind;
  readonly hint?: string;
  readonly options?: readonly { readonly value: string; readonly label: string }[];
  /** Error message for an invalid value, or null when valid. */
  readonly validate?: (raw: string, values: Readonly<Record<string, string>>) => string | null;
};

export type DialogRequest = {
  readonly title: string;
  readonly description?: string;
  readonly submitLabel?: string;
  readonly fields: readonly DialogField[];
};

type ActiveDialog = DialogRequest & {
  readonly id: number;
  readonly onSubmit: (values: Record<string, string>) => void;
  readonly onCancel?: () => void;
};

export type Toast = { readonly id: number; readonly message: string; readonly tone: "info" | "error" | "success" };

type DialogState = {
  readonly hostMounted: boolean;
  readonly active: ActiveDialog | null;
  readonly toasts: readonly Toast[];
};

let nextId = 1;

export const useDialogStore = create<DialogState>(() => ({ active: null, hostMounted: false, toasts: [] }));

export function setDialogHostMounted(mounted: boolean): void {
  useDialogStore.setState({ hostMounted: mounted });
}

export function requestValues(
  request: DialogRequest,
  onSubmit: (values: Record<string, string>) => void,
  onCancel?: () => void,
): void {
  if (!useDialogStore.getState().hostMounted) {
    onSubmit(Object.fromEntries(request.fields.map((field) => [field.key, field.defaultValue])));
    return;
  }

  useDialogStore.setState({ active: { ...request, id: nextId++, onSubmit, ...(onCancel ? { onCancel } : {}) } });
}

export function closeDialog(submitted: Record<string, string> | null): void {
  const active = useDialogStore.getState().active;

  useDialogStore.setState({ active: null });

  if (!active) {
    return;
  }

  if (submitted) {
    active.onSubmit(submitted);
  } else {
    active.onCancel?.();
  }
}

export function notify(message: string, tone: Toast["tone"] = "info"): void {
  if (!useDialogStore.getState().hostMounted) {
    if (tone === "error") {
      console.warn(message);
    }
    return;
  }

  const toast: Toast = { id: nextId++, message, tone };

  useDialogStore.setState((state) => ({ toasts: [...state.toasts, toast].slice(-4) }));
  setTimeout(() => {
    useDialogStore.setState((state) => ({ toasts: state.toasts.filter((item) => item.id !== toast.id) }));
  }, tone === "error" ? 6000 : 3500);
}

/* Common validators ------------------------------------------------------- */

/** A number or exact expression (√2, 3/4, pi/6); `check` adds a range rule. */
export function numberField(
  key: string,
  label: string,
  defaultValue: string,
  check?: (value: number) => string | null,
  hint?: string,
): DialogField {
  return {
    defaultValue,
    ...(hint ? { hint } : {}),
    key,
    kind: "number",
    label,
    validate: (raw) => {
      const value = evaluateExpression(raw);
      return value === null ? "Không phải số hợp lệ" : check?.(value) ?? null;
    },
  };
}

/** Number or a slider name (keeps the construction linked to the slider). */
export function numberOrSliderField(key: string, label: string, defaultValue: string): DialogField {
  return {
    defaultValue,
    hint: "Số, biểu thức (√2, pi/6) hoặc tên thanh trượt",
    key,
    kind: "text",
    label,
    validate: (raw) => (raw.trim() ? null : "Không được để trống"),
  };
}

/** Value of a number field (evaluates √2, 3/4 …). */
export function readNumber(values: Readonly<Record<string, string>>, key: string, fallback = 0): number {
  return evaluateExpression(values[key] ?? "") ?? fallback;
}

/** A number, or the trimmed text when it is a slider name. */
export function readNumberOrName(values: Readonly<Record<string, string>>, key: string): number | string {
  const raw = (values[key] ?? "").trim();
  const value = evaluateExpression(raw);

  return value ?? raw;
}
