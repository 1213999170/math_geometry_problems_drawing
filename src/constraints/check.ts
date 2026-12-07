import * as JXG from "jsxgraph";
import type { Constraint } from "../dsl/types";

// 锐角判定留出容差，避免浮点误差在 90° 边界反复触发。
const ACUTE_LIMIT = 89.5;
const RIGHT_LOWER_LIMIT = 89.5;
const RIGHT_UPPER_LIMIT = 90.5;

// 返回 b 点处的内角，使用向量 BA 与 BC 的点积计算，结果使用角度制。
export function angleAt(a: JXG.Point, b: JXG.Point, c: JXG.Point): number {
  const bax = a.X() - b.X();
  const bay = a.Y() - b.Y();
  const bcx = c.X() - b.X();
  const bcy = c.Y() - b.Y();

  const lengthBA = Math.hypot(bax, bay);
  const lengthBC = Math.hypot(bcx, bcy);

  if (lengthBA === 0 || lengthBC === 0) {
    return Number.NaN;
  }

  const cosine = (bax * bcx + bay * bcy) / (lengthBA * lengthBC);
  const clampedCosine = Math.max(-1, Math.min(1, cosine));
  return (Math.acos(clampedCosine) * 180) / Math.PI;
}

// 检查当前 Constraint 是否还有未在 switch 中处理的 kind。
// 新增约束 kind 时，UnhandledConstraintKind 将不再是 never，导致编译报错。
type UnhandledConstraintKind = Exclude<Constraint["kind"], "triangle_type">;
const _exhaustive: UnhandledConstraintKind extends never ? true : never = true;

// 检查当前点集是否满足全部约束；未知约束类型只警告，不阻塞拖拽。
export function satisfiesConstraints(
  pointMap: Map<string, JXG.Point>,
  constraints: Constraint[],
): { ok: boolean; violated: Constraint[] } {
  void _exhaustive;
  const violated: Constraint[] = [];

  for (const constraint of constraints) {
    switch (constraint.kind) {
      case "triangle_type": {
        const [idA, idB, idC] = constraint.target;
        const pointA = pointMap.get(idA);
        const pointB = pointMap.get(idB);
        const pointC = pointMap.get(idC);

        if (!pointA || !pointB || !pointC) {
          violated.push(constraint);
          break;
        }

        const angles = [
          angleAt(pointB, pointA, pointC),
          angleAt(pointA, pointB, pointC),
          angleAt(pointA, pointC, pointB),
        ];

        if (angles.some((angle) => !Number.isFinite(angle))) {
          violated.push(constraint);
          break;
        }

        let satisfied = false;

        switch (constraint.value) {
          case "acute":
            satisfied = angles.every((angle) => angle < ACUTE_LIMIT);
            break;
          case "obtuse":
            satisfied = angles.filter((angle) => angle > 90).length === 1;
            break;
          case "right":
            satisfied = angles.filter(
              (angle) =>
                angle >= RIGHT_LOWER_LIMIT && angle <= RIGHT_UPPER_LIMIT,
            ).length === 1;
            break;
        }

        if (!satisfied) {
          violated.push(constraint);
        }
        break;
      }

      default: {
        // 当前 Constraint 只有 triangle_type；新增 kind 时上面的 never 检查会报错。
        console.warn(
          "未实现的约束类型: " +
            (constraint as unknown as { kind: string }).kind,
        );
      }
    }
  }

  return { ok: violated.length === 0, violated };
}
