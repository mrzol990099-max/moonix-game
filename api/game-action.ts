import { getSupabaseConfig, validateTelegramInitData } from "./_shared.js";

type VercelRequest = {
  method?: string;
  body?: unknown;
};

type VercelResponse = {
  status(code: number): VercelResponse;
  json(body: Record<string, unknown>): VercelResponse;
};

const allowedActions = new Set([
  "tap",
  "tap_upgrade",
  "energy_upgrade",
  "auto_miner_upgrade",
  "evolution",
]);

export default async function handler(
  request: VercelRequest,
  response: VercelResponse
): Promise<void> {
  if (request.method !== "POST") {
    response.status(405).json({ error: "POST required" });
    return;
  }

  const botToken = process.env.BOT_TOKEN;
  const supabase = getSupabaseConfig();
  if (!botToken || !supabase) {
    response.status(500).json({ error: "Game API is not configured" });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = (typeof request.body === "string"
      ? JSON.parse(request.body)
      : request.body) as Record<string, unknown>;
  } catch {
    response.status(400).json({ error: "Invalid JSON" });
    return;
  }

  const initData = typeof body?.initData === "string" ? body.initData : "";
  const action = typeof body?.action === "string" ? body.action : "";
  const operationId = typeof body?.operationId === "string" ? body.operationId : "";

  const telegramUser = validateTelegramInitData(initData, botToken);
  if (!telegramUser) {
    response.status(401).json({ error: "Invalid or expired Telegram session" });
    return;
  }
  if (!allowedActions.has(action)) {
    response.status(400).json({ error: "Unsupported game action" });
    return;
  }
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(operationId)) {
    response.status(400).json({ error: "Invalid operation id" });
    return;
  }

  try {
    const result = await fetch(
      `${supabase.url}/rest/v1/rpc/process_moonix_game_action`,
      {
        method: "POST",
        headers: {
          apikey: supabase.serviceKey,
          Authorization: `Bearer ${supabase.serviceKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          p_telegram_id: String(telegramUser.id),
          p_action: action,
          p_operation_id: operationId,
        }),
      }
    );

    const payload = await result.json() as unknown;
    if (!result.ok) {
      console.error("MOONIX game action rejected:", payload);
      response.status(409).json({ error: "Game action could not be applied" });
      return;
    }

    const row = Array.isArray(payload) ? payload[0] : null;
    if (!row || typeof row !== "object") {
      response.status(502).json({ error: "Invalid game API response" });
      return;
    }

    response.status(200).json({ ok: true, state: row });
  } catch (error) {
    console.error("MOONIX game action failed:", error);
    response.status(502).json({ error: "Game action temporarily unavailable" });
  }
}
