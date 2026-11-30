export async function safeReadJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error(`サーバーから空の応答が返されました (HTTP ${res.status})。`);
  }
  if (trimmed.startsWith("<")) {
    if (res.status === 404) {
      throw new Error(
        "バックエンドAPIに接続できません (HTTP 404)。GitHub Pages などの静的ホスティングではサーバー機能（認証・DB・AI）が動作しないため、Node.jsサーバー対応環境からご利用ください。"
      );
    }
    throw new Error(
      `サーバーからHTML応答が返されました (HTTP ${res.status})。API接続先が応答できませんでした。`
    );
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(`サーバー応答の形式を解析できませんでした (HTTP ${res.status})。`);
  }
}
