import { useGeometryStore } from "../../app/store/geometryStore";
import { describeObject } from "../../core/geometry/constructionSteps";
import { useState } from "react";
import {
  Circle,
  Eye,
  EyeOff,
  Gauge,
  Lock,
  MousePointer2,
  Pentagon,
  Ruler,
  Slash,
  Tag,
  Type,
  Unlock,
} from "lucide-react";
import clsx from "clsx";

import type { GeometryObject } from "../../core/geometry";
import { useIsBrutalTheme } from "../../app/store/uiStore";
import { IconButton } from "../../ui/primitives";
import { getObjectDisplayName } from "./objectTreeUtils";

function iconForObject(object: GeometryObject) {
  if (object.type === "point") {
    return <MousePointer2 size={14} strokeWidth={2} />;
  }

  if (["segment", "line", "ray", "vector"].includes(object.type)) {
    return <Slash size={14} strokeWidth={2} />;
  }

  if (object.type === "circle") {
    return <Circle size={14} strokeWidth={2} />;
  }

  if (object.type === "polygon") {
    return <Pentagon size={14} strokeWidth={2} />;
  }

  if (object.type === "angle") {
    return <Gauge size={14} strokeWidth={2} />;
  }

  if (object.type === "text") {
    return <Type size={14} strokeWidth={2} />;
  }

  return <Ruler size={14} strokeWidth={2} />;
}

type ObjectTreeItemProps = {
  readonly hovered: boolean;
  readonly object: GeometryObject;
  readonly onRename: (object: GeometryObject, name: string) => void;
  readonly renaming: boolean;
  readonly selected: boolean;
  readonly selectObject: (objectId: string, additive?: boolean) => void;
  readonly setHoveredObject: (objectId: string | null) => void;
  readonly setRenamingId: (objectId: string | null) => void;
  readonly updateObject: (objectId: string, object: GeometryObject) => boolean;
};

export function ObjectTreeItem({
  hovered,
  object,
  onRename,
  renaming,
  selected,
  selectObject,
  setHoveredObject,
  setRenamingId,
  updateObject,
}: ObjectTreeItemProps) {
  const [draftName, setDraftName] = useState(getObjectDisplayName(object));
  const isBrutal = useIsBrutalTheme();
  const isDark = !isBrutal;

  const isHidden = !object.visible;
  const objects = useGeometryStore((state) => state.objects);
  // Row actions appear on hover; a toggle that is "on" (hidden, locked, no label) stays visible.
  const hoverOnly = "opacity-0 group-hover:opacity-100 focus-visible:opacity-100";

  return (
    <div
      className={clsx(
        "group flex min-h-9 items-center gap-1.5 rounded-md border px-1.5 transition",
        isHidden && "opacity-60",
        isDark
          ? selected
            ? "border-arctic-active-text/40 bg-arctic-active text-arctic-active-text"
            : hovered
              ? "border-arctic-border/50 bg-arctic-raised/30 text-arctic-text"
              : isHidden
                ? "border-dashed border-amber-500/20 bg-arctic-raised/20 text-arctic-muted hover:bg-arctic-raised/40 hover:opacity-100"
                : "border-transparent bg-arctic-raised/40 text-arctic-text hover:bg-arctic-raised/50"
          : selected
            ? "border-arctic-border bg-arctic-active text-arctic-active-text"
            : hovered
              ? "border-arctic-ice/20 bg-arctic-ice/8 text-arctic-text"
              : isHidden
                ? "border-dashed border-amber-400/30 bg-amber-50/30 text-arctic-muted hover:bg-amber-50/60 hover:opacity-100"
                : "border-transparent bg-arctic-surface/35 text-arctic-muted hover:bg-arctic-surface/65"
      )}
      onDoubleClick={() => {
        setDraftName(getObjectDisplayName(object));
        setRenamingId(object.id);
      }}
      onMouseEnter={() => setHoveredObject(object.id)}
      onMouseLeave={() => setHoveredObject(null)}
    >
      <button
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
        onClick={(event) => selectObject(object.id, event.ctrlKey || event.metaKey)}
        type="button"
      >
        <span className={clsx(
          "flex size-6 shrink-0 items-center justify-center rounded-md border",
          isDark
            ? "border-arctic-border/60 bg-arctic-raised/50 text-arctic-primary"
            : "border-arctic-border/8 bg-arctic-surface/55 text-arctic-ice"
        )}>
          {iconForObject(object)}
        </span>
        {renaming ? (
          <input
            autoFocus
            className="min-w-0 flex-1 rounded-[8px] border border-arctic-ice/30 bg-arctic-surface px-2 py-1 text-[12px] font-semibold text-arctic-text outline-none"
            onBlur={() => onRename(object, draftName)}
            onChange={(event) => setDraftName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                onRename(object, draftName);
              }

              if (event.key === "Escape") {
                setRenamingId(null);
              }
            }}
            value={draftName}
          />
        ) : (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12px] font-bold">
              {getObjectDisplayName(object)}
            </span>
            <span className={clsx(
              "block truncate text-[11px]",
              isDark ? "text-arctic-muted" : "text-arctic-muted/75"
            )}>
              {describeObject(object, objects)}
            </span>
          </span>
        )}
      </button>
      <IconButton
        className={clsx(
          "size-7 rounded-[9px] group-hover:opacity-100",
          isHidden ? "opacity-100 text-amber-500 hover:text-green-500" : hoverOnly
        )}
        label={object.visible ? "Ẩn đối tượng" : "Hiện đối tượng"}
        onClick={() =>
          updateObject(object.id, {
            ...object,
            updatedAt: Date.now(),
            visible: !object.visible,
          })
        }
        size="sm"
      >
        {object.visible ? <Eye size={13} strokeWidth={2} /> : <EyeOff size={13} strokeWidth={2} />}
      </IconButton>
      <IconButton
        className={clsx(
          "size-7 rounded-[9px]",
          object.type === "point" && !object.style.labelVisible ? "opacity-100 text-blue-500 hover:text-red-500" : hoverOnly
        )}
        label={object.style.labelVisible ? "Ẩn nhãn" : "Hiện nhãn"}
        onClick={() =>
          updateObject(object.id, {
            ...object,
            style: {
              ...object.style,
              labelVisible: !object.style.labelVisible,
            },
            updatedAt: Date.now(),
          })
        }
        size="sm"
      >
        <Tag size={13} strokeWidth={2} />
      </IconButton>
      <IconButton
        className={clsx("size-7 rounded-[9px]", object.locked ? "opacity-100" : hoverOnly)}
        label={object.locked ? "Mở khóa" : "Khóa đối tượng"}
        onClick={() =>
          updateObject(object.id, {
            ...object,
            locked: !object.locked,
            updatedAt: Date.now(),
          })
        }
        size="sm"
      >
        {object.locked ? <Lock size={13} strokeWidth={2} /> : <Unlock size={13} strokeWidth={2} />}
      </IconButton>
    </div>
  );
}
