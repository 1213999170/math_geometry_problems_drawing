import * as JXG from "jsxgraph";

// 创建画板。坐标轴始终创建，创建后立刻按 DSL 的设置切换可见性，
// 这样后续切换坐标轴时只需要修改 visible，不需要重建 board。
// boundingbox 顺序为 [xmin, ymax, xmax, ymin]，注意 y 轴方向与直觉相反。
export function createBoard(
  containerId: string,
  hasAxis: boolean,
  boundingbox: [number, number, number, number],
): JXG.Board {
  const board = JXG.JSXGraph.initBoard(containerId, {
    boundingbox,
    axis: true,
    keepaspectratio: true,
    showCopyright: false,
    showNavigation: false,
    // 空白区域拖动平移，鼠标滚轮缩放，均不需要按 Shift。
    pan: {
      enabled: true,
      needShift: false,
      needTwoFingers: false,
    },
    zoom: {
      wheel: true,
      needShift: false,
      factorX: 1.15,
      factorY: 1.15,
    },
  });

  setAxisVisibility(board, hasAxis);
  return board;
}

// 切换默认坐标轴的可见性，不改变 boundingbox，因此图形位置不会跳变。
export function setAxisVisibility(board: JXG.Board, visible: boolean): void {
  const defaultAxes = board.defaultAxes as unknown as {
    x?: JXG.Axis;
    y?: JXG.Axis;
  };

  if (defaultAxes.x && defaultAxes.y) {
    defaultAxes.x.setAttribute({ visible });
    defaultAxes.y.setAttribute({ visible });
    return;
  }

  // 如果当前 JSXGraph 版本没有提供 defaultAxes，则从对象列表中兜底查找。
  const objects = board.objectsList as JXG.GeometryElement[];
  for (const axis of objects.filter((obj) => obj.elType === "axis")) {
    axis.setAttribute({ visible });
  }
}

// 销毁画板并释放其内部对象。
export function destroyBoard(board: JXG.Board): void {
  JXG.JSXGraph.freeBoard(board);
}
