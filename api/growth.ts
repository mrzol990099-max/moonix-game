import { getSupabaseConfig, validateTelegramInitData } from "./_shared.js";

type Request = { method?: string; body?: unknown };
type Response = { status: (code: number) => Response; json: (body: unknown) => void };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idPattern = /^\d{1,20}$/;
const rewardKey = /^(invite:(welcome|\d{1,20})|season:\d{4}-\d{2}-\d{2}:(100|500|1500))$/;
function httpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 1000) return null;
  try { const u = new URL(value); return u.protocol === "https:" && !u.username && !u.password ? u.href : null; }
  catch { return null; }
}

export default async function handler(req: Request, res: Response) {
  if (req.method !== "POST") { res.status(405).json({ error: "Method not allowed" }); return; }
  const config = getSupabaseConfig();
  if (!config) { res.status(503).json({ error: "Database not configured" }); return; }
  try {
    const b = (typeof req.body === "string" ? JSON.parse(req.body) : req.body) as Record<string, unknown>;
    const token = process.env.BOT_TOKEN;
    const user = token && typeof b?.initData === "string" ? validateTelegramInitData(b.initData, token) : null;
    if (!user) { res.status(401).json({ error: "Telegram authentication required" }); return; }
    const id = String(user.id);
    const admin = (process.env.MOONIX_ADMIN_IDS || "").split(/[\s,]+/).filter(Boolean).includes(id);
    const headers = { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": "application/json" };
    const db = async (path: string, method = "GET", body?: unknown, extra?: Record<string, string>) => {
      const r = await fetch(`${config.url}/rest/v1/${path}`, { method, headers: { ...headers, ...extra },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(`Database ${r.status}`);
      const text = await r.text();
      return text ? JSON.parse(text) as unknown : null;
    };
    const rpc = (name: string, args: unknown) => db(`rpc/${name}`, "POST", args);
    if (b.action === "tick") {
      if (typeof b.session !== "string" || !uuid.test(b.session) || !Number.isSafeInteger(b.taps) || Number(b.taps) < 0 || Number(b.taps) > 240) {
        res.status(400).json({ error: "Invalid session" }); return;
      }
      const signedStart = new URLSearchParams(String(b.initData)).get("start_param");
      const ref = signedStart?.startsWith("ref_") ? signedStart.slice(4) : typeof b.ref === "string" ? b.ref : "";
      const state = await rpc("moonix_growth_tick", { p_id: id, p_session: b.session, p_ref: idPattern.test(ref) ? ref : null, p_taps: b.taps });
      const now = new Date().toISOString();
      const sponsors = await db(`moonix_sponsors?select=id,name,description,url,image_url,slots&active=eq.true&starts_at=lte.${encodeURIComponent(now)}&or=(ends_at.is.null,ends_at.gt.${encodeURIComponent(now)})&order=created_at.desc&limit=10`);
      res.status(200).json({ state, sponsors, admin }); return;
    }
    if (b.action === "event") {
      if (typeof b.session !== "string" || !uuid.test(b.session) || typeof b.subject !== "string" || b.subject.length > 80 ||
        !["ad_view", "sponsor_view", "sponsor_click"].includes(String(b.kind))) { res.status(400).json({ error: "Invalid event" }); return; }
      const ok = await rpc("moonix_growth_event", { p_id: id, p_session: b.session, p_kind: b.kind, p_subject: b.subject });
      res.status(200).json({ ok }); return;
    }
    if (b.action === "claim" || b.action === "ack") {
      if (typeof b.key !== "string" || !rewardKey.test(b.key) || typeof b.request !== "string" || !uuid.test(b.request)) {
        res.status(400).json({ error: "Invalid reward" }); return;
      }
      const result = await rpc(b.action === "claim" ? "moonix_growth_claim" : "moonix_growth_ack", { p_id: id, p_key: b.key, p_request: b.request });
      res.status(200).json(b.action === "claim" ? { amount: result } : { ok: result }); return;
    }
    if (!admin) { res.status(403).json({ error: "Admin access required" }); return; }
    if (b.action === "overview") { res.status(200).json(await rpc("moonix_growth_overview", {})); return; }
    if (b.action === "sponsors") { res.status(200).json(await db("moonix_sponsors?select=*&order=created_at.desc&limit=50")); return; }
    if (b.action === "saveSponsor") {
      const name = typeof b.name === "string" ? b.name.trim() : "";
      const description = typeof b.description === "string" ? b.description.trim() : "";
      const url = httpsUrl(b.url);
      const image = b.image ? httpsUrl(b.image) : null;
      const slots = Array.isArray(b.slots) ? [...new Set(b.slots.filter((s): s is string => s === "home" || s === "earn"))] : [];
      const start = typeof b.start === "string" && b.start ? new Date(b.start) : new Date();
      const end = typeof b.end === "string" && b.end ? new Date(b.end) : null;
      if (!name || name.length > 80 || description.length > 160 || !url || (b.image && !image) || !slots.length ||
        !Number.isFinite(start.getTime()) || (end && (!Number.isFinite(end.getTime()) || end <= start))) {
        res.status(400).json({ error: "Invalid sponsor details" }); return;
      }
      await db("moonix_sponsors", "POST", { name, description, url, image_url: image, slots, active: true, starts_at: start.toISOString(), ends_at: end?.toISOString() ?? null });
      res.status(200).json({ ok: true }); return;
    }
    if (b.action === "toggleSponsor") {
      if (typeof b.id !== "string" || !uuid.test(b.id) || typeof b.active !== "boolean") { res.status(400).json({ error: "Invalid sponsor" }); return; }
      await db(`moonix_sponsors?id=eq.${b.id}`, "PATCH", { active: b.active });
      res.status(200).json({ ok: true }); return;
    }
    res.status(400).json({ error: "Unknown action" });
  } catch (e) {
    console.error("Growth API failed", e instanceof Error ? e.message : "unknown");
    res.status(503).json({ error: "Growth service unavailable" });
  }
}
