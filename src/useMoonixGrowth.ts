import { useCallback, useEffect, useRef, useState } from "react";

type Reward = { key: string; amount: number };
export type Sponsor = { id: string; name: string; description: string; url: string; image_url: string | null; slots: string[]; active?: boolean };
type GrowthState = { accepted: boolean; week: string; taps: number; theme: number; invites: number; seasonClaims: string[]; rewards: Reward[] };
type Snapshot = { state: GrowthState; sponsors: Sponsor[]; admin: boolean };
type Receipt = { request: string; applied: boolean; appliedAt?: number };
type Receipts = Record<string, Receipt>;
type EventKind = "ad_view" | "sponsor_view" | "sponsor_click";

function receipts(id: string): Receipts {
  try { return JSON.parse(localStorage.getItem("moonix-growth-receipts-" + id) || "{}"); } catch { return {}; }
}
function storeReceipts(id: string, value: Receipts) {
  localStorage.setItem("moonix-growth-receipts-" + id, JSON.stringify(value));
}
function currentWeek() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
}
function readPendingTaps(id: string) {
  try {
    const saved = JSON.parse(localStorage.getItem("moonix-growth-taps-" + id) || "null") as { week: string; taps: number } | null;
    return saved?.week === currentWeek() && Number.isSafeInteger(saved.taps) ? Math.max(0, Math.min(10000, saved.taps)) : 0;
  } catch { return 0; }
}
async function api(action: string, data: Record<string, unknown> = {}, keepalive = false) {
  const initData = window.Telegram?.WebApp?.initData;
  if (!initData) throw new Error("Telegram required");
  const r = await fetch("/api/growth", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...data, action, initData }), keepalive });
  if (!r.ok) throw new Error("Growth unavailable");
  return r.json();
}

// Acknowledge only after the existing cloud save has succeeded.
export async function ackGrowthReceipts(id: string, savedBefore: number) {
  const saved = receipts(id);
  for (const [key, receipt] of Object.entries(saved)) {
    if (!receipt.applied || !receipt.appliedAt || receipt.appliedAt > savedBefore) continue;
    try {
      const result = await api("ack", { key, request: receipt.request });
      if (result.ok) {
        const current = receipts(id);
        if (current[key]?.request === receipt.request) { delete current[key]; storeReceipts(id, current); }
      }
    } catch { /* Retry after the next cloud save. */ }
  }
}

export function useMoonixGrowth(id: string, cloudReady: boolean) {
  const [session] = useState(() => crypto.randomUUID());
  const [initialTaps] = useState(() => readPendingTaps(id));
  const pendingTaps = useRef(initialTaps);
  const tapWeek = useRef(currentWeek());
  const ticking = useRef(false);
  const sessionReady = useRef(false);
  const claiming = useRef(new Set<string>());
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [claimed, setClaimed] = useState<string[]>([]);
  const persistTaps = useCallback(() => {
    try { localStorage.setItem("moonix-growth-taps-" + id, JSON.stringify({ week: tapWeek.current, taps: pendingTaps.current })); } catch { /* Storage may be unavailable. */ }
  }, [id]);
  const tick = useCallback(async () => {
    if (ticking.current || !window.Telegram?.WebApp?.initData) return;
    ticking.current = true;
    if (tapWeek.current !== currentWeek()) { tapWeek.current = currentWeek(); pendingTaps.current = 0; }
    const taps = Math.min(240, pendingTaps.current);
    try {
      const ref = new URLSearchParams(window.location.search).get("ref");
      const result = await api("tick", { session, taps, ref }) as Snapshot;
      if (result.state.accepted) { pendingTaps.current = Math.max(0, pendingTaps.current - taps); persistTaps(); }
      sessionReady.current = true;
      setSnapshot(result); setFailed(false);
    } catch { setFailed(true); }
    finally { ticking.current = false; }
  }, [session, persistTaps]);
  useEffect(() => {
    void tick();
    const timer = window.setInterval(() => { if (!document.hidden) void tick(); }, 60000);
    const visible = () => { if (!document.hidden) void tick(); else persistTaps(); };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("pagehide", persistTaps);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", visible); window.removeEventListener("pagehide", persistTaps); persistTaps(); };
  }, [tick, persistTaps]);
  const tap = useCallback(() => {
    if (tapWeek.current !== currentWeek()) { tapWeek.current = currentWeek(); pendingTaps.current = 0; }
    pendingTaps.current = Math.min(10000, pendingTaps.current + 1);
  }, []);
  const event = useCallback((kind: EventKind, subject: string) => {
    if (sessionReady.current) void api("event", { session, kind, subject }, true).catch(() => {});
  }, [session]);
  const claim = async (key: string, reward: (amount: number) => void) => {
    if (!cloudReady || claiming.current.has(key)) return;
    const saved = receipts(id);
    if (saved[key]?.applied) { setMessage("already"); return; }
    const request = saved[key]?.request || crypto.randomUUID();
    saved[key] = { request, applied: false }; storeReceipts(id, saved);
    claiming.current.add(key); setMessage("");
    try {
      const result = await api("claim", { key, request }) as { amount: number };
      if (!result.amount) { setMessage("already"); await tick(); return; }
      const current = receipts(id);
      if (current[key]?.applied) return;
      current[key] = { request, applied: true, appliedAt: Date.now() }; storeReceipts(id, current);
      reward(result.amount); setClaimed(old => [...old, key]); setMessage("claimed");
    } catch { setMessage("error"); }
    finally { claiming.current.delete(key); }
  };
  return { snapshot, failed, message, claimed, cloudReady, tick, tap, event, claim };
}
export type Growth = ReturnType<typeof useMoonixGrowth>;


export { api as growthApi };
