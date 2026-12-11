import { Redo2, Undo2 } from "lucide-react";

import { useGeometryStore } from "../../../app/store/geometryStore";
import { IconButton } from "../../../ui/primitives";
import { useIsPhone } from "../../../ui/hooks/useMediaQuery";

export function UndoRedoGroup() {
  const canUndo = useGeometryStore((state) => state.canUndo);
  const canRedo = useGeometryStore((state) => state.canRedo);
  const isPhone = useIsPhone();

  return (
    <div className="flex items-center gap-1 sm:gap-2">
      <IconButton
        disabled={!canUndo}
        label="Hoàn tác"
        size={isPhone ? "sm" : "md"}
        onClick={() => useGeometryStore.getState().undo()}
      >
        <Undo2 size={18} strokeWidth={2} />
      </IconButton>
      <IconButton
        disabled={!canRedo}
        label="Làm lại"
        size={isPhone ? "sm" : "md"}
        onClick={() => useGeometryStore.getState().redo()}
      >
        <Redo2 size={18} strokeWidth={2} />
      </IconButton>
    </div>
  );
}

