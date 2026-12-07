// 这是演示实现，第九步将替换为真实多模态 LLM API 调用。函数签名保持不变。
import { sampleDsl } from "../dsl/sample";

export async function generateDslFromImage(
  imageBase64: string,
): Promise<string> {
  // 当前演示实现不使用图片内容，仅保留参数签名供后续接入真实 API。
  void imageBase64;

  await new Promise((resolve) => {
    setTimeout(resolve, 1200);
  });

  return JSON.stringify(sampleDsl);
}
