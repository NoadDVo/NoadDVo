/** Vietnamese names of geometry object types, for messages shown to the teacher. */
const OBJECT_TYPE_VI: Record<string, string> = {
  point: "điểm",
  segment: "đoạn thẳng",
  line: "đường thẳng",
  ray: "tia",
  vector: "vectơ",
  polygon: "đa giác",
  circle: "đường tròn",
  arc: "cung tròn",
  ellipse: "elip",
  "elliptical-arc": "cung elip",
  hyperbola: "hypebol",
  angle: "góc",
  region: "miền",
  area: "miền",
  text: "chữ",
  image: "ảnh",
  slider: "thanh trượt",
  "function-graph": "đồ thị",
  polynomial: "đồ thị",
  locus: "quỹ tích",
  distance: "khoảng cách",
  solid: "khối",
};

export function objectTypeVi(type: string | undefined): string {
  return type ? OBJECT_TYPE_VI[type] ?? type : "TikZ";
}
