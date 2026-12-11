import { useGeometryStore } from "../../app/store/geometryStore";
import { useUiStore } from "../../app/store/uiStore";
import type { GeometryObject, GeometryStyle } from "../../core/geometry";
import { Divider, Panel } from "../../ui/primitives";
import { AppearancePanel } from "./AppearancePanel";
import { GeneralPanel } from "./GeneralPanel";
import { GeometryPanel, hasGeometrySection } from "./GeometryPanel";
import { LabelPanel } from "./LabelPanel";

export function RightPanel() {
  const objects = useGeometryStore((state) => state.objects);
  const selectedObjectIds = useGeometryStore((state) => state.selectedObjectIds);
  const updateObject = useGeometryStore((state) => state.updateObject);
  
  const inspectorLocked = useUiStore((state) => state.inspectorLocked);
  const lockedObjectId = useUiStore((state) => state.lockedObjectId);

  const activeObjectId = inspectorLocked ? lockedObjectId : selectedObjectIds[0];
  const selectedObject = activeObjectId ? objects[activeObjectId] : null;
  const multipleSelected = !inspectorLocked && selectedObjectIds.length > 1;

  const updateSelected = (updater: (object: GeometryObject) => GeometryObject) => {
    if (!selectedObject) {
      return;
    }

    updateObject(selectedObject.id, updater);
  };

  const updateStyle = (patch: Partial<GeometryStyle>) => {
    updateSelected((object) => ({
      ...object,
      style: {
        ...object.style,
        ...patch,
      },
      updatedAt: Date.now(),
    }));
  };

  return (
    <Panel
      className="h-full min-h-0 overflow-hidden"
      eyebrow="Thuộc tính"
      title="Thuộc tính"
    >
      <div className="flex h-full min-h-0 flex-col overflow-y-auto px-4 py-3">
        {!selectedObject ? (
          <EmptyInspectorState />
        ) : (
          <>
            {multipleSelected && (
              <div className="mb-3 rounded-[12px] border border-arctic-ice/20 bg-arctic-ice/10 px-3 py-2 text-[11px] font-semibold text-arctic-text">
                Đang chọn {selectedObjectIds.length} đối tượng, sửa đối tượng đầu tiên.
              </div>
            )}
            <GeneralPanel object={selectedObject} updateSelected={updateSelected} />
            {hasGeometrySection(selectedObject) ? (
              <>
                <Divider className="my-4" />
                <GeometryPanel
                  object={selectedObject}
                  objects={objects}
                  updateSelected={updateSelected}
                />
              </>
            ) : null}
            <Divider className="my-4" />
            <AppearancePanel
              object={selectedObject}
              updateSelected={updateSelected}
              updateStyle={updateStyle}
            />
            <Divider className="my-4" />
            <LabelPanel
              object={selectedObject}
              updateSelected={updateSelected}
              updateStyle={updateStyle}
            />
          </>
        )}
      </div>
    </Panel>
  );
}

function EmptyInspectorState() {
  return <p className="text-[12px] text-arctic-muted">Chọn một đối tượng trên hình để sửa thuộc tính.</p>;
}
