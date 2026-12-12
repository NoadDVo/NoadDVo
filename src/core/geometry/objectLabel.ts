import { objectTypeVi } from "../i18n/objectTypeNames";
import type { GeometryObject, GeometryObjectRecord } from "./types";

/**
 * Short, readable name of an object for lists and tooltips: its own name when it
 * has one, otherwise one built from its points (AB, ∠BAC, (O), ABCD…). Never the
 * internal id.
 */
export function readableObjectName(object: GeometryObject, objects?: GeometryObjectRecord): string {
  const own = object.name?.trim();

  if (own) return own;

  const n = (id: string | undefined) => {
    const found = id && objects ? objects[id] : undefined;
    return found?.name?.trim() || "";
  };
  const join = (...ids: (string | undefined)[]) => {
    const names = ids.map(n);
    return names.every(Boolean) ? names.join("") : "";
  };
  const typeName = objectTypeVi(object.type);
  const fallback = typeName.charAt(0).toUpperCase() + typeName.slice(1);
  const withType = (prefix: string, body: string) => (body ? `${prefix} ${body}` : fallback);

  switch (object.type) {
    case "segment":
      return join(object.startPointId, object.endPointId) || fallback;
    case "line":
      return withType("Đường", join(object.pointAId, object.pointBId));
    case "ray":
      return withType("Tia", join(object.startPointId, object.throughPointId));
    case "vector":
      return withType("Vectơ", join(object.startPointId, object.endPointId));
    case "circle":
      if (object.circleKind === "three-points") return withType("Đường tròn", join(object.pointAId, object.pointBId, object.pointCId));
      return n(object.centerPointId) ? `(${n(object.centerPointId)})` : fallback;
    case "polygon":
      return join(...object.pointIds) || fallback;
    case "angle":
      return join(object.pointAId, object.vertexPointId, object.pointCId) ? `∠${join(object.pointAId, object.vertexPointId, object.pointCId)}` : fallback;
    case "arc":
      return withType("Cung", join(object.startPointId, object.endPointId));
    case "function-graph":
      return `y = ${object.expression}`;
    default:
      return fallback;
  }
}
