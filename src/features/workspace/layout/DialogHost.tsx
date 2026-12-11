import clsx from "clsx";
import { useEffect, useRef, useState } from "react";

import { useIsBrutalTheme } from "../../../app/store/uiStore";
import { closeDialog, setDialogHostMounted, useDialogStore } from "../../../core/dialogs/dialogService";

/** Renders in-app dialogs (requestValues) and toasts (notify). Mounted once in AppShell. */
export function DialogHost() {
  const active = useDialogStore((state) => state.active);
  const toasts = useDialogStore((state) => state.toasts);
  const isBrutal = useIsBrutalTheme();

  useEffect(() => {
    setDialogHostMounted(true);
    return () => setDialogHostMounted(false);
  }, []);

  return (
    <>
      {active ? <DialogForm key={active.id} isBrutal={isBrutal} /> : null}
      <div className="pointer-events-none fixed top-16 left-1/2 z-[200] flex -translate-x-1/2 flex-col items-center gap-2">
        {toasts.map((toast) => (
          <div
            className={clsx(
              "pointer-events-auto max-w-[520px] px-4 py-2 text-[12px]",
              isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface font-bold" : "rounded-control bg-arctic-strong text-arctic-strong-text shadow-lg",
              toast.tone === "error" && "!bg-[rgb(var(--color-danger))] !text-white",
            )}
            key={toast.id}
            role="status"
          >
            {toast.message}
          </div>
        ))}
      </div>
    </>
  );
}

function DialogForm({ isBrutal }: { readonly isBrutal: boolean }) {
  const active = useDialogStore((state) => state.active)!;
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(active.fields.map((field) => [field.key, field.defaultValue])),
  );
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const firstInput = useRef<HTMLInputElement | HTMLSelectElement | null>(null);

  useEffect(() => {
    firstInput.current?.focus();
    if (firstInput.current instanceof HTMLInputElement) {
      firstInput.current.select();
    }
  }, []);

  const submit = () => {
    const nextErrors = Object.fromEntries(
      active.fields.map((field) => [field.key, field.validate?.(values[field.key] ?? "", values) ?? null]),
    );

    setErrors(nextErrors);

    if (Object.values(nextErrors).every((error) => !error)) {
      closeDialog(values);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center bg-arctic-overlay/30"
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") closeDialog(null);
        if (event.key === "Enter") submit();
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeDialog(null);
      }}
      role="presentation"
    >
      <div
        aria-modal="true"
        className={clsx(
          "w-[360px] p-5 text-arctic-text",
          isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface" : "rounded-card border border-arctic-border bg-arctic-surface shadow-2xl",
        )}
        role="dialog"
      >
        <h2 className={clsx("text-[15px]", isBrutal ? "font-bold uppercase tracking-wide" : "font-display font-semibold")}>{active.title}</h2>
        {active.description ? <p className="mt-1 text-[12px] text-arctic-muted">{active.description}</p> : null}
        <div className="mt-4 grid gap-3">
          {active.fields.map((field, index) => (
            <label className="grid gap-1 text-[12px]" key={field.key}>
              <span className="font-medium">{field.label}</span>
              {field.kind === "select" ? (
                <select
                  className={clsx("h-9 bg-arctic-raised px-2 outline-none", isBrutal ? "border-[1.5px] border-arctic-border" : "rounded-md border border-arctic-border")}
                  onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
                  ref={index === 0 ? (element) => { firstInput.current = element; } : undefined}
                  value={values[field.key]}
                >
                  {field.options?.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  className={clsx(
                    "h-9 bg-arctic-raised px-2 font-mono outline-none",
                    isBrutal ? "border-[1.5px] border-arctic-border" : "rounded-md border border-arctic-border focus:border-arctic-primary",
                    errors[field.key] && "!border-[rgb(var(--color-danger))]",
                  )}
                  onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
                  ref={index === 0 ? (element) => { firstInput.current = element; } : undefined}
                  value={values[field.key]}
                />
              )}
              {errors[field.key] ? (
                <span className="text-[11px] text-[rgb(var(--color-danger))]">{errors[field.key]}</span>
              ) : field.hint ? (
                <span className="text-[11px] text-arctic-muted">{field.hint}</span>
              ) : null}
            </label>
          ))}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            className={clsx("h-9 px-4 text-[12px]", isBrutal ? "border-[1.5px] border-arctic-border" : "rounded-control hover:bg-arctic-raised")}
            onClick={() => closeDialog(null)}
            type="button"
          >
            Hủy
          </button>
          <button
            className={clsx(
              "h-9 px-4 text-[12px] font-semibold",
              isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-primary" : "rounded-control bg-arctic-strong text-arctic-strong-text",
            )}
            onClick={submit}
            type="button"
          >
            {active.submitLabel ?? "Đồng ý"}
          </button>
        </div>
      </div>
    </div>
  );
}
