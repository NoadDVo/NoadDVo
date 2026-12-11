import clsx from "clsx";
import { X } from "lucide-react";
import { useEffect, useRef } from "react";

import { useGeometryStore } from "../../app/store/geometryStore";
import { useIsBrutalTheme, useUiStore } from "../../app/store/uiStore";
import { PanelBareContext } from "../../ui/primitives/Panel";
import { GeometryTreePanel } from "../object-tree";
import { RightPanel } from "../properties";
import { StepsPanel } from "../steps/StepsPanel";
import { useStepStore } from "../steps/stepStore";

export type SideTab = "properties" | "objects" | "steps";

const TABS: readonly { readonly id: SideTab; readonly label: string }[] = [
  { id: "properties", label: "Thuộc tính" },
  { id: "objects", label: "Đối tượng" },
  { id: "steps", label: "Các bước" },
];

/**
 * One right-hand column with tabs instead of two side columns: the canvas
 * gets the width back. Selecting on the canvas brings Properties forward.
 */
export function SidePanel() {
  const isBrutal = useIsBrutalTheme();
  const tab = useUiStore((state) => state.sideTab);
  const setTab = useUiStore((state) => state.setSideTab);
  const toggle = useUiStore((state) => state.toggleRightPanel);
  const selectedId = useGeometryStore((state) => state.selectedObjectIds[0]);
  const previousSelection = useRef(selectedId);

  useEffect(() => {
    // A new selection made on the canvas shows its properties (not while browsing the list or replaying).
    if (selectedId && selectedId !== previousSelection.current && tab === "steps") {
      // keep the replay tab
    } else if (selectedId && selectedId !== previousSelection.current && tab !== "objects") {
      setTab("properties");
    }
    previousSelection.current = selectedId;
  }, [selectedId, setTab, tab]);

  useEffect(() => {
    if (tab === "steps") useStepStore.getState().setOpen(false);
  }, [tab]);

  return (
    <section
      className={clsx(
        "flex h-full min-h-0 flex-col overflow-hidden",
        isBrutal ? "border-[1.5px] border-arctic-border bg-arctic-surface" : "rounded-card border border-arctic-border/60 bg-arctic-surface/95 backdrop-blur-[var(--blur-panel)]",
      )}
    >
      <header className={clsx("flex shrink-0 items-center gap-1 p-1.5", isBrutal ? "border-b-[1.5px] border-arctic-border bg-arctic-header" : "border-b border-arctic-border/60")}>
        <div className="flex min-w-0 flex-1 gap-1" role="tablist">
          {TABS.map(({ id, label }) => (
            <button
              aria-selected={tab === id}
              className={clsx(
                "flex h-8 min-w-0 flex-1 items-center justify-center gap-1 px-1.5 text-[12px] whitespace-nowrap",
                isBrutal
                  ? clsx("font-semibold normal-case tracking-tight text-[11px]", tab === id ? "border-[1.5px] border-arctic-border bg-arctic-primary text-arctic-text" : "border-[1.5px] border-transparent")
                  : clsx("rounded-control font-medium", tab === id ? "bg-arctic-active text-arctic-active-text" : "text-arctic-muted hover:bg-arctic-raised hover:text-arctic-text"),
              )}
              key={id}
              onClick={() => setTab(id)}
              role="tab"
              type="button"
            >
              <span className="truncate">{label}</span>

            </button>
          ))}
        </div>
        <button
          aria-label="Ẩn bảng bên"
          className={clsx("flex size-8 shrink-0 items-center justify-center text-arctic-muted hover:text-arctic-text", !isBrutal && "rounded-control hover:bg-arctic-raised")}
          onClick={toggle}
          type="button"
        >
          <X size={14} />
        </button>
      </header>
      <div className="min-h-0 flex-1">
        <PanelBareContext.Provider value={true}>
          {tab === "properties" ? <RightPanel /> : tab === "objects" ? <GeometryTreePanel /> : <StepsPanel embedded />}
        </PanelBareContext.Provider>
      </div>
    </section>
  );
}
