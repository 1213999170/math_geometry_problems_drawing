import type { GeoDsl } from "../dsl/types";
import { extractJson } from "../dsl/extractJson";
import { validateDsl } from "../dsl/validate";
import { generateDslFromImage } from "../api/mockLlm";

// 读取图片为 base64 字符串，不包含 data URL 前缀。
function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIndex = result.indexOf(",");
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };

    reader.onerror = () => {
      reject(new Error("图片读取失败"));
    };

    reader.readAsDataURL(file);
  });
}

// 把异常转换为可读文本。
function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// 在 #loader 中挂载图片上传和 DSL 粘贴入口。
export function mountLoader(opts: { onDsl: (dsl: GeoDsl) => void }): void {
  const loader = document.querySelector<HTMLDivElement>("#loader");

  if (!loader) {
    throw new Error("未找到 #loader 容器");
  }

  loader.replaceChildren();
  loader.style.display = "flex";
  loader.style.flexDirection = "column";
  loader.style.gap = "8px";
  loader.style.padding = "10px 12px";
  loader.style.borderBottom = "1px solid #e5e7eb";

  const status = document.createElement("div");
  status.id = "loader-status";
  status.textContent =
    "演示模式：上传任意图片将返回固定的示例几何图";
  status.style.fontSize = "13px";
  status.style.color = "#555555";
  status.style.minHeight = "20px";
  status.style.whiteSpace = "pre-wrap";

  const setStatus = (text: string): void => {
    status.textContent = text;
  };

  // JSON 提取、解析、校验和渲染的统一处理入口。
  const processText = (text: string): void => {
    setStatus("加载中...");

    const extracted = extractJson(text);

    if (!extracted) {
      const trimmed = text.trim();

      // 看起来像 JSON 但缺少结束括号时，让 JSON.parse 给出具体解析错误。
      if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
        try {
          JSON.parse(trimmed);
        } catch (error) {
          setStatus(`加载失败：JSON 解析失败：${getErrorMessage(error)}`);
          return;
        }
      }

      setStatus("加载失败：未找到 JSON 内容");
      return;
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(extracted);
    } catch (error) {
      setStatus(`加载失败：JSON 解析失败：${getErrorMessage(error)}`);
      return;
    }

    const validation = validateDsl(parsed);

    if (!validation.ok) {
      setStatus(`加载失败：校验失败：${validation.error}`);
      return;
    }

    try {
      opts.onDsl(validation.dsl);
      setStatus("已加载");
    } catch (error) {
      setStatus(`加载失败：渲染失败：${getErrorMessage(error)}`);
    }
  };

  const fileLabel = document.createElement("label");
  fileLabel.style.display = "flex";
  fileLabel.style.alignItems = "center";
  fileLabel.style.gap = "8px";

  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/*";

  fileLabel.append(document.createTextNode("上传题目图片"), fileInput);

  const details = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = "或者直接粘贴 DSL";

  const textarea = document.createElement("textarea");
  textarea.rows = 10;
  textarea.placeholder = "在这里粘贴几何 DSL JSON";
  textarea.style.width = "100%";
  textarea.style.marginTop = "8px";
  textarea.style.fontFamily = "Consolas, monospace";
  textarea.style.fontSize = "12px";

  const loadButton = document.createElement("button");
  loadButton.type = "button";
  loadButton.textContent = "加载";
  loadButton.style.marginTop = "8px";

  details.append(summary, textarea, loadButton);

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];

    if (!file) {
      return;
    }

    setStatus("加载中...");

    try {
      const base64 = await readFileAsBase64(file);
      const dslText = await generateDslFromImage(base64);
      processText(dslText);
    } catch (error) {
      setStatus(`加载失败：${getErrorMessage(error)}`);
    } finally {
      // 允许连续选择同一个文件。
      fileInput.value = "";
    }
  });

  loadButton.addEventListener("click", () => {
    processText(textarea.value);
  });

  loader.append(fileLabel, details, status);
}
