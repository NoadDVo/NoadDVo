import { Check, Palette } from "lucide-react";
import { clsx } from "clsx";
import { useEffect, useRef, useState } from "react";

import { useIsBrutalTheme, useUiStore } from "../../../app/store/uiStore";
import { APP_THEMES } from "../../../design/themes";
import { Button } from "../../../ui/primitives";
import { GridStrengthControl } from "../../settings/GridStrengthControl";

/** Theme picker: every theme with a colour preview, grouped light / dark. */
export function ThemeGroup() {
  const appTheme = useUiStore((state) => state.appTheme);
  const setAppTheme = useUiStore((state) => state.setAppTheme);
  const activeTopBarMenu = useUiStore((state) => state.activeTopBarMenu);
  const openDialog = useUiStore((state) => state.openDialog);
  const isBrutal = useIsBrutalTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const isDisabled = activeTopBarMenu !== null || openDialog !== null;

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const close = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);

    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const groups = [
    { label: "Sáng", themes: APP_THEMES.filter((theme) => !theme.dark) },
    { label: "Tối", themes: APP_THEMES.filter((theme) => theme.dark) },
  ];

  return (
    <div className="relative" ref={containerRef}>
      <Button
        className="max-sm:w-9 max-sm:px-0"
        aria-label="Giao diện"
        active={open}
        aria-expanded={open}
        aria-haspopup="menu"
        disabled={isDisabled}
        icon={<Palette size={16} strokeWidth={2} />}
        onClick={() => setOpen((value) => !value)}
        size="sm"
        title="Chọn giao diện"
        variant="topbar"
      >
        <span className="hidden lg:inline">Giao diện</span>
      </Button>

      {open && (
        <div
          className={clsx(
            "absolute right-0 top-[calc(100%+10px)] z-50 w-[300px] p-2 text-arctic-text",
            isBrutal
              ? "border-[1.5px] border-arctic-border bg-arctic-surface shadow-brutal"
              : "rounded-xl border border-arctic-border bg-arctic-surface shadow-[0_18px_50px_rgb(var(--color-shadow)/0.35)]",
          )}
          role="menu"
        >
          {groups.map((group) => (
            <div className="py-1" key={group.label}>
              <div className="px-2 pb-1 text-[10px] font-black uppercase tracking-[0.16em] text-arctic-muted">
                {group.label}
              </div>
              {group.themes.map((theme) => {
                const selected = theme.id === appTheme;

                return (
                  <button
                    aria-checked={selected}
                    className={clsx(
                      "flex w-full items-center gap-3 px-2 py-2 text-left transition",
                      isBrutal ? "border-[1.5px] border-transparent hover:border-arctic-border hover:bg-arctic-active hover:text-arctic-active-text" : "rounded-lg hover:bg-arctic-raised",
                      selected && (isBrutal ? "border-arctic-border bg-arctic-active text-arctic-active-text" : "bg-arctic-active text-arctic-active-text"),
                    )}
                    key={theme.id}
                    onClick={() => {
                      setAppTheme(theme.id);
                      setOpen(false);
                    }}
                    role="menuitemradio"
                    type="button"
                  >
                    <span
                      aria-hidden
                      className={clsx(
                        "grid size-9 shrink-0 grid-cols-2 overflow-hidden",
                        theme.shape === "brutal" ? "border-2 border-black" : "rounded-md border border-black/15",
                      )}
                    >
                      {theme.swatches.map((color, index) => (
                        <span key={index} style={{ backgroundColor: color }} />
                      ))}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12px] font-bold">{theme.label}</span>
                      <span className={clsx("block truncate text-[11px]", selected ? "opacity-75" : "text-arctic-muted")}>{theme.description}</span>
                    </span>
                    {selected && <Check size={16} strokeWidth={2.5} />}
                  </button>
                );
              })}
            </div>
          ))}
          <div className="mt-1 border-t border-arctic-border/60 px-2 pb-1 pt-3">
            <GridStrengthControl />
          </div>
        </div>
      )}
    </div>
  );
}
