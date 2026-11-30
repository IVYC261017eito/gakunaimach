export async function safeReadJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error(`サーバーから空の応答が返されました (HTTP ${res.status})。`);
  }
  if (trimmed.startsWith("<")) {
    throw new Error(
      `サーバーからHTML応答が返されました (HTTP ${res.status})。画像サイズが大きすぎるか、API接続先が応答できませんでした。`
    );
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(`サーバー応答の形式を解析できませんでした (HTTP ${res.status})。`);
  }
}
