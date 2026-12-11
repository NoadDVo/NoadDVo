import { useGeometryStore } from "../../app/store/geometryStore";
import { exactIfCurrent, niceCoordinate } from "../geometry/exactNumber";
import type { GeometryObject, PointObject } from "../geometry/types";

/**
 * "Làm đẹp tọa độ": move free points to the nearest nice value — an exact
 * value (integer, p/q, k√n/d) when one is within `tolerance`, otherwise the
 * value rounded to `step`. Applies to the selected free points, or to every
 * free point when nothing free is selected. One undo step. Returns the count.
 */
export function beautifyPointCoordinates(step = 0.1, tolerance = 0.01): number {
  const store = useGeometryStore.getState();
  const objects = Object.values(store.objects);
  const isFreePoint = (object: GeometryObject | undefined): object is PointObject =>
    object?.type === "point" && object.pointKind === "free" && !object.construction;
  const selected = store.selectedObjectIds.map((id) => store.objects[id]).filter(isFreePoint);
  const targets = selected.length > 0 ? selected : objects.filter(isFreePoint);
  const updates = targets
    .map((point) => ({ point, patch: beautifyPoint(point, step, tolerance) }))
    .filter((entry) => entry.patch !== null);

  if (updates.length === 0) {
    return 0;
  }

  store.beginHistoryTransaction("update", "Làm đẹp tọa độ");

  for (const { point, patch } of updates) {
    store.updateObject(point.id, (current) =>
      current.type === "point" ? { ...current, ...patch!, updatedAt: Date.now() } : current,
    );
  }

  store.commitHistoryTransaction();
  return updates.length;
}

function beautifyPoint(point: PointObject, step: number, tolerance: number) {
  const axis = (value: number, exact: string | undefined) => {
    const current = exactIfCurrent(exact, value);

    if (current) {
      return { value, exact: current };
    }

    const nice = niceCoordinate(value, step, tolerance);
    return { value: nice.value, exact: /^-?\d+(\.\d+)?$/.test(nice.expression) ? undefined : nice.expression };
  };
  const x = axis(point.x, point.exactX);
  const y = axis(point.y, point.exactY);

  if (x.value === point.x && y.value === point.y && x.exact === point.exactX && y.exact === point.exactY) {
    return null;
  }

  return { x: x.value, y: y.value, exactX: x.exact, exactY: y.exact };
}
