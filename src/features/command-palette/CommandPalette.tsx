import { useLibraryStore } from "../library/libraryStore";
import { presentFigure } from "../steps/stepStore";
import { markSelectionEqual } from "../../core/commands/markEqual";
import { beautifyPointCoordinates } from "../../core/commands/beautifyCoordinates";
import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";

import { useGeometryStore } from "../../app/store/geometryStore";
import { useUiStore } from "../../app/store/uiStore";
import { useViewportStore } from "../../app/store/viewportStore";
import {
  copySelectionToGeometryClipboard,
  duplicateSelection,
  pasteGeometryClipboard,
} from "../../core/clipboard";
import { exportManager } from "../../core/export";
import { projectManager } from "../../core/project";
import { toolManager } from "../../core/tools/ToolManager";
import { IconButton } from "../../ui/primitives";

type Command = {
  readonly id: string;
  readonly group: string;
  readonly label: string;
  readonly run: () => void;
};

function commandText(command: Command): string {
  return `${command.group} ${command.label}`.toLowerCase();
}

export function CommandPalette() {
  const open = useUiStore((state) => state.commandPaletteOpen);
  const setOpen = useUiStore((state) => state.setCommandPaletteOpen);
  const setTheme = useUiStore((state) => state.setTheme);
  const setDialog = useUiStore((state) => state.setOpenDialog);
  const setTikzMode = useUiStore((state) => state.setTikzMode);
  const [query, setQuery] = useState("");
  const objects = useGeometryStore((state) => state.objects);
  const updateCanvasSettings = useViewportStore((state) => state.updateCanvasSettings);

  const commands = useMemo<readonly Command[]>(
    () => [
      { group: "Dự án", id: "new", label: "Dự án mới", run: () => projectManager.newProject() },
      { group: "Dự án", id: "save", label: "Lưu dự án", run: () => projectManager.saveProject() },
      { group: "Bộ nhớ tạm", id: "copy", label: "Sao chép phần chọn", run: copySelectionToGeometryClipboard },
      { group: "Bộ nhớ tạm", id: "paste", label: "Dán hình", run: pasteGeometryClipboard },
      { group: "Bộ nhớ tạm", id: "duplicate", label: "Nhân bản phần chọn", run: duplicateSelection },
      {
        group: "Hình học",
        id: "beautify-coordinates",
        label: "Làm đẹp tọa độ (√, phân số, làm tròn 0,1)",
        run: () => void beautifyPointCoordinates(useViewportStore.getState().coordinateStep || 0.1),
      },
      {
        group: "Hình học",
        id: "mark-equal",
        label: "Đánh dấu bằng nhau (các đoạn / góc đang chọn)",
        run: () => void markSelectionEqual(),
      },
      { group: "Hình học", id: "present-figure", label: "Trình chiếu hình vẽ (từng bước dựng)", run: presentFigure },
      { group: "Hình học", id: "figure-library", label: "Thư viện hình (hình phẳng, không gian, đồ thị)", run: () => useLibraryStore.getState().setOpen(true) },
      { group: "Xuất", id: "export-tikz", label: "Sao chép TikZ", run: () => void exportManager.copyTikzToClipboard(objects) },
      { group: "Công cụ", id: "select", label: "Công cụ chọn", run: () => toolManager.activateTool("select") },
      { group: "Công cụ", id: "point", label: "Công cụ điểm", run: () => toolManager.activateTool("point") },
      { group: "Công cụ", id: "segment", label: "Công cụ đoạn thẳng", run: () => toolManager.activateTool("segment") },
      { group: "Công cụ", id: "polygon", label: "Công cụ đa giác", run: () => toolManager.activateTool("polygon") },
      { group: "Công cụ", id: "fill", label: "Công cụ tô màu", run: () => toolManager.activateTool("fill") },
      { group: "Giao diện", id: "dark-arctic", label: "Tối", run: () => setTheme("dark-arctic") },
      { group: "Giao diện", id: "dark", label: "Tối", run: () => setTheme("dark") },
      { group: "Giao diện", id: "light", label: "Sáng", run: () => setTheme("light") },
      { group: "Giao diện", id: "system", label: "Theo hệ thống", run: () => setTheme("system") },
      { group: "Cài đặt", id: "settings", label: "Mở cài đặt", run: () => setDialog("settings") },
      { group: "Cài đặt", id: "grid", label: "Bật/tắt lưới", run: () => updateCanvasSettings({ showGrid: !useViewportStore.getState().showGrid }) },
      { group: "Cài đặt", id: "axes", label: "Bật/tắt trục", run: () => updateCanvasSettings({ showAxes: !useViewportStore.getState().showAxes }) },
      { group: "TikZ", id: "tikz-academic", label: "TikZ học thuật", run: () => setTikzMode("academic") },
      { group: "TikZ", id: "tikz-colorful", label: "TikZ nhiều màu", run: () => setTikzMode("colorful") },
      { group: "Trợ giúp", id: "help", label: "Mở trợ giúp", run: () => setDialog("help") },
    ],
    [objects, setDialog, setTheme, setTikzMode, updateCanvasSettings],
  );
  const filtered = commands
    .filter((command) => commandText(command).includes(query.trim().toLowerCase()))
    .slice(0, 12);

  if (!open) {
    return null;
  }

  const runCommand = (command: Command) => {
    command.run();
    setOpen(false);
    setQuery("");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-arctic-overlay/45 px-5 pt-[12vh] backdrop-blur-sm">
      <div className="w-[680px] max-w-full overflow-hidden rounded-[20px] border border-arctic-border/10 bg-arctic-background/97 shadow-[0_24px_80px_rgb(0_0_0/0.46)]">
        <div className="flex items-center gap-3 border-b border-arctic-border/8 px-3 py-2">
          <Search className="text-arctic-muted" size={18} />
          <input
            autoFocus
            className="h-10 min-w-0 flex-1 bg-transparent text-sm font-semibold text-arctic-text outline-none placeholder:text-arctic-muted"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setOpen(false);
              }
              if (event.key === "Enter" && filtered[0]) {
                runCommand(filtered[0]);
              }
            }}
            placeholder="Tìm lệnh, công cụ, xuất file, cài đặt…"
            value={query}
          />
          <IconButton label="Đóng bảng lệnh" onClick={() => setOpen(false)} size="sm">
            <X size={16} />
          </IconButton>
        </div>
        <div className="max-h-[56vh] overflow-y-auto p-2">
          {filtered.map((command) => (
            <button
              className="flex w-full items-center justify-between rounded-[12px] px-3 py-2 text-left hover:bg-arctic-surface/70"
              key={command.id}
              onClick={() => runCommand(command)}
              type="button"
            >
              <span className="text-[12px] font-bold text-arctic-text">{command.label}</span>
              <span className="text-[10px] font-black uppercase tracking-[0.14em] text-arctic-muted">{command.group}</span>
            </button>
          ))}
          {filtered.length === 0 && (
            <div className="px-3 py-8 text-center text-[12px] font-semibold text-arctic-muted">
              Không tìm thấy lệnh.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
