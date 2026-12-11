import { useMemo, useState } from "react";
import { Eye, Hash, Search } from "lucide-react";
import clsx from "clsx";

import { useGeometryStore } from "../../app/store/geometryStore";
import { useIsBrutalTheme } from "../../app/store/uiStore";
import { DependencyGraph, type GeometryObject } from "../../core/geometry";
import { Panel } from "../../ui/primitives";
import { DependencySummary, EmptySearchState } from "./DependencySummary";
import { ObjectTreeItem } from "./ObjectTreeItem";
import {
  countObjectsPerFilter,
  createObjectTreeSections,
  objectTreeFilters,
  type ObjectTreeFilter,
} from "./objectTreeUtils";

export function GeometryTreePanel() {
  const objects = useGeometryStore((state) => state.objects);
  const selectedObjectIds = useGeometryStore((state) => state.selectedObjectIds);
  const hoveredObjectId = useGeometryStore((state) => state.hoveredObjectId);
  const selectObject = useGeometryStore((state) => state.selectObject);
  const setHoveredObject = useGeometryStore((state) => state.setHoveredObject);
  const updateObject = useGeometryStore((state) => state.updateObject);
  const isBrutal = useIsBrutalTheme();
  const isDark = !isBrutal;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ObjectTreeFilter>("all");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const sections = useMemo(
    () => createObjectTreeSections(objects, filter, query),
    [filter, objects, query],
  );
  const graph = useMemo(() => DependencyGraph.fromObjects(objects), [objects]);
  const selectedObject = selectedObjectIds[0] ? objects[selectedObjectIds[0]] : null;
  const objectCount = Object.keys(objects).length;
  const filterCounts = useMemo(() => countObjectsPerFilter(objects), [objects]);

  const hiddenObjects = useMemo(
    () => Object.values(objects).filter((obj) => !obj.visible),
    [objects],
  );
  const hiddenCount = hiddenObjects.length;



  const renameObject = (object: GeometryObject, name: string) => {
    const trimmedName = name.trim();
    const { name: _currentName, ...objectWithoutName } = object;

    updateObject(
      object.id,
      trimmedName
        ? {
            ...objectWithoutName,
            name: trimmedName,
            updatedAt: Date.now(),
          }
        : {
            ...objectWithoutName,
            updatedAt: Date.now(),
          },
    );
    setRenamingId(null);
  };

  return (
    <Panel
      className="h-full min-h-0 overflow-hidden"
      eyebrow="Không gian làm việc"
      title="Đối tượng"
    >
      <div className="grid h-full min-h-0 grid-rows-[auto_auto_auto_minmax(0,1fr)_auto]">
      <div className="border-b border-arctic-border/8 px-3 py-2">
          <label className={clsx(
            "flex h-8 items-center gap-2 rounded-[12px] border px-2.5",
            isDark ? "border-arctic-border/60 bg-arctic-raised/60" : "border-arctic-border/8 bg-arctic-surface/55"
          )}>
            <Search size={14} strokeWidth={2} className={isDark ? "text-arctic-muted" : "text-arctic-muted"} />
            <input
              className={clsx(
                "min-w-0 flex-1 bg-transparent text-[12px] font-semibold outline-none",
                isDark ? "text-arctic-text placeholder:text-arctic-muted" : "text-arctic-text placeholder:text-arctic-muted"
              )}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm đối tượng"
              value={query}
            />
          </label>
        </div>
        <FilterBar
          filter={filter}
          filterCounts={filterCounts}
          setFilter={setFilter}
        />

        <div className="min-h-0 overflow-y-auto px-3 py-2">
          {objectCount === 0 ? (
            <EmptyTreeState />
          ) : sections.length === 0 ? (
            filter === "hidden" && hiddenCount === 0 ? (
              <EmptyHiddenState />
            ) : (
              <EmptySearchState />
            )
          ) : (
            sections.map((section) => (
              <div className="mb-3" key={section.id}>
                <div className="mb-1.5 flex items-center justify-between px-1">
                  <span className={clsx(
                    "text-[10px] font-black uppercase tracking-[0.18em]",
                    isDark ? "text-arctic-muted" : "text-arctic-muted"
                  )}>
                    {section.label}
                  </span>
                  <span className={clsx(
                    "font-mono text-[10px]",
                    isDark ? "text-arctic-muted" : "text-arctic-muted/80"
                  )}>
                    {section.objects.length}
                  </span>
                </div>
                <div className="space-y-1">
                  {section.objects.map((object) => (
                    <ObjectTreeItem
                      hovered={hoveredObjectId === object.id}
                      key={`${section.id}-${object.id}`}
                      object={object}
                      onRename={renameObject}
                      renaming={renamingId === object.id}
                      selected={selectedObjectIds.includes(object.id)}
                      setHoveredObject={setHoveredObject}
                      setRenamingId={setRenamingId}
                      selectObject={selectObject}
                      updateObject={updateObject}
                    />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
        <DependencySummary
          graph={graph.valid ? graph.value : null}
          isDark={isDark}
          objects={objects}
          selectedObject={selectedObject ?? null}
        />
      </div>
    </Panel>
  );
}

function FilterBar({
  filter,
  filterCounts,
  setFilter,
}: {
  readonly filter: ObjectTreeFilter;
  readonly filterCounts: Readonly<Record<ObjectTreeFilter, number>>;
  readonly setFilter: (filter: ObjectTreeFilter) => void;
}) {
  const isBrutal = useIsBrutalTheme();
  const isDark = !isBrutal;

  return (
    <div className={clsx(
      "flex overflow-x-auto gap-1 px-3 py-2",
      isDark ? "border-b border-arctic-border/60 bg-arctic-surface" : "border-b-[1.5px] border-arctic-border bg-arctic-bg"
    )}>
      {objectTreeFilters.map((item) => {
        const count = filterCounts[item.id];

        return (
          <button
            className={clsx(
              "relative flex shrink-0 items-center gap-1 px-2.5 py-1.5 text-[10px] font-black uppercase tracking-[0.12em] transition",
              isDark
                ? clsx(
                    "rounded-md border",
                    filter === item.id
                      ? "border-arctic-border bg-arctic-raised text-arctic-text"
                      : "border-transparent text-arctic-muted hover:bg-arctic-raised hover:text-arctic-text"
                  )
                : clsx(
                    "rounded-none border-[1.5px] border-transparent",
                    filter === item.id
                      ? "bg-arctic-primary text-arctic-text border-arctic-border shadow-brutal"
                      : "text-arctic-muted hover:bg-arctic-primary-hover hover:text-arctic-text hover:border-arctic-border hover:shadow-brutal hover:-translate-x-0.5 hover:-translate-y-0.5"
                  )
            )}
            key={item.id}
            onClick={() => setFilter(item.id)}
            type="button"
          >
            {item.label}
            {count > 0 && (
              <span className={clsx(
                "inline-flex min-w-[16px] items-center justify-center rounded-full px-1 text-[8px] font-black leading-[16px]",
                isDark
                  ? filter === item.id
                    ? "bg-arctic-raised/40 text-arctic-text"
                    : "bg-arctic-raised text-arctic-muted"
                  : filter === item.id
                    ? "bg-arctic-border text-arctic-text"
                    : "bg-arctic-muted/20 text-arctic-muted"
              )}>
                {count > 99 ? "99+" : count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function EmptyTreeState() {
  return (
    <div className="rounded-[14px] border border-arctic-border/8 bg-arctic-surface/55 px-4 py-4">
      <Hash size={18} strokeWidth={2} className="text-arctic-ice/80" />
      <p className="mt-2 text-sm font-bold text-arctic-text">Chưa có đối tượng nào</p>
      <p className="mt-1 text-xs font-semibold text-arctic-muted">
        Hãy tạo một điểm hoặc mở hình mẫu.
      </p>
    </div>
  );
}

function EmptyHiddenState() {
  const isBrutal = useIsBrutalTheme();
  const isDark = !isBrutal;

  return (
    <div className={clsx(
      "rounded-[14px] border px-4 py-4",
      isDark ? "border-arctic-border/40 bg-arctic-raised/30" : "border-arctic-border/8 bg-arctic-surface/55"
    )}>
      <Eye size={18} strokeWidth={2} className={isDark ? "text-green-400/60" : "text-green-600/60"} />
      <p className={clsx(
        "mt-2 text-sm font-bold",
        isDark ? "text-arctic-text" : "text-arctic-text"
      )}>Không có đối tượng ẩn</p>
      <p className={clsx(
        "mt-1 text-xs font-semibold",
        isDark ? "text-arctic-muted" : "text-arctic-muted"
      )}>
        Mọi đối tượng đang hiện. Bấm biểu tượng con mắt để ẩn.
      </p>
    </div>
  );
}
