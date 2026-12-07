import "./style.css";
import { sampleDsl } from "./dsl/sample";
import { createBoard } from "./render/board";
import { computeBoundingBox, fitBoardToContent, renderDsl } from "./render/renderDsl";
import { mountControls } from "./ui/controls";
import { mountDragGuard } from "./constraints/dragGuard";

// 输出格式化后的完整 DSL，方便在浏览器控制台核对结构。
console.log(JSON.stringify(sampleDsl, null, 2));

// 找到画板容器；脚本位于 body 末尾，此时 DOM 已就绪。
const boardContainer = document.querySelector<HTMLDivElement>("#board");

if (!boardContainer) {
  throw new Error("未找到 #board 容器");
}

// 根据样本点计算显示范围，再用 DSL 中的 has_axis 控制坐标轴。
const boundingbox = computeBoundingBox(sampleDsl.points);
const board = createBoard("board", sampleDsl.meta.has_axis, boundingbox);
const renderResult = renderDsl(board, sampleDsl);
mountControls(board, sampleDsl, renderResult);
mountDragGuard(board, sampleDsl, renderResult);

// 在画板上方显示本阶段的验证提示。
const hint = document.createElement("p");
hint.textContent = "拖拽空白区域平移，滚轮缩放；可添加点与辅助线。";
hint.style.fontSize = "14px";
hint.style.color = "#666666";
boardContainer.before(hint);

// 页面控件和提示文字都已加入后，使用最终容器尺寸调整一次视野。
fitBoardToContent(board);
