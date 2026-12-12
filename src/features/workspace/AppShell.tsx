import { useIsCompact } from "../../ui/hooks/useMediaQuery";
import { MathKeyboard } from "../math-keyboard/MathKeyboard";
import { LibraryDialog } from "../library/LibraryDialog";
import { QuestionComposer } from "../questions/QuestionComposer";
import { FigurePendingBar } from "../questions/FigurePendingBar";
import { FigurePresenter } from "../steps/FigurePresenter";
import { useStepStore } from "../steps/stepStore";
import { DialogHost } from "./layout/DialogHost";
import { useEffect, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { clsx } from "clsx";

import { projectManager } from "../../core/project";
import { Canvas } from "../canvas";
import { CommandPalette } from "../command-palette";
import { SidePanel } from "./SidePanel";
import { TikzBar } from "./TikzBar";
import { SettingsDialog } from "../settings";
import { TikzPanel } from "../tikz-panel";
import { LeftToolbar } from "../toolbar";
import { StatusBar, TopBar } from "./layout";
import { HelpDialog } from "./layout/HelpDialog";
import { resolveThemeMode, useUiStore, useIsBrutalTheme } from "../../app/store/uiStore";
import { useSliderAnimation } from "../objects/useSliderAnimation";

export function AppShell() {
  const theme = useUiStore((state) => state.theme);
  const isRightPanelOpen = useUiStore((state) => state.isRightPanelOpen);
  const toggleRightPanel = useUiStore((state) => state.toggleRightPanel);
  const setRightPanelOpen = useUiStore((state) => state.setRightPanelOpen);
  const isCompact = useIsCompact();

  const tikzCollapsed = useUiStore((state) => state.tikzCollapsed);
  const setTikzCollapsed = useUiStore((state) => state.setTikzCollapsed);
  const centerRows = tikzCollapsed
    ? "grid-rows-[minmax(0,1fr)_44px]"
    : "grid-rows-[minmax(0,0.7fr)_minmax(0,0.3fr)]";

  const setPanelCollapsed = (_panel: "tikz", collapsed: boolean) => setTikzCollapsed(collapsed);

  useEffect(() => {
    projectManager.startAutosave();
  }, []);

  useSliderAnimation();

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const applyTheme = () => {
      const resolvedTheme = resolveThemeMode(theme, media.matches);

      document.documentElement.dataset.theme = resolvedTheme;
      document.body.dataset.theme = resolvedTheme;
      document.documentElement.style.colorScheme =
        resolvedTheme === "light" ? "light" : "dark";
    };

    applyTheme();

    if (theme !== "system") {
      return undefined;
    }

    media.addEventListener("change", applyTheme);

    return () => {
      media.removeEventListener("change", applyTheme);
    };
  }, [theme]);

  const isBrutal = useIsBrutalTheme();
  const presentingFigure = useStepStore((state) => state.presenting);

  if (presentingFigure) {
    return (
      <main className="h-[100dvh] overflow-hidden">
        <FigurePresenter />
        <DialogHost />
      </main>
    );
  }

  return (
    <main className={clsx(
      "h-[100dvh] overflow-hidden text-arctic-text font-sans",
      isBrutal ? "bg-arctic-surface" : "",
      !isBrutal ? "bg-arctic-background" : ""
    )}>
      <div className={clsx(
        "relative flex h-full flex-col",
        isBrutal ? "bg-arctic-surface" : "",
        !isBrutal ? "bg-arctic-background" : ""
      )}>
        <TopBar />
        <DialogHost />
        <LibraryDialog />
        <QuestionComposer />
        <FigurePendingBar />
        <MathKeyboard />
        <div className={clsx("relative min-h-0 flex-1", isBrutal ? "px-2 pb-2 sm:px-3 sm:pb-2.5" : "px-2 pb-2 sm:px-4 sm:pb-4")}>
          <div className={clsx("flex h-full min-h-0 w-full", isBrutal ? "gap-2.5" : "gap-4")}>
            {/* Center Column: Canvas and TikZ Panel */}
            <div className={clsx("relative flex-1 min-w-0 flex flex-col", isBrutal ? "gap-2.5" : "gap-4")}>
              <LeftToolbar />
              <div className={clsx("grid flex-1 min-h-0 overflow-hidden", centerRows, isBrutal ? "gap-2.5" : "gap-4")}>
                <Canvas />
                {tikzCollapsed ? (
                  <TikzBar onExpand={() => setPanelCollapsed("tikz", false)} />
                ) : (
                  <CollapsiblePanelFrame
                    label="Thu gọn TikZ"
                    onCollapse={() => setPanelCollapsed("tikz", true)}
                    placement="bottom"
                  >
                    <TikzPanel />
                  </CollapsiblePanelFrame>
                )}
              </div>
            </div>

            {/* Right Column: tabs (properties, objects). On phones / tablets it is a drawer. */}
            {isCompact ? null : isRightPanelOpen ? (
              <aside className="w-[300px] min-w-[300px] shrink-0">
                <SidePanel />
              </aside>
            ) : (
              <button
                aria-label="Hiện bảng bên"
                className={clsx(
                  "flex w-9 shrink-0 flex-col items-center justify-center gap-2 text-[11px] text-arctic-muted hover:text-arctic-text",
                  isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface" : "rounded-card border border-arctic-border/60 bg-arctic-surface/80",
                )}
                onClick={toggleRightPanel}
                type="button"
              >
                <ChevronLeft size={15} />
                <span className="[writing-mode:vertical-rl]">Thuộc tính · Đối tượng</span>
              </button>
            )}
          </div>

        </div>
        {isCompact && isRightPanelOpen ? (
          <div className="fixed inset-0 z-40 flex justify-end" role="presentation">
            <button
              aria-label="Đóng bảng bên"
              className="absolute inset-0 bg-arctic-overlay/30"
              onClick={() => setRightPanelOpen(false)}
              type="button"
            />
            <aside className="relative flex h-full w-[min(340px,88vw)] flex-col bg-arctic-surface p-2 shadow-[0_0_40px_rgb(0_0_0/0.3)]">
              <SidePanel />
            </aside>
          </div>
        ) : null}
        <StatusBar />
        <SettingsDialog />
        <HelpDialog />
        <CommandPalette />
      </div>
    </main>
  );
}

function CollapsiblePanelFrame({
  children,
  label,
  onCollapse,
  placement,
}: {
  readonly children: ReactNode;
  readonly label: string;
  readonly onCollapse: () => void;
  readonly placement: "bottom" | "right" | "left";
}) {
  const Icon = placement === "bottom" ? ChevronDown : placement === "right" ? ChevronRight : ChevronLeft;

  return (
    <div className="group/panel relative h-full min-h-0 overflow-hidden">
      <button
        aria-label={label}
        className={clsx(
          "absolute z-20 inline-flex items-center justify-center text-arctic-muted transition hover:text-arctic-text",
          // Bottom panels: a small handle centred on the top edge, clear of the header buttons.
          placement === "bottom"
            ? "left-1/2 top-0.5 h-4 w-12 -translate-x-1/2 rounded-b-md hover:bg-arctic-raised"
            : "right-3 top-3 size-8 rounded-md border border-arctic-border/40 bg-arctic-background/70 opacity-80 group-hover/panel:opacity-100",
        )}
        onClick={onCollapse}
        title={label}
        type="button"
      >
        <Icon size={16} strokeWidth={2.2} />
      </button>
      {children}
    </div>
  );
}

