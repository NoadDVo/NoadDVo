import { useGeometryStore } from "../../app/store/geometryStore";
import type { GeometryObjectRecord } from "../geometry/types";
import type { LessonTemplate } from "./templateLibrary";

const cache = new Map<string, GeometryObjectRecord>();

/**
 * Objects a template would create, without touching the user's figure: build
 * on an empty page, read the result, restore the whole store (objects,
 * selection, undo history) exactly as it was.
 */
export function previewTemplate(template: LessonTemplate): GeometryObjectRecord | null {
  const cached = cache.get(template.id);

  if (cached) return cached;

  const snapshot = useGeometryStore.getState();

  try {
    useGeometryStore.setState({ objects: {}, selectedObjectIds: [] });
    // An outer transaction that is cancelled afterwards: the preview never reaches undo history.
    useGeometryStore.getState().beginHistoryTransaction("create", "preview");
    const result = template.build();
    const objects = useGeometryStore.getState().objects;

    if (!result.ok) return null;

    cache.set(template.id, objects);
    return objects;
  } catch {
    return null;
  } finally {
    useGeometryStore.getState().cancelHistoryTransaction();
    useGeometryStore.setState(snapshot, true);
  }
}
