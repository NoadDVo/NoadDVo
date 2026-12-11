import { requestValues } from "../../dialogs/dialogService";
import { useGeometryStore } from "../../../app/store/geometryStore";
import { distance } from "../../geometry";
import type { ContextMenuAction } from "../ContextMenuTypes";
import {
  detailFromValue,
  disabled,
  formatNumber,
  getAngleDetail,
  getCircleRadius,
  getPolygonAreaDetail,
  getPolygonPerimeter,
  getSegmentPoints,
  getTargetObject,
  isObjectTarget,
  isUnlockedObject,
} from "../ContextMenuHelpers";
import { duplicateObjectAction } from "./ObjectDuplicateActions";

const geometryTargets = ["point", "segment", "line", "ray", "vector", "circle", "polygon", "region", "arc", "angle", "text", "distance", "area"] as const;

export const objectContextMenuActions: readonly ContextMenuAction[] = [
  {
    execute: (context) => {
      const object = getTargetObject(context);

      if (!object) {
        return;
      }

      requestValues(
        {
          fields: [{ defaultValue: object.name ?? "", key: "name", label: "Tên mới", validate: (raw) => (raw.trim() ? null : "Nhập tên") }],
          submitLabel: "Đổi tên",
          title: "Đổi tên đối tượng",
        },
        (values) => {
          const current = useGeometryStore.getState().objects[object.id];

          if (current) {
            useGeometryStore.getState().updateObject(object.id, { ...current, name: values.name!.trim(), updatedAt: Date.now() });
          }
        },
      );
    },
    icon: "rename",
    id: "rename",
    isEnabled: isObjectTarget,
    targets: geometryTargets,
  },
  {
    execute: (context) => {
      const object = getTargetObject(context);

      if (object && !object.locked) {
        useGeometryStore.getState().deleteObject(object.id);
      }
    },
    icon: "delete",
    id: "delete",
    isEnabled: isUnlockedObject,
    shortcut: "Delete",
    targets: geometryTargets,
  },
  duplicateObjectAction,
  {
    execute: (context) => {
      const object = getTargetObject(context);

      if (!object) {
        return;
      }

      useGeometryStore.getState().updateObject(object.id, {
        ...object,
        updatedAt: Date.now(),
        visible: !object.visible,
      });
    },
    getLabel: (context) => {
      const object = getTargetObject(context);

      return object?.visible === false ? "Hiện" : "Ẩn";
    },
    icon: "hide",
    id: "hide",
    targets: geometryTargets,
  },
  {
    execute: (context) => {
      const object = getTargetObject(context);

      if (!object) {
        return;
      }

      useGeometryStore.getState().updateObject(object.id, {
        ...object,
        locked: !object.locked,
        updatedAt: Date.now(),
      });
    },
    getLabel: (context) => {
      const object = getTargetObject(context);

      return object?.locked ? "Mở khóa" : "Khóa";
    },
    icon: "lock",
    id: "lock",
    targets: geometryTargets,
  },
  {
    execute: () => undefined,
    getDetail: (context) => {
      const object = getTargetObject(context);

      return object?.type === "point"
        ? `(${formatNumber(object.x)}, ${formatNumber(object.y)})`
        : null;
    },
    icon: "coordinates",
    id: "coordinates",
    isEnabled: disabled,
    targets: ["point"],
  },
  {
    execute: () => undefined,
    getDetail: (context) => {
      const object = getTargetObject(context);

      if (object?.type !== "segment") {
        return null;
      }

      const points = getSegmentPoints(object, context.objects);

      return detailFromValue("Length", points ? distance(points[0], points[1]) : null);
    },
    icon: "length",
    id: "length",
    isEnabled: disabled,
    targets: ["segment"],
  },
  {
    execute: () => undefined,
    getDetail: (context) => {
      const object = getTargetObject(context);

      return object ? detailFromValue("Bán kính", getCircleRadius(object, context.objects)) : null;
    },
    icon: "radius",
    id: "radius",
    isEnabled: disabled,
    targets: ["circle"],
  },
  {
    execute: () => undefined,
    getDetail: getPolygonAreaDetail,
    icon: "area",
    id: "area",
    isEnabled: disabled,
    targets: ["polygon"],
  },
  {
    execute: () => undefined,
    getDetail: (context) => {
      const object = getTargetObject(context);

      return object?.type === "polygon"
        ? detailFromValue("Chu vi", getPolygonPerimeter(object, context.objects))
        : null;
    },
    icon: "perimeter",
    id: "perimeter",
    isEnabled: disabled,
    targets: ["polygon"],
  },
  {
    execute: () => undefined,
    getDetail: getAngleDetail,
    icon: "angle",
    id: "angle-value",
    isEnabled: disabled,
    targets: ["angle"],
  },
  {
    execute: (context) => {
      const object = getTargetObject(context);

      if (object) {
        useGeometryStore.getState().selectObject(object.id);
      }
    },
    icon: "properties",
    id: "properties",
    targets: geometryTargets,
  },
];
