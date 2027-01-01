import { getSupabaseConfig, validateTelegramInitData } from "./_shared.js";

type Request = { method?: string; body?: unknown; query?: Record<string, string | string[] | undefined> };
type Response = { status: (code: number) => Response; json: (body: unknown) => void };

export default async function handler(req: Request, res: Response) {
  const config = getSupabaseConfig();
  if (!config) { res.status(503).json({ error: "Database not configured" }); return; }
  const headers = { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": "application/json" };
  try {
    if (req.method !== "POST") { res.status(405).json({ error: "Method not allowed" }); return; }
    const body = (typeof req.body === "string" ? JSON.parse(req.body) : req.body) as { initData?: string; action?: string; player?: Record<string, unknown> };
    const token = process.env.BOT_TOKEN;
    const user = token && body?.initData ? validateTelegramInitData(body.initData, token) : null;
    if (!user) { res.status(401).json({ error: "Telegram authentication required" }); return; }
    const id = String(user.id);
    if (body.action === "weekly") {
      const r = await fetch(`${config.url}/rest/v1/rpc/get_moonix_weekly`, { method: "POST", headers, body: "{}" });
      if (!r.ok) throw new Error(`Weekly leaderboard error ${r.status}`);
      res.status(200).json(await r.json()); return;
    }
    if (body.action === "leaderboard") {
      const r = await fetch(`${config.url}/rest/v1/players?select=telegram_id,username,points,evolution&order=points.desc&limit=50`, { headers });
      if (!r.ok) throw new Error(`Leaderboard database error ${r.status}`);
      const rows = await r.json() as Array<{ telegram_id: string; username: string; points: number; evolution: number }>;
      const passIds = rows.map(row => String(row.telegram_id)).filter(value => /^\d+$/.test(value));
      const passOwners = new Set<string>();
      if (passIds.length) {
        try {
          const badges = await fetch(`${config.url}/rest/v1/moonix_pass?select=telegram_id&telegram_id=in.(${passIds.join(",")})`, { headers });
          if (badges.ok) for (const row of await badges.json() as Array<{ telegram_id: string }>) passOwners.add(String(row.telegram_id));
        } catch { /* Keep ranking available if badges cannot be loaded. */ }
      }
      const bundleOwners = new Set<string>();
      if (passIds.length) {
        try {
          const bundles = await fetch(`${config.url}/rest/v1/moonix_bundles?select=telegram_id&telegram_id=in.(${passIds.join(",")})`, { headers });
          if (bundles.ok) for (const row of await bundles.json() as Array<{ telegram_id: string }>) bundleOwners.add(String(row.telegram_id));
        } catch { /* Ranking remains available. */ }
      }
      const equipped = new Map<string, string>();
      if (passIds.length) {
        try {
          const r = await fetch(`${config.url}/rest/v1/moonix_coin_equipment?select=telegram_id,equipped_coin&telegram_id=in.(${passIds.join(",")})`, { headers });
          if (r.ok) for (const row of await r.json() as Array<{ telegram_id: string; equipped_coin: string }>) equipped.set(String(row.telegram_id), row.equipped_coin);
        } catch { /* Default to classic when equipment is unavailable. */ }
      }
      res.status(200).json(rows.map(row => ({ equippedCoin: equipped.get(String(row.telegram_id)) ?? "classic", bundleBadge: bundleOwners.has(String(row.telegram_id)), name: row.username || "Player", points: Number(row.points) || 0, evolution: Math.max(1, Number(row.evolution) || 1), isUser: String(row.telegram_id) === id, passBadge: passOwners.has(String(row.telegram_id)) })));
      return;
    }
    if (body.action === "load") {
      const r = await fetch(`${config.url}/rest/v1/players?telegram_id=eq.${id}&select=*`, { headers });
      if (!r.ok) throw new Error(`Player read error ${r.status}`);
      res.status(200).json(await r.json()); return;
    }
    if (body.action !== "save" || !body.player) { res.status(400).json({ error: "Invalid action" }); return; }
    const p = body.player;
    const row: Record<string, unknown> = { telegram_id: id, username: user.username ? `@${user.username}` : user.first_name || `Player #${id}`, updated_at: new Date().toISOString() };
    for (const key of ["points", "energy", "max_energy", "tap_level", "energy_level", "evolution", "auto_click_level"]) {
      if (p[key] === undefined) continue;
      const n = p[key];
      if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0) { res.status(400).json({ error: "Invalid player data" }); return; }
      row[key] = n;
    }
    const r = await fetch(`${config.url}/rest/v1/players?on_conflict=telegram_id`, {
      method: "POST", headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(row)
    });
    if (!r.ok) throw new Error(`Player write error ${r.status}`);
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error("Player API error", e instanceof Error ? e.message : "unknown");
    res.status(502).json({ error: "Database request failed" });
  }
}
