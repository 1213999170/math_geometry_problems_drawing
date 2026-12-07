import "./style.css";
import type { GeoDsl } from "./dsl/types";
import { sampleDsl } from "./dsl/sample";
import { createBoard, destroyBoard } from "./render/board";
import {
  computeBoundingBox,
  fitBoardToContent,
  renderDsl,
} from "./render/renderDsl";
import { mountControls } from "./ui/controls";
import { mountDragGuard } from "./constraints/dragGuard";
import { mountLoader } from "./ui/loader";

const boardContainer = document.querySelector<HTMLDivElement>("#board");
const controlsContainer = document.querySelector<HTMLDivElement>("#controls");
const loaderContainer = document.querySelector<HTMLDivElement>("#loader");

if (!boardContainer || !controlsContainer || !loaderContainer) {
  throw new Error("未找到 #board、#controls 或 #loader 容器");
}

// 当前画板实例，重新加载 DSL 时需要先销毁。
let currentBoard: ReturnType<typeof createBoard> | null = null;

// 销毁旧画板，清空页面容器，再按新 DSL 完整重建。
const loadAndRender = (dsl: GeoDsl): void => {
  if (currentBoard) {
    destroyBoard(currentBoard);
    currentBoard = null;
  }

  boardContainer.innerHTML = "";
  controlsContainer.innerHTML = "";

  const boundingbox = computeBoundingBox(dsl.points);
  const board = createBoard("board", dsl.meta.has_axis, boundingbox);
  currentBoard = board;

  const renderResult = renderDsl(board, dsl);
  mountControls(board, dsl, renderResult);
  mountDragGuard(board, dsl, renderResult);

  // 控件和加载区都已就位后，再按最终布局调整视野。
  fitBoardToContent(board);
};

// 页面顶部说明只创建一次，不随 DSL 重载而重复插入。
const hint = document.createElement("p");
hint.textContent = "第八步：上传图片或粘贴 DSL 加载几何图（演示模式）";
hint.style.fontSize = "14px";
hint.style.color = "#666666";
loaderContainer.before(hint);

mountLoader({ onDsl: loadAndRender });
loadAndRender(sampleDsl);
