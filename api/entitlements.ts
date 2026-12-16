import {
  getSupabaseConfig,
  validateTelegramInitData,
} from "./_shared.js";

export default async function handler(
  request: Request
): Promise<Response> {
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

  let body: { initData?: string };

  try {
    body = await request.json() as { initData?: string };
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (typeof body.initData !== "string") {
    return Response.json(
      { error: "Telegram session required" },
      { status: 400 }
    );
  }

  const user = validateTelegramInitData(body.initData, botToken);

  if (!user) {
    return Response.json(
      { error: "Telegram session is invalid or expired" },
      { status: 401 }
    );
  }

  const query = new URLSearchParams({
    telegram_id: `eq.${user.id}`,
    select:
      "telegram_id,crown_level,crown_expires_at,ad_pass_expires_at,energy_boost_expires_at",
    limit: "1",
  });

  try {
    const response = await fetch(
      `${supabase.url}/rest/v1/moonix_entitlements?${query.toString()}`,
      {
        headers: {
          apikey: supabase.serviceKey,
          Authorization: `Bearer ${supabase.serviceKey}`,
        },
      }
    );

    if (!response.ok) {
      return Response.json(
        { error: "Could not load premium status" },
        { status: 502 }
      );
    }

    const rows = await response.json() as Array<Record<string, unknown>>;

    return Response.json(
      rows[0] ?? {
        telegram_id: String(user.id),
        crown_level: 0,
        crown_expires_at: null,
        ad_pass_expires_at: null,
        energy_boost_expires_at: null,
      }
    );
  } catch {
    return Response.json(
      { error: "Could not load premium status" },
      { status: 502 }
    );
  }
}
