import { numberOrSliderField, readNumberOrName, requestValues } from "../dialogs/dialogService";
import {
  recomputeConstructedPoint,
  type ConstructionDefinition,
  type GeometryObject,
  type GeometryObjectRecord,
  type GeometryToolId,
  type PointObject,
} from "../geometry";
import { BaseTool } from "./BaseTool";
import { addConstructionObjects } from "./AdvancedConstructionTools";
import { createConstructionId, getHitObject, getHitPoint } from "./ConstructionToolUtils";
import { createNamedDerivedPoint } from "./PointTool";
import type { ToolContext, ToolPointerEvent } from "./ToolContext";

/**
 * Geometric transformations of whole figures.
 *
 * Step 1: click the object to transform (point, segment, line, ray, vector, polygon,
 *         circle or arc). Step 2: click the axis / centre / vector.
 * Every defining point gets a derived image point (A -> A', B -> B', ...), and the
 * image object is built on those points, so the image follows the original when
 * the original is moved — the behaviour teachers expect from dynamic geometry.
 */

type TransformKind = "reflect-line" | "reflect-point" | "rotate-point" | "dilate-point" | "translate-vector";

type Reference = { readonly id: string; readonly parameter?: number | string };

const TRANSFORMABLE = new Set(["point", "segment", "line", "ray", "vector", "polygon", "circle", "arc"]);

function definingPointIds(object: GeometryObject): string[] {
  switch (object.type) {
    case "point":
      return [object.id];
    case "segment":
    case "vector":
      return [object.startPointId, object.endPointId];
    case "line":
      return [object.pointAId, object.pointBId];
    case "ray":
      return [object.startPointId, object.throughPointId];
    case "polygon":
      return [...object.pointIds];
    case "circle":
      return object.circleKind === "three-points"
        ? [object.pointAId, object.pointBId, object.pointCId]
        : object.circleKind === "center-point"
          ? [object.centerPointId, object.radiusPointId]
          : [object.centerPointId];
    case "arc":
      return [object.centerPointId, object.startPointId, object.endPointId];
    default:
      return [];
  }
}

/** A -> A', A' -> A'' ... avoiding names already used. */
function imageName(name: string | undefined, used: Set<string>): string | undefined {
  if (!name) {
    return undefined;
  }

  let candidate = `${name}'`;

  while (used.has(candidate)) {
    candidate = `${candidate}'`;
  }

  used.add(candidate);

  return candidate;
}

function pointConstruction(kind: TransformKind, pointId: string, reference: Reference): ConstructionDefinition {
  switch (kind) {
    case "reflect-line":
      return { lineId: reference.id, pointId, type: "reflect-line-point" };
    case "reflect-point":
      return { centerPointId: reference.id, pointId, type: "reflect-point-point" };
    case "rotate-point":
      return { angle: reference.parameter ?? 90, centerPointId: reference.id, pointId, type: "rotate-point" };
    case "dilate-point":
      return { centerPointId: reference.id, factor: reference.parameter ?? 2, pointId, type: "dilate-point" };
    case "translate-vector":
      return { pointId, type: "translate-vector-point", vectorId: reference.id };
  }
}

function numericParameter(value: number | string | undefined, objects: GeometryObjectRecord, fallback: number): number {
  if (typeof value === "number") {
    return value;
  }

  const slider = Object.values(objects).find((object) => object.type === "slider" && object.name === value);

  return slider?.type === "slider" ? slider.value : fallback;
}

