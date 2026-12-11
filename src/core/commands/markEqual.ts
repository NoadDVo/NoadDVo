import { useGeometryStore } from "../../app/store/geometryStore";

/**
 * Mark the selected segments (or angles) as equal: they all get the same tick
 * (arc) count, the smallest one not already used elsewhere (1, 2, 3). Selecting
 * already-marked objects and running it again clears their marks.
 * Returns the count applied (0 = cleared, -1 = nothing to do).
 */
export function markSelectionEqual(): number {
  const store = useGeometryStore.getState();
  const selected = store.selectedObjectIds.map((id) => store.objects[id]).filter(Boolean);
  const segments = selected.filter((object) => object!.type === "segment");
  const angles = selected.filter((object) => object!.type === "angle");
  const targets = segments.length >= angles.length ? segments : angles;

  if (targets.length === 0) {
    return -1;
  }

  const kind = targets[0]!.type;
  const markOf = (object: (typeof targets)[number]) =>
    object!.type === "segment" ? object!.equalMark : object!.type === "angle" ? object!.arcCount : undefined;
  const allMarked = targets.every((object) => (markOf(object) ?? 0) > (kind === "angle" ? 1 : 0));
  const targetIds = new Set(targets.map((object) => object!.id));
  const used = new Set(
    Object.values(store.objects)
      .filter((object) => object.type === kind && !targetIds.has(object.id))
      .map((object) => (object.type === "segment" ? object.equalMark : object.type === "angle" ? object.arcCount : undefined))
      .filter((value): value is number => typeof value === "number" && value > 0),
  );
  const next = allMarked ? 0 : [1, 2, 3].find((count) => !used.has(count)) ?? 1;

  store.beginHistoryTransaction("update", allMarked ? "Bỏ ký hiệu bằng nhau" : "Đánh dấu bằng nhau");

  for (const target of targets) {
    store.updateObject(target!.id, (current) => {
      if (current.type === "segment") {
        return { ...current, equalMark: next || undefined, updatedAt: Date.now() };
      }

      if (current.type === "angle") {
        return { ...current, arcCount: next || undefined, updatedAt: Date.now() };
      }

      return current;
    });
  }

  store.commitHistoryTransaction();
  return next;
}
