// 从模型返回文本中提取 JSON 字符串；本函数不负责 JSON.parse 校验。
export function extractJson(text: string): string | null {
  const trimmed = text.trim();

  if (!trimmed) {
    return null;
  }

  // 处理 ```json ... ``` 或 ``` ... ``` 包裹的情况。
  if (trimmed.startsWith("```")) {
    const withoutOpeningFence = trimmed.replace(/^```(?:json)?\s*/i, "");
    const withoutClosingFence = withoutOpeningFence.replace(/\s*```\s*$/, "");
    const content = withoutClosingFence.trim();
    return content || null;
  }

  // 处理前后有说明文字的情况，截取第一个 { 到最后一个 } 之间的内容。
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");

  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }

  return null;
}