/** Build the image object on the image points (structure only — no special metadata). */
function imageObject(
  kind: TransformKind,
  source: GeometryObject,
  map: ReadonlyMap<string, string>,
  reference: Reference,
  objects: GeometryObjectRecord,
  name: string | undefined,
): GeometryObject | null {
  const now = Date.now();
  const id = (pointId: string) => map.get(pointId) ?? pointId;
  const base = {
    createdAt: now,
    dependents: [] as string[],
    id: createConstructionId(`${source.type}-image`),
    locked: false,
    ...(name ? { name } : {}),
    style: source.style,
    updatedAt: now,
    visible: true,
  };

  switch (source.type) {
    case "segment":
      return { ...base, dependencies: [id(source.startPointId), id(source.endPointId)], endPointId: id(source.endPointId), startPointId: id(source.startPointId), type: "segment" };
    case "vector":
      return { ...base, dependencies: [id(source.startPointId), id(source.endPointId)], endPointId: id(source.endPointId), startPointId: id(source.startPointId), type: "vector" };
    case "line":
      return { ...base, dependencies: [id(source.pointAId), id(source.pointBId)], pointAId: id(source.pointAId), pointBId: id(source.pointBId), type: "line" };
    case "ray":
      return { ...base, dependencies: [id(source.startPointId), id(source.throughPointId)], startPointId: id(source.startPointId), throughPointId: id(source.throughPointId), type: "ray" };
    case "polygon":
      return { ...base, closed: true, dependencies: source.pointIds.map(id), pointIds: source.pointIds.map(id), type: "polygon" };
    case "arc":
      return {
        ...base,
        centerPointId: id(source.centerPointId),
        dependencies: [id(source.centerPointId), id(source.startPointId), id(source.endPointId)],
        // A reflection in a line reverses orientation; rotations and homotheties keep it.
        direction: kind === "reflect-line" ? (source.direction === "clockwise" ? "counterclockwise" : "clockwise") : source.direction,
        endPointId: id(source.endPointId),
        startPointId: id(source.startPointId),
        type: "arc",
      };
    case "circle":
      if (source.circleKind === "three-points") {
        return { ...base, circleKind: "three-points", dependencies: [id(source.pointAId), id(source.pointBId), id(source.pointCId)], pointAId: id(source.pointAId), pointBId: id(source.pointBId), pointCId: id(source.pointCId), type: "circle" };
      }

      if (source.circleKind === "center-point") {
        return { ...base, centerPointId: id(source.centerPointId), circleKind: "center-point", dependencies: [id(source.centerPointId), id(source.radiusPointId)], radiusPointId: id(source.radiusPointId), type: "circle" };
      }

      return {
        ...base,
        centerPointId: id(source.centerPointId),
        circleKind: "center-radius",
        dependencies: [id(source.centerPointId)],
        radius: kind === "dilate-point" ? source.radius * Math.abs(numericParameter(reference.parameter, objects, 1)) : source.radius,
        type: "circle",
      };
    default:
      return null;
  }
}


export class TransformTool extends BaseTool {
  private target: GeometryObject | null = null;

  constructor(
    private readonly kind: TransformKind,
    id: GeometryToolId,
    name: string,
  ) {
    super({ cursor: "crosshair", id, name, shortcut: "" });
  }

  pointerDown(event: ToolPointerEvent, context: ToolContext): void {
    if (event.button !== 0) {
      return;
    }

    if (!this.target) {
      const hit = getHitObject(event, context);

      if (hit && TRANSFORMABLE.has(hit.type)) {
        this.target = hit;
        context.selectObject(hit.id);
        this.transitionState("waitingInput", "await-input");
      }
      return;
    }

    const target = this.target;

    this.pickReference(event, context, (reference) => {
      this.target = target;
      this.apply(reference, context);
      this.target = null;
      this.transitionState("completed", "complete");
      this.transitionState("waitingInput", "await-input");
    });
  }

  pointerMove(event: ToolPointerEvent, context: ToolContext): void {
    context.setHoveredObject(getHitObject(event, context)?.id ?? null);
  }

  cancel(_context: ToolContext): void {
    this.target = null;
    this.transitionState("cancelled", "cancel");
    this.transitionState("waitingInput", "await-input");
  }

  deactivate(_context: ToolContext): void {
    this.target = null;
    this.transitionState("cancelled", "cancel");
    this.resetState("reset");
  }

