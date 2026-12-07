import * as JXG from "jsxgraph";
import type { GeoDsl } from "../dsl/types";

// 渲染结果：pointMap 供点和构造引用，objectMap 保存圆等非点对象，auxSegments 记录辅助线。
export type RenderResult = {
  pointMap: Map<string, JXG.Point>;
  objectMap: Map<string, JXG.GeometryElement>;
  auxSegments: JXG.Segment[];
};

// 根据 DSL 点坐标计算 JSXGraph 的显示范围，并向四周扩展 1.5 个单位。
// 返回值顺序为 [xmin, ymax, xmax, ymin]，其中 y 方向是反的。
export function computeBoundingBox(
  points: { initial: [number, number] }[],
): [number, number, number, number] {
  if (points.length < 2) {
    return [-1, 5, 5, -1];
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const point of points) {
    const [x, y] = point.initial;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }

  const margin = 1.5;
  return [minX - margin, maxY + margin, maxX + margin, minY - margin];
}

// 用两个点 id 生成无方向的线段键，供垂足复用已有底边线段。
function segmentKey(firstId: string, secondId: string): string {
  return [firstId, secondId].sort().join("|");
}

// 用向量点积计算 vertex 点处的夹角，返回角度制结果。
function angleAt(
  vertex: JXG.Point,
  first: JXG.Point,
  second: JXG.Point,
): number {
  const [vx, vy] = vertex.coords.usrCoords.slice(1, 3);
  const [ax, ay] = first.coords.usrCoords.slice(1, 3);
  const [bx, by] = second.coords.usrCoords.slice(1, 3);

  const vector1 = [ax - vx, ay - vy];
  const vector2 = [bx - vx, by - vy];
  const dot = vector1[0] * vector2[0] + vector1[1] * vector2[1];
  const length1 = Math.hypot(vector1[0], vector1[1]);
  const length2 = Math.hypot(vector2[0], vector2[1]);

  if (length1 === 0 || length2 === 0) {
    return Number.NaN;
  }

  const cosine = dot / (length1 * length2);
  return (Math.acos(Math.max(-1, Math.min(1, cosine))) * 180) / Math.PI;
}

// 只做一次初始布局校验，不修正坐标，也不在拖拽时持续检查。
function validateConstraints(
  dsl: GeoDsl,
  pointMap: Map<string, JXG.Point>,
): void {
  for (const constraint of dsl.constraints) {
    if (constraint.value !== "acute") {
      continue;
    }

    const [idA, idB, idC] = constraint.target;
    const pointA = pointMap.get(idA);
    const pointB = pointMap.get(idB);
    const pointC = pointMap.get(idC);

    if (!pointA || !pointB || !pointC) {
      console.warn(`约束目标点不存在: ${idA}, ${idB}, ${idC}`);
      continue;
    }

    const angles = [
      angleAt(pointA, pointB, pointC),
      angleAt(pointB, pointA, pointC),
      angleAt(pointC, pointA, pointB),
    ];

    if (angles.some((angle) => !Number.isFinite(angle))) {
      console.warn("约束无法校验：三角形存在重合点");
      continue;
    }

    if (angles.some((angle) => angle >= 90)) {
      const angleText = angles
        .map((angle, index) => `${constraint.target[index]}=${angle.toFixed(1)}°`)
        .join("、");
      console.warn(`约束未满足：三角形应为锐角，实际角度为 ${angleText}`);
      continue;
    }

    console.info("初始布局满足锐角约束");
  }
}

// 判断元素是否应参与视野范围计算。
function isVisibleElement(element: JXG.GeometryElement): boolean {
  if (element.visProp.visible === false) {
    return false;
  }

  return element.visPropCalc["visible"] !== false;
}

// 按 elType 识别点类对象。
function isPointElement(element: JXG.GeometryElement): element is JXG.Point {
  return (
    element.elType === "point" ||
    element.elType === "intersection" ||
    element.elType === "otherintersection" ||
    element.elType === "circumcenter" ||
    element.elType === "midpoint"
  );
}

// 按 elType 识别圆对象。
function isCircleElement(element: JXG.GeometryElement): element is JXG.Circle {
  return element.elType === "circle";
}

// 按 elType 识别线段对象。
function isSegmentElement(element: JXG.GeometryElement): element is JXG.Segment {
  return element.elType === "segment";
}

