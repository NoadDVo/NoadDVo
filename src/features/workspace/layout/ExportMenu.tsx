import { exportFigurePng, printFigure } from "../../../core/export/PrintExport";
import { notify, requestValues } from "../../../core/dialogs/dialogService";
import { useRef } from "react";
import { Download } from "lucide-react";

import { useAppStore } from "../../../app/store/appStore";
import { useGeometryStore } from "../../../app/store/geometryStore";
import { useViewportStore } from "../../../app/store/viewportStore";
import { useUiStore } from "../../../app/store/uiStore";
import { exportManager } from "../../../core/export";
import { projectManager } from "../../../core/project";
import { Button } from "../../../ui/primitives";
import { AnchoredOverlay } from "../../../ui/overlay/OverlayPortal";

export function ExportMenu() {
  const appName = useAppStore((state) => state.appName);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  
  const activeMenu = useUiStore((state) => state.activeTopBarMenu);
  const setActiveMenu = useUiStore((state) => state.setActiveTopBarMenu);
  const openDialog = useUiStore((state) => state.openDialog);
  
  const exportOpen = activeMenu === "export";
  const setExportOpen = (open: boolean | ((prev: boolean) => boolean)) => {
    const nextOpen = typeof open === "function" ? open(exportOpen) : open;
    setActiveMenu(nextOpen ? "export" : null);
  };
  
  const isDisabled = (activeMenu !== null && activeMenu !== "export") || openDialog !== null;

  const createProjectSnapshot = () => {
    const geometry = useGeometryStore.getState();
    const viewport = useViewportStore.getState();

    return {
      objects: geometry.objects,
      projectName: appName,
      selectedObjectIds: geometry.selectedObjectIds,
      settings: {
        gridSize: viewport.gridSize,
        showAxes: viewport.showAxes,
        showGrid: viewport.showGrid,
        snapEnabled: viewport.snapEnabled,
      },
      viewport: viewport.viewport,
    };
  };

  const runExport = (action: () => void) => {
    try {
      action();
      setExportOpen(false);
    } catch {
      notify("Xuất file thất bại, hãy thử lại.", "error");
    }
  };

  /** Ask for a file name in an in-app dialog, then export. */
  const withFilename = (extension: string, done: (filename: string) => void) => {
    const projectName = projectManager.getSnapshot().currentProject.name || "Chưa đặt tên";

    setExportOpen(false);
    requestValues(
      {
        fields: [{ defaultValue: projectName, hint: `Phần mở rộng .${extension} được thêm tự động`, key: "name", label: "Tên file", validate: (raw) => (raw.trim() ? null : "Nhập tên file") }],
        submitLabel: "Lưu",
        title: `Xuất ${extension.toUpperCase()}`,
      },
      (values) => {
        const name = values.name!.trim();
        done(name.endsWith(`.${extension}`) ? name : `${name}.${extension}`);
      },
    );
  };

  return (
    <div>
      <Button
        className="max-sm:w-9 max-sm:px-0"
        aria-label="Xuất"
        icon={<Download size={16} strokeWidth={2} />}
        onClick={() => setExportOpen((open) => !open)}
        ref={buttonRef}
        size="sm"
        variant="topbar"
        active={exportOpen}
        disabled={isDisabled}
      >
        <span className="hidden lg:inline">Xuất</span>
      </Button>
      <AnchoredOverlay anchorRef={buttonRef} open={exportOpen} width={196}>
        <div className="overflow-hidden border-[1.5px] border-arctic-border bg-arctic-surface p-1.5 shadow-brutal">
          <ExportOption
            label="TikZ"
            onClick={() => {
              withFilename("tex", (filename) => runExport(() => exportManager.exportTikz(useGeometryStore.getState().objects, filename)));
            }}
          />
          <ExportOption
            label="TeX"
            onClick={() => {
              withFilename("tex", (filename) => runExport(() => exportManager.exportTex(useGeometryStore.getState().objects, filename)));
            }}
          />
          <ExportOption
            label="JSON"
            onClick={() => {
              withFilename("json", (filename) => runExport(() => exportManager.exportJson(createProjectSnapshot(), filename)));
            }}
          />
          <ExportOption
            label="tkz-euclide"
            onClick={() => {
              withFilename("tex", (filename) => runExport(() => exportManager.exportTikz(useGeometryStore.getState().objects, filename, "tkz-euclide")));
            }}
          />
          <ExportOption
            label="PNG (in đề)"
            onClick={() => {
              withFilename("png", (filename) => {
                void exportFigurePng(filename).then((ok) => notify(ok ? "Đã lưu ảnh PNG đen trắng, 3×" : "Chưa có hình để xuất", ok ? "success" : "error"));
              });
            }}
          />
          <ExportOption
            label="In A4"
            onClick={() => {
              setExportOpen(false);
              if (!printFigure()) notify("Chưa có hình để in", "error");
            }}
          />
        </div>
      </AnchoredOverlay>
    </div>
  );
}

function ExportOption({
  label,
  onClick,
}: {
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <button
      className="block w-full border-[1.5px] border-transparent px-3 py-2 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-arctic-text transition-colors hover:border-arctic-border hover:bg-arctic-active hover:text-arctic-active-text"
      onClick={onClick}
      role="menuitem"
      type="button"
    >
      {label}
    </button>
  );
}
