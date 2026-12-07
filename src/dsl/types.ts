// 初始点定义：id 用于后续对象引用，initial 是画板中的初始坐标。
export interface PointInit {
  id: string;
  initial: [number, number];
}

// 线段对象：连接两个已有点。
export interface SegmentObject {
  type: "segment";
  between: [string, string];
}

// 直线对象：经过两个已有点并无限延伸。
export interface LineObject {
  type: "line";
  through: [string, string];
}

// 圆对象：以 center 点为圆心，并经过 through 点；id 供其他对象引用。
export interface CircleObject {
  type: "circle";
  id: string;
  center: string;
  through: string;
}

// 中点对象：id 是构造生成的新点，of 引用两个已有点。
export interface MidpointObject {
  type: "midpoint";
  id: string;
  of: [string, string];
}

// 垂足对象：id 是构造生成的新点，表示 from 点到 on 两点所在直线的垂足。
export interface FootObject {
  type: "foot";
  id: string;
  from: string;
  on: [string, string];
}

// 外心对象：id 是构造生成的新点，of 引用三个顶点。
export interface CircumcenterObject {
  type: "circumcenter";
  id: string;
  of: [string, string, string];
}

// 直线与外接圆的交点：line 用两个已有点定义直线，circle 引用圆的 id。
// exclude 指定要排除的交点 id，用于取除已知点之外的另一个交点。
export interface IntersectionLineCircleObject {
  type: "intersectionLineCircle";
  id: string;
  line: [string, string];
  circle: string;
  exclude?: string;
}

// 几何对象使用 type 字段区分，渲染层可以直接按 type 分支处理。
export type GeoObject =
  | SegmentObject
  | LineObject
  | CircleObject
  | MidpointObject
  | FootObject
  | CircumcenterObject
  | IntersectionLineCircleObject;

// 三角形类型约束：本阶段只用于校验和告警，不参与拖拽时的强制求解。
export type TriangleTypeConstraint = {
  kind: "triangle_type";
  target: [string, string, string];
  value: "acute" | "obtuse" | "right";
};

// 约束类型当前只是三角形类型约束的别名，后续可扩展为联合类型。
export type Constraint = TriangleTypeConstraint;

// 辅助线对象：preset 为 true 表示题目自带，否则表示学生添加。
export interface AuxiliaryObject {
  id: string;
  type: "segment";
  between: [string, string];
  preset?: boolean;
}

// 几何 DSL 顶层结构。
export interface GeoDsl {
  meta: { has_axis: boolean };
  points: PointInit[];
  objects: GeoObject[];
  constraints: Constraint[];
  draggable: string[];
  auxiliary: AuxiliaryObject[];
}

// 判断几何对象是否为垂足。
export function isFoot(obj: GeoObject): obj is FootObject {
  return obj.type === "foot";
}

// 判断几何对象是否为中点。
export function isMidpoint(obj: GeoObject): obj is MidpointObject {
  return obj.type === "midpoint";
}
