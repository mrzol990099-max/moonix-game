import { getSupabaseConfig, validateTelegramInitData } from "./_shared.js";

export async function POST(request: Request): Promise<Response> {
  if (request.method !== "POST") return Response.json({ error: "POST required" }, { status: 405 });
  const token = process.env.BOT_TOKEN;
  const db = getSupabaseConfig();
  if (!token || !db) return Response.json({ error: "Server not configured" }, { status: 503 });
  let body: { initData?: string; action?: string };
  try { body = await request.json() as typeof body; } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
  const user = typeof body?.initData === "string" ? validateTelegramInitData(body.initData, token) : null;
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const headers = { apikey: db.serviceKey, Authorization: `Bearer ${db.serviceKey}`, "Content-Type": "application/json" };
  try {
    if (body.action === "bundle") {
      const r = await fetch(`${db.url}/rest/v1/moonix_bundles?telegram_id=eq.${user.id}&select=telegram_id`, { headers });
      if (!r.ok) throw new Error("Bundle unavailable");
      return Response.json({ owned: (await r.json() as unknown[]).length > 0 });
    }
    if (body.action === "claim") {
      const r = await fetch(`${db.url}/rest/v1/rpc/claim_moonix_pass`, { method: "POST", headers, body: JSON.stringify({ p_telegram_id: String(user.id) }) });
      if (!r.ok) throw new Error("Claim failed");
      return Response.json({ balance: await r.json() });
    }
    if (body.action !== "status") return Response.json({ error: "Invalid action" }, { status: 400 });
    const r = await fetch(`${db.url}/rest/v1/moonix_pass?telegram_id=eq.${user.id}&select=expires_at,last_claim`, { headers });
    if (!r.ok) throw new Error("Status failed");
    const rows = await r.json() as Array<{ expires_at: string; last_claim: string | null }>;
    return Response.json(rows[0] ?? { expires_at: null, last_claim: null });
  } catch { return Response.json({ error: "Pass unavailable" }, { status: 502 }); }
}