// 根据所有可见元素的实际几何范围调整视野，保证外接圆完整显示。
export function fitBoardToContent(board: JXG.Board): void {
  board.update();

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const includeCoordinate = (x: number, y: number): void => {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  };

  const elements = board.objectsList as JXG.GeometryElement[];

  for (const element of elements) {
    if (!isVisibleElement(element)) {
      continue;
    }

    if (isPointElement(element)) {
      includeCoordinate(element.X(), element.Y());
      continue;
    }

    if (isCircleElement(element)) {
      const centerX = element.center.X();
      const centerY = element.center.Y();
      const radius = element.Radius();
      includeCoordinate(centerX - radius, centerY - radius);
      includeCoordinate(centerX + radius, centerY + radius);
      continue;
    }

    if (isSegmentElement(element)) {
      includeCoordinate(element.point1.X(), element.point1.Y());
      includeCoordinate(element.point2.X(), element.point2.Y());
    }
  }

  if (
    !Number.isFinite(minX) ||
    !Number.isFinite(maxX) ||
    !Number.isFinite(minY) ||
    !Number.isFinite(maxY)
  ) {
    return;
  }

  const margin = 1;
  minX -= margin;
  maxX += margin;
  minY -= margin;
  maxY += margin;

  // 先按容器宽高比扩展较短的一边，避免 keepaspectratio 二次调整。
  const containerWidth = board.containerObj.clientWidth;
  const containerHeight = board.containerObj.clientHeight;

  if (containerWidth > 0 && containerHeight > 0) {
    const targetRatio = containerWidth / containerHeight;
    const boxWidth = maxX - minX;
    const boxHeight = maxY - minY;
    const boxRatio = boxWidth / boxHeight;

    if (boxRatio < targetRatio) {
      const expandedWidth = boxHeight * targetRatio;
      const centerX = (minX + maxX) / 2;
      minX = centerX - expandedWidth / 2;
      maxX = centerX + expandedWidth / 2;
    } else if (boxRatio > targetRatio) {
      const expandedHeight = boxWidth / targetRatio;
      const centerY = (minY + maxY) / 2;
      minY = centerY - expandedHeight / 2;
      maxY = centerY + expandedHeight / 2;
    }
  }

  // JSXGraph 的 boundingbox 顺序是 [xmin, ymax, xmax, ymin]。
  // 同时更新默认 boundingbox，避免容器尺寸变化时回到仅包含顶点的旧视野。
  const fittedBBox: [number, number, number, number] = [
    minX,
    maxY,
    maxX,
    minY,
  ];
  board.attr.boundingbox = fittedBBox;
  board.setBoundingBox(fittedBBox, true);
}

