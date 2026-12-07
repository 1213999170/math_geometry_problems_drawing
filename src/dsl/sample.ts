import type { GeoDsl } from "./types";

// 手写样本：锐角三角形 ABC，O 为外心，作外接圆。
// D/E/F 分别是 A/B/C 到对边的垂足，R/S/T 是三条高线与外接圆的另一交点。
// 线段 A–R、B–S、C–T 表示三条高线，它们分别经过垂足 D/E/F。
export const sampleDsl: GeoDsl = {
  meta: { has_axis: false },
  points: [
    { id: "A", initial: [-2, 5] },
    { id: "B", initial: [-6, -3] },
    { id: "C", initial: [4, -2] },
  ],
  objects: [
    { type: "segment", between: ["A", "B"] },
    { type: "segment", between: ["B", "C"] },
    { type: "segment", between: ["C", "A"] },
    { type: "circumcenter", id: "O", of: ["A", "B", "C"] },
    {
      type: "circle",
      id: "circumcircle",
      center: "O",
      through: "A",
    },
    { type: "foot", id: "D", from: "A", on: ["B", "C"] },
    { type: "foot", id: "E", from: "B", on: ["C", "A"] },
    { type: "foot", id: "F", from: "C", on: ["A", "B"] },
    {
      type: "intersectionLineCircle",
      id: "R",
      line: ["A", "D"],
      circle: "circumcircle",
      exclude: "A",
    },
    {
      type: "intersectionLineCircle",
      id: "S",
      line: ["B", "E"],
      circle: "circumcircle",
      exclude: "B",
    },
    {
      type: "intersectionLineCircle",
      id: "T",
      line: ["C", "F"],
      circle: "circumcircle",
      exclude: "C",
    },
    { type: "segment", between: ["A", "R"] },
    { type: "segment", between: ["B", "S"] },
    { type: "segment", between: ["C", "T"] },
  ],
  constraints: [
    { kind: "triangle_type", target: ["A", "B", "C"], value: "acute" },
  ],
  draggable: ["A", "B", "C"],
  auxiliary: [],
};
