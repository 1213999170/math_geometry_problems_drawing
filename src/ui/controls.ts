import * as JXG from "jsxgraph";
import type { GeoDsl } from "../dsl/types";
import type { RenderResult } from "../render/renderDsl";
import { setAxisVisibility } from "../render/board";

const ADD_BUTTON_TEXT = "添加辅助线";
const PICKING_BUTTON_TEXT = "请依次点击两个点（点击取消）";
const ADD_POINT_BUTTON_TEXT = "添加点";
const ADDING_POINT_BUTTON_TEXT = "点击画板空白处创建点（点击取消）";
const STUDENT_AUX_COLOR = "#2980b9";

type PickState = "idle" | "pickingFirst" | "pickingSecond";

// 在 #controls 中挂载坐标系、添加点、添加辅助线和清空辅助线控件。
export function mountControls(
  board: JXG.Board,
  dsl: GeoDsl,
  renderResult: RenderResult,
): void {
  const controls = document.querySelector<HTMLDivElement>("#controls");

  if (!controls) {
    throw new Error("未找到 #controls 容器");
  }

  // 控件横向排列，使用浏览器默认控件样式。
  controls.style.display = "flex";
  controls.style.alignItems = "center";
  controls.style.gap = "12px";
  controls.style.padding = "10px 12px";
  controls.style.flexWrap = "wrap";

  const axisLabel = document.createElement("label");
  axisLabel.style.display = "inline-flex";
  axisLabel.style.alignItems = "center";
  axisLabel.style.gap = "6px";

  const axisCheckbox = document.createElement("input");
  axisCheckbox.type = "checkbox";
  axisCheckbox.checked = dsl.meta.has_axis;
  axisLabel.append(axisCheckbox, document.createTextNode("显示坐标系"));

  const addPointButton = document.createElement("button");
  addPointButton.type = "button";
  addPointButton.textContent = ADD_POINT_BUTTON_TEXT;

  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.textContent = ADD_BUTTON_TEXT;

  const clearButton = document.createElement("button");
  clearButton.type = "button";
  clearButton.textContent = "清空辅助线";

  controls.append(axisLabel, addPointButton, addButton, clearButton);

  const knownPoints = new Set<JXG.Point>(renderResult.pointMap.values());
  const studentAuxSegments: JXG.Segment[] = [];
  const studentPoints: JXG.Point[] = [];

  let pickState: PickState = "idle";
  let pendingFirstPoint: JXG.Point | null = null;
  let pendingStrokeColor: unknown = null;
  let pendingStrokeWidth: unknown = null;
  let addingPoint = false;
  let nextStudentPointIndex = 1;

  // 选点或描点期间关闭画板平移，避免与点击操作冲突。
  const syncPanEnabled = (): void => {
    board.attr.pan.enabled = pickState === "idle" && !addingPoint;
  };

  // 恢复第一个被选中点原来的样式。
  const restorePendingPointStyle = (): void => {
    if (pendingFirstPoint) {
      pendingFirstPoint.setAttribute({
        strokeColor: pendingStrokeColor as string,
        strokeWidth: pendingStrokeWidth as number,
      });
    }

    pendingStrokeColor = null;
    pendingStrokeWidth = null;
  };

  // 取消选点模式，清理高亮和按钮文字。
  const resetPicking = (): void => {
    restorePendingPointStyle();
    pendingFirstPoint = null;
    pickState = "idle";
    addButton.textContent = ADD_BUTTON_TEXT;
    syncPanEnabled();
  };

  // 取消描点模式。
  const resetAddingPoint = (): void => {
    addingPoint = false;
    addPointButton.textContent = ADD_POINT_BUTTON_TEXT;
    syncPanEnabled();
  };

  // 从鼠标位置下的元素中查找 pointMap 里已有的点，包含外心等构造生成的点。
  const findKnownPoint = (event: Event): JXG.Point | null => {
    const elements = board.getAllUnderMouse(event) as JXG.GeometryElement[];

    for (const element of elements) {
      if (knownPoints.has(element as JXG.Point)) {
        return element as JXG.Point;
      }
    }

    return null;
  };

  // 创建一个学生自由点，并注册到点映射和可选点集合中。
  const createStudentPoint = (x: number, y: number): JXG.Point => {
    let id: string;

    do {
      id = `P${nextStudentPointIndex++}`;
    } while (renderResult.pointMap.has(id));

    const point = board.create("point", [x, y], {
      name: id,
      fixed: false,
    });

    renderResult.pointMap.set(id, point);
    knownPoints.add(point);
    studentPoints.push(point);

    return point;
  };

  axisCheckbox.addEventListener("change", () => {
    setAxisVisibility(board, axisCheckbox.checked);
  });

  addPointButton.addEventListener("click", () => {
    if (addingPoint) {
      resetAddingPoint();
      return;
    }

    if (pickState !== "idle") {
      resetPicking();
    }

    addingPoint = true;
    addPointButton.textContent = ADDING_POINT_BUTTON_TEXT;
    syncPanEnabled();
  });

  addButton.addEventListener("click", () => {
    if (pickState !== "idle") {
      resetPicking();
      return;
    }

    if (addingPoint) {
      resetAddingPoint();
    }

    pendingFirstPoint = null;
    pickState = "pickingFirst";
    addButton.textContent = PICKING_BUTTON_TEXT;
    syncPanEnabled();
  });

  clearButton.addEventListener("click", () => {
    // 先取消交互状态，避免清理时仍引用待选点。
    resetPicking();
    resetAddingPoint();

    // 先删除学生辅助线，再删除新点。
    for (const segment of studentAuxSegments) {
      board.removeObject(segment);
    }
    studentAuxSegments.length = 0;

    for (const point of studentPoints) {
      board.removeObject(point);
      knownPoints.delete(point);
      renderResult.pointMap.delete(point.name);
    }
    studentPoints.length = 0;

    syncPanEnabled();
  });

  board.on("up", (event: Event) => {
    if (addingPoint) {
      const existingPoint = findKnownPoint(event);

      // 点在已有点上时不创建新点，避免重叠。
      if (existingPoint) {
        return;
      }

      const [x, y] = board.getUsrCoordsOfMouse(event);
      createStudentPoint(x, y);
      resetAddingPoint();
      return;
    }

    if (pickState === "idle") {
      return;
    }

    const clickedPoint = findKnownPoint(event);

    if (!clickedPoint) {
      return;
    }

    if (pickState === "pickingFirst") {
      pendingFirstPoint = clickedPoint;
      pendingStrokeColor =
        clickedPoint.getAttribute("strokeColor") ?? "#D55E00";
      pendingStrokeWidth = clickedPoint.getAttribute("strokeWidth") ?? 2;
      clickedPoint.setAttribute({
        strokeColor: STUDENT_AUX_COLOR,
        strokeWidth: 3,
      });
      pickState = "pickingSecond";
      return;
    }

    if (pickState === "pickingSecond" && pendingFirstPoint) {
      if (clickedPoint === pendingFirstPoint) {
        return;
      }

      const startPoint = pendingFirstPoint;
      const segment = board.create("segment", [startPoint, clickedPoint], {
        dash: 2,
        strokeColor: STUDENT_AUX_COLOR,
        strokeWidth: 2,
      });

      studentAuxSegments.push(segment);
      restorePendingPointStyle();
      pendingFirstPoint = null;
      pickState = "idle";
      addButton.textContent = ADD_BUTTON_TEXT;
      syncPanEnabled();
    }
  });

  syncPanEnabled();
}
