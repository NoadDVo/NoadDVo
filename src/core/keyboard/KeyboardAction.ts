import { useLibraryStore } from "../../features/library/libraryStore";
import { useMathKeyboardStore } from "../../features/math-keyboard/mathKeyboardStore";
import { useGeometryStore } from "../../app/store/geometryStore";
import { useUiStore } from "../../app/store/uiStore";
import { useViewportStore } from "../../app/store/viewportStore";
import {
  copySelectionToGeometryClipboard,
  cutSelectionToGeometryClipboard,
  duplicateSelection,
  pasteGeometryClipboard,
} from "../clipboard";
import { markSelectionEqual } from "../commands/markEqual";
import { contextMenuManager } from "../context";
import { toolManager } from "../tools/ToolManager";
import type { KeyboardActionContext } from "./KeyboardContext";
import type { KeyboardAction } from "./ShortcutRegistry";

function deleteSelectedObjects(): void {
  const geometry = useGeometryStore.getState();
  const deletableIds = geometry.selectedObjectIds.filter((objectId) => {
    const object = geometry.objects[objectId];

    return object && !object.locked;
  });

  if (deletableIds.length === 0) {
    return;
  }

  geometry.beginHistoryTransaction("delete", "Delete selection");
  deletableIds.forEach((objectId) => {
    geometry.deleteObject(objectId);
  });
  geometry.commitHistoryTransaction();
}

function selectAllVisibleObjects(): void {
  const geometry = useGeometryStore.getState();

  geometry.setSelectedObjects(
    Object.values(geometry.objects)
      .filter((object) => object.visible)
      .map((object) => object.id),
  );
}

function clearWorkspaceInteraction(): void {
  contextMenuManager.close();
  toolManager.cancel();
  useGeometryStore.getState().clearSelection();
}

export const defaultKeyboardActions: readonly KeyboardAction[] = [
  {
    execute: () => useMathKeyboardStore.getState().toggle(),
    id: "math-keyboard",
    label: "Bàn phím toán học",
    preventDefault: true,
    shortcut: { ctrl: true, key: "m" },
  },
  {
    execute: () => useLibraryStore.getState().setOpen(true),
    id: "open-library",
    label: "Thư viện hình mẫu",
    preventDefault: true,
    shortcut: { ctrl: true, key: "l" },
  },
  {
    execute: () => void markSelectionEqual(),
    id: "mark-equal",
    label: "Đánh dấu bằng nhau",
    preventDefault: true,
    shortcut: { ctrl: true, key: "e" },
  },
  {
    execute: () => useGeometryStore.getState().undo(),
    id: "undo",
    label: "Hoàn tác",
    preventDefault: true,
    shortcut: { ctrl: true, key: "z" },
  },
  {
    execute: () => useGeometryStore.getState().redo(),
    id: "redo-shift-z",
    label: "Làm lại",
    preventDefault: true,
    shortcut: { ctrl: true, key: "z", shift: true },
  },
  {
    execute: () => useGeometryStore.getState().redo(),
    id: "redo-y",
    label: "Làm lại",
    preventDefault: true,
    shortcut: { ctrl: true, key: "y" },
  },
  {
    execute: () => useUiStore.getState().setCommandPaletteOpen(true),
    id: "open-command-palette",
    label: "Mở bảng lệnh",
    preventDefault: true,
    shortcut: { ctrl: true, key: "k" },
  },
  {
    execute: deleteSelectedObjects,
    id: "delete-selection",
    label: "Xóa đối tượng đang chọn",
    preventDefault: true,
    shortcut: { key: "delete" },
  },
  {
    execute: clearWorkspaceInteraction,
    id: "escape",
    label: "Hủy thao tác",
    preventDefault: true,
    shortcut: { key: "escape" },
  },
  {
    execute: selectAllVisibleObjects,
    id: "select-all",
    label: "Chọn tất cả",
    preventDefault: true,
    shortcut: { ctrl: true, key: "a" },
  },
  {
    execute: copySelectionToGeometryClipboard,
    id: "copy-selection",
    label: "Sao chép hình đang chọn",
    preventDefault: true,
    shortcut: { ctrl: true, key: "c" },
  },
  {
    execute: cutSelectionToGeometryClipboard,
    id: "cut-selection",
    label: "Cắt hình đang chọn",
    preventDefault: true,
    shortcut: { ctrl: true, key: "x" },
  },
  {
    execute: pasteGeometryClipboard,
    id: "paste-selection",
    label: "Dán hình",
    preventDefault: true,
    shortcut: { ctrl: true, key: "v" },
  },
  {
    execute: duplicateSelection,
    id: "duplicate-selection",
    label: "Nhân bản hình đang chọn",
    preventDefault: true,
    shortcut: { ctrl: true, key: "d" },
  },
  {
    execute: (_context: KeyboardActionContext) => {
      useViewportStore.getState().setSpacePressed(true);
      useUiStore.getState().setKeyboardModeHint("pan");
    },
    id: "hold-space-pan",
    label: "Tạm kéo trang",
    preventDefault: true,
    repeatable: false,
    shortcut: { key: " " },
  },
  {
    execute: () => {
      useViewportStore.getState().setSnapTemporarilyDisabled(true);
      useUiStore.getState().setKeyboardModeHint("snap-off");
    },
    id: "hold-alt-disable-snap",
    label: "Tạm tắt bắt điểm",
    preventDefault: true,
    repeatable: false,
    shortcut: { key: "alt" },
  },
  {
    execute: () => {
      useUiStore.getState().setKeyboardModeHint("constraint");
    },
    id: "hold-shift-constraint",
    label: "Chế độ ràng buộc",
    repeatable: false,
    shortcut: { key: "shift" },
  },
];