// 把 DSL 中的点、构造对象和辅助线映射为 JSXGraph 对象。
export function renderDsl(board: JXG.Board, dsl: GeoDsl): RenderResult {
  const pointMap = new Map<string, JXG.Point>();
  const objectMap = new Map<string, JXG.GeometryElement>();
  const segmentMap = new Map<string, JXG.Segment>();
  const auxSegments: JXG.Segment[] = [];

  // 第一步：先创建所有已声明的自由点，并记录 id 到 JSXGraph 点的映射。
  for (const point of dsl.points) {
    const jxgPoint = board.create("point", point.initial, {
      name: point.id,
      fixed: !dsl.draggable.includes(point.id),
    });
    pointMap.set(point.id, jxgPoint);
  }

  // 第二步：按 DSL 中对象的顺序创建几何对象，构造生成的新点也加入 pointMap。
  for (const obj of dsl.objects) {
    switch (obj.type) {
      case "segment": {
        const start = pointMap.get(obj.between[0]);
        const end = pointMap.get(obj.between[1]);

        if (!start || !end) {
          console.warn(
            `线段端点不存在: ${obj.between[0]}, ${obj.between[1]}`,
          );
          continue;
        }

        const segment = board.create("segment", [start, end]);
        segmentMap.set(segmentKey(obj.between[0], obj.between[1]), segment);
        break;
      }

      case "foot": {
        const fromPoint = pointMap.get(obj.from);
        const onStart = pointMap.get(obj.on[0]);
        const onEnd = pointMap.get(obj.on[1]);

        if (!fromPoint || !onStart || !onEnd) {
          console.warn(
            `垂足依赖点不存在: ${obj.id}, ${obj.from}, ${obj.on.join(", ")}`,
          );
          continue;
        }

        // 优先复用已经渲染出的底边线段；没有时创建不可见线段用于构造。
        const baseKey = segmentKey(obj.on[0], obj.on[1]);
        let baseSegment = segmentMap.get(baseKey);

        if (!baseSegment) {
          baseSegment = board.create("segment", [onStart, onEnd], {
            visible: false,
          });
          segmentMap.set(baseKey, baseSegment);
        }

        // 垂线只用于构造交点，必须不可见。
        const perpendicular = board.create(
          "perpendicular",
          [baseSegment, fromPoint],
          {
            visible: false,
            strokeOpacity: 0,
          },
        );

        // 垂线与底边的交点就是垂足，固定为不可拖拽的构造点。
        const foot = board.create(
          "intersection",
          [perpendicular, baseSegment, 0],
          {
            name: obj.id,
            fixed: true,
          },
        );
        pointMap.set(obj.id, foot);
        break;
      }

      case "midpoint": {
        const first = pointMap.get(obj.of[0]);
        const second = pointMap.get(obj.of[1]);

        if (!first || !second) {
          console.warn(
            `中点依赖点不存在: ${obj.id}, ${obj.of.join(", ")}`,
          );
          continue;
        }

        const midpoint = board.create("midpoint", [first, second], {
          name: obj.id,
          fixed: true,
        });
        pointMap.set(obj.id, midpoint);
        break;
      }

      case "circumcenter": {
        const first = pointMap.get(obj.of[0]);
        const second = pointMap.get(obj.of[1]);
        const third = pointMap.get(obj.of[2]);

        if (!first || !second || !third) {
          console.warn(
            `外心依赖点不存在: ${obj.id}, ${obj.of.join(", ")}`,
          );
          continue;
        }

        const circumcenter = board.create<JXG.Point>(
          "circumcenter",
          [first, second, third],
          {
            name: obj.id,
            fixed: true,
          },
        );
        pointMap.set(obj.id, circumcenter);
        break;
      }

      case "circle": {
        const center = pointMap.get(obj.center);
        const through = pointMap.get(obj.through);

        if (!center || !through) {
          console.warn(
            `圆的定义点不存在: ${obj.id}, ${obj.center}, ${obj.through}`,
          );
          continue;
        }

        const circle = board.create("circle", [center, through]);
        objectMap.set(obj.id, circle);
        break;
      }

      case "intersectionLineCircle": {
        const lineStart = pointMap.get(obj.line[0]);
        const lineEnd = pointMap.get(obj.line[1]);
        const circleObject = objectMap.get(obj.circle);

        if (!lineStart || !lineEnd || !circleObject) {
          console.warn(
            `直线与圆交点依赖不存在: ${obj.id}, ${obj.circle}`,
          );
          continue;
        }

        // 不可见直线只用于求交，必须向两端无限延伸。
        const constructionLine = board.create("line", [lineStart, lineEnd], {
          visible: false,
          straightFirst: true,
          straightLast: true,
        });

        let intersectionPoint: JXG.Point;

        if (obj.exclude) {
          const excludePoint = pointMap.get(obj.exclude);

          if (!excludePoint) {
            console.warn(
              `交点排除点不存在: ${obj.id}, ${obj.exclude}`,
            );
            continue;
          }

          intersectionPoint = board.create<JXG.Point>(
            "otherintersection",
            [constructionLine, circleObject, excludePoint],
            {
              name: obj.id,
              fixed: true,
            },
          );
        } else {
          intersectionPoint = board.create(
            "intersection",
            [constructionLine, circleObject, 0],
            {
              name: obj.id,
              fixed: true,
            },
          );
        }

        pointMap.set(obj.id, intersectionPoint);
        break;
      }

      case "line":
        // 后续题型需要时再补。
        console.warn("暂未实现: " + obj.type);
        continue;

      default: {
        // 穷尽检查：以后新增 GeoObject 成员但忘记处理时，这里会编译报错。
        const _exhaustive: never = obj;
        console.warn("未处理的几何对象类型: " + _exhaustive);
      }
    }
  }

  // 第三步：objects 处理完后，pointMap 已包含 D，可以创建辅助线。
  for (const auxiliary of dsl.auxiliary) {
    const start = pointMap.get(auxiliary.between[0]);
    const end = pointMap.get(auxiliary.between[1]);

    if (!start || !end) {
      console.warn(
        `辅助线端点不存在: ${auxiliary.id}, ${auxiliary.between.join(", ")}`,
      );
      continue;
    }

    // 本步不区分 preset，统一使用橙色虚线。
    const auxiliarySegment = board.create("segment", [start, end], {
      dash: 2,
      strokeColor: "#e67e22",
      strokeWidth: 2,
    });
    auxSegments.push(auxiliarySegment);
  }

  // 第四步：对 constraints 做一次初始静态校验，只输出日志。
  validateConstraints(dsl, pointMap);

  return { pointMap, objectMap, auxSegments };
}
