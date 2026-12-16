import {
  getSupabaseConfig,
  validateTelegramInitData,
} from "./_shared.js";

type GameReason =
  | "tap"
  | "auto_miner"
  | "tap_upgrade"
  | "energy_upgrade"
  | "auto_miner_upgrade"
  | "evolution";

type RequestBody = {
  initData?: string;
  delta?: number;
  reason?: GameReason;
  operationId?: string;
};

const allowedReasons = new Set<GameReason>([
  "tap",
  "auto_miner",
  "tap_upgrade",
  "energy_upgrade",
  "auto_miner_upgrade",
  "evolution",
]);

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return Response.json({ error: "POST required" }, { status: 405 });
  }

  const botToken = process.env.BOT_TOKEN;
  const supabase = getSupabaseConfig();

  if (!botToken || !supabase) {
    return Response.json(
      { error: "Server is not configured" },
      { status: 500 }
    );
  }

  let body: RequestBody;
  try {
    body = await request.json() as RequestBody;
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (
    typeof body.initData !== "string" ||
    typeof body.delta !== "number" ||
    !Number.isSafeInteger(body.delta) ||
    body.delta === 0 ||
    typeof body.reason !== "string" ||
    !allowedReasons.has(body.reason) ||
    typeof body.operationId !== "string" ||
    !/^[a-zA-Z0-9_-]{8,100}$/.test(body.operationId)
  ) {
    return Response.json(
      { error: "Invalid game operation" },
      { status: 400 }
    );
  }

  const user = validateTelegramInitData(body.initData, botToken);
  if (!user) {
    return Response.json(
      { error: "Telegram session is invalid or expired. Reopen MOONIX." },
      { status: 401 }
    );
  }

  try {
    const response = await fetch(
      `${supabase.url}/rest/v1/rpc/apply_moonix_game_point_delta`,
      {
        method: "POST",
        headers: {
          apikey: supabase.serviceKey,
          Authorization: `Bearer ${supabase.serviceKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          p_telegram_id: String(user.id),
          p_delta: body.delta,
          p_reason: body.reason,
          p_operation_id: body.operationId,
        }),
      }
    );

    if (!response.ok) {
      const detail = await response.text();
      console.error("MOONIX game points RPC failed:", detail);
      return Response.json(
        { error: "Could not update MOONIX balance" },
        { status: 502 }
      );
    }

    const result = await response.json() as Array<{
      applied: boolean;
      new_points: number | string;
    }>;

    const row = result[0];
    if (!row || !Number.isFinite(Number(row.new_points))) {
      return Response.json(
        { error: "Invalid balance response" },
        { status: 502 }
      );
    }

    return Response.json({
      applied: row.applied,
      points: Number(row.new_points),
    });
  } catch (error) {
    console.error("MOONIX game points error:", error);
    return Response.json(
      { error: "Could not reach MOONIX balance service" },
      { status: 502 }
    );
  }
}
