import * as JXG from "jsxgraph";
import type { GeoDsl } from "../dsl/types";
import type { RenderResult } from "../render/renderDsl";
import { satisfiesConstraints } from "./check";

// 挂载拖拽约束守卫：拖拽过程中一旦违反约束，就把当前点回退到本次拖拽内最近一个合法位置。
export function mountDragGuard(
  board: JXG.Board,
  dsl: GeoDsl,
  renderResult: RenderResult,
): void {
  const lastValidPositions = new Map<string, [number, number]>();

  // 用 DSL 中可拖拽点的初始坐标初始化合法位置表。
  for (const id of dsl.draggable) {
    const point = renderResult.pointMap.get(id);
    if (point) {
      lastValidPositions.set(id, [point.X(), point.Y()]);
    }
  }

  let isReverting = false;
  let activeDragId: string | null = null;
  let lastLegalDuringDrag: [number, number] | null = null;
  let warnedMissingPosition = false;
  let loggedUpViolation = false;

  // JSXGraph 的 drag 事件触发在被拖拽元素上，而不是 board 上，因此逐点监听。
  for (const id of dsl.draggable) {
    const point = renderResult.pointMap.get(id);
    if (!point) {
      continue;
    }

    point.on("drag", () => {
      if (isReverting) {
        return;
      }

      if (activeDragId !== id) {
        activeDragId = id;
        const initialPosition = lastValidPositions.get(id);
        lastLegalDuringDrag = initialPosition
          ? [initialPosition[0], initialPosition[1]]
          : [point.X(), point.Y()];
      }

      const result = satisfiesConstraints(
        renderResult.pointMap,
        dsl.constraints,
      );

      if (result.ok) {
        // 记录本次拖拽内最近的合法位置，使越界时只回退到边界附近。
        lastLegalDuringDrag = [point.X(), point.Y()];
        return;
      }

      const fallback = lastLegalDuringDrag ?? lastValidPositions.get(id);

      if (!fallback) {
        if (!warnedMissingPosition) {
          console.warn(`缺少可回退的合法位置: ${id}`);
          warnedMissingPosition = true;
        }
        return;
      }

      // 回退期间置位，防止 setPosition 再次触发 drag 监听。
      isReverting = true;
      point.setPosition(JXG.COORDS_BY_USER, fallback);
      board.update();
      isReverting = false;
    });
  }

  // 松开鼠标后，如果整体布局满足约束，统一更新全部可拖拽点的合法位置。
  board.on("up", () => {
    if (isReverting) {
      return;
    }

    const result = satisfiesConstraints(
      renderResult.pointMap,
      dsl.constraints,
    );

    if (result.ok) {
      for (const id of dsl.draggable) {
        const point = renderResult.pointMap.get(id);
        if (point) {
          lastValidPositions.set(id, [point.X(), point.Y()]);
        }
      }
      loggedUpViolation = false;
    } else if (!loggedUpViolation) {
      console.debug("当前布局不满足约束，继续保留上一次合法位置");
      loggedUpViolation = true;
    }

    activeDragId = null;
    lastLegalDuringDrag = null;
  });
}