  /** Calls `done` with the clicked reference (after asking for an angle / factor when needed). */
  private pickReference(event: ToolPointerEvent, context: ToolContext, done: (reference: Reference) => void): void {
    const reference = this.pickReferenceObject(event, context);

    if (!reference) {
      return;
    }

    if (this.kind === "rotate-point") {
      requestValues(
        {
          fields: [numberOrSliderField("angle", "Góc quay (độ, dương = ngược chiều kim đồng hồ)", "90")],
          title: "Phép quay",
        },
        (values) => done({ ...reference, parameter: readNumberOrName(values, "angle") }),
      );
      return;
    }

    if (this.kind === "dilate-point") {
      requestValues(
        {
          fields: [numberOrSliderField("factor", "Tỉ số vị tự k (có thể âm, ví dụ -1/2)", "2")],
          title: "Phép vị tự",
        },
        (values) => done({ ...reference, parameter: readNumberOrName(values, "factor") }),
      );
      return;
    }

    done(reference);
  }

  private pickReferenceObject(event: ToolPointerEvent, context: ToolContext): Reference | null {
    if (this.kind === "reflect-line") {
      const hit = getHitObject(event, context);

      return hit && (hit.type === "line" || hit.type === "segment" || hit.type === "ray") && hit.id !== this.target?.id ? { id: hit.id } : null;
    }

    if (this.kind === "translate-vector") {
      const hit = getHitObject(event, context);

      return hit?.type === "vector" && hit.id !== this.target?.id ? { id: hit.id } : null;
    }

    const center = getHitPoint(event, context);

    if (!center || center.id === this.target?.id) {
      return null;
    }

    return { id: center.id };
  }

  private apply(reference: Reference, context: ToolContext): void {
    const source = this.target;

    if (!source) {
      return;
    }

    addConstructionObjects(context, `Transform ${source.type}`, (objects) => {
      const used = new Set(
        Object.values(objects)
          .map((object) => object.name)
          .filter((name): name is string => Boolean(name)),
      );
      const created: GeometryObject[] = [];
      const map = new Map<string, string>();
      let working = objects;

      for (const pointId of definingPointIds(source)) {
        const original = objects[pointId];

        if (original?.type !== "point" || map.has(pointId)) {
          continue;
        }

        const construction = pointConstruction(this.kind, pointId, reference);
        const position = recomputeConstructedPoint(construction, working);

        if (!position) {
          return null;
        }

        const image: PointObject = createNamedDerivedPoint(position, working, construction, {
          namePrefix: imageName(original.name, used) ?? `P${created.length + 1}`,
        });
        const shown = source.type === "point" || original.visible ? image : { ...image, visible: false };

        created.push(shown);
        map.set(pointId, shown.id);
        working = { ...working, [shown.id]: shown };
      }

      if (source.type !== "point") {
        // "AB" -> "A'B'" when the object is named after its points; otherwise "name'".
        const pointNames = definingPointIds(source).map((id) => objects[id]?.name ?? "");
        const imageNames = definingPointIds(source).map((id) => working[map.get(id) ?? ""]?.name ?? "");
        const name =
          source.name && source.name === pointNames.join("") && imageNames.every(Boolean)
            ? imageNames.join("")
            : imageName(source.name, used);
        const object = imageObject(this.kind, source, map, reference, working, name);

        if (!object) {
          return null;
        }

        created.push(object);
      }

      const last = created[created.length - 1];

      return last ? { objects: created, selectableId: last.id } : null;
    });
  }
}

export const reflectLineTool = new TransformTool("reflect-line", "reflect-line", "Reflect about Line");
export const reflectPointTool = new TransformTool("reflect-point", "reflect-point", "Reflect about Point");
export const rotatePointTool = new TransformTool("rotate-point", "rotate-point", "Rotate around Point");
export const dilatePointTool = new TransformTool("dilate-point", "dilate-point", "Dilate from Point");
export const translateVectorTool = new TransformTool("translate-vector", "translate-vector", "Translate by Vector");
