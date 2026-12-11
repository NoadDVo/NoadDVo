import { createContext, useContext } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { clsx } from "clsx";
import { useIsBrutalTheme } from "../../app/store/uiStore";

type PanelProps = HTMLAttributes<HTMLElement> & {
  readonly title?: string;
  readonly eyebrow?: string;
  readonly actions?: ReactNode;
  readonly children: ReactNode;
};

/** Inside a tabbed container the panel drops its own frame and header. */
export const PanelBareContext = createContext(false);

export function Panel({
  title,
  eyebrow,
  actions,
  children,
  className,
  ...props
}: PanelProps) {
  const isBrutal = useIsBrutalTheme();
  const bare = useContext(PanelBareContext);

  if (bare) {
    return (
      <section className="flex h-full min-h-0 flex-col overflow-hidden" {...props}>
        {actions ? <div className="flex shrink-0 items-center justify-end gap-2 px-3 pt-2">{actions}</div> : null}
        <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
      </section>
    );
  }

  return (
    <section
      className={clsx(
        "flex min-h-0 flex-col overflow-hidden",
        isBrutal ? "rounded-none border-[1.5px] border-arctic-border bg-arctic-surface shadow-none" : "",
        !isBrutal ? "rounded-card border border-arctic-border/60 bg-arctic-surface/95 shadow-[0_1px_2px_rgb(var(--color-shadow)/0.04)] backdrop-blur-[var(--blur-panel)]" : "",
        className,
      )}
      {...props}
    >
      {(title || eyebrow || actions) && (
        <header className={clsx(
          "flex min-h-14 shrink-0 items-center justify-between gap-4 px-5",
          "bg-arctic-header text-arctic-header-text",
          isBrutal ? "border-b-[1.5px] border-arctic-border" : "border-b border-arctic-border/60"
        )}>
          <div className="min-w-0">
            {eyebrow && (
              <p className={clsx(
                isBrutal ? "text-[10px] font-bold uppercase tracking-[0.18em]" : "text-[11px] font-medium",
                "text-arctic-header-text/70"
              )}>
                {eyebrow}
              </p>
            )}
            {title && (
              <h2 className={clsx(
                "truncate",
                isBrutal ? "text-sm font-bold uppercase tracking-[0.12em]" : "font-display text-[15px] font-semibold tracking-tight",
                "text-arctic-header-text"
              )}>
                {title}
              </h2>
            )}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
    </section>
  );
}
