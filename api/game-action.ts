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
  "sync",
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
    if (!body || typeof body !== "object") throw new Error("Invalid body");
  } catch {
    response.status(400).json({ error: "Invalid JSON" });
    return;
  }

  const initData = typeof body.initData === "string" ? body.initData : "";
  const action = typeof body.action === "string" ? body.action : "";
  const operationId = typeof body.operationId === "string" ? body.operationId : "";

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

  const telegramId = String(telegramUser.id);

  try {
    // Create a missing player with safe defaults. Ignore duplicates so an
    // existing balance and progression can never be overwritten here.
    const bootstrap = await fetch(
      `${supabase.url}/rest/v1/players?on_conflict=telegram_id`,
      {
        method: "POST",
        headers: {
          apikey: supabase.serviceKey,
          Authorization: `Bearer ${supabase.serviceKey}`,
          "Content-Type": "application/json",
          Prefer: "resolution=ignore-duplicates,return=minimal",
        },
        body: JSON.stringify({
          telegram_id: telegramId,
          username: telegramUser.username
            ? `@${telegramUser.username}`
            : telegramUser.first_name || "MOONIX EXPLORER",
          points: 0,
          energy: 1000,
          max_energy: 1000,
          tap_level: 1,
          energy_level: 1,
          evolution: 1,
          auto_click_level: 0,
          updated_at: new Date().toISOString(),
        }),
      }
    );

    if (!bootstrap.ok) {
      const detail = await bootstrap.text();
      console.error("MOONIX player bootstrap failed:", detail);
      response.status(502).json({ error: "Could not initialize player" });
      return;
    }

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
          p_telegram_id: telegramId,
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
