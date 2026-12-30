import { useCallback, useEffect, useState } from "react";

type PassStatus = { expires_at: string | null; last_claim: string | null };
export function useMoonPass() {
  const [status, setStatus] = useState<PassStatus>({ expires_at: null, last_claim: null });
  const initData = window.Telegram?.WebApp?.initData;
  const request = useCallback(async (action: "status" | "claim") => {
    if (!initData) throw new Error("Telegram required");
    const r = await fetch("/api/pass", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ initData, action }) });
    if (!r.ok) throw new Error("Pass unavailable");
    return await r.json() as PassStatus & { balance?: number | null };
  }, [initData]);
  const refresh = useCallback(async () => { try { setStatus(await request("status")); } catch { /* unavailable */ } }, [request]);
  useEffect(() => { void refresh(); const timer = window.setInterval(refresh, 60000); return () => window.clearInterval(timer); }, [refresh]);
  return { status, active: Boolean(status.expires_at && Date.parse(status.expires_at) > Date.now()), request, refresh };
}

export function MoonPassCard({ pass, ru, setBalance }: { pass: ReturnType<typeof useMoonPass>; ru: boolean; setBalance: (n: number) => void }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const claimed = pass.status.last_claim === new Date().toISOString().slice(0, 10);
  async function buy() {
    const app = window.Telegram?.WebApp;
    if (!app?.initData || !app.openInvoice) { setNotice(ru ? "Открой игру в Telegram" : "Open in Telegram"); return; }
    setBusy(true); setNotice("");
    try {
      const r = await fetch("/api/stars", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ product: "moon_pass", initData: app.initData }) });
      const data = await r.json() as { invoiceUrl?: string };
      if (!r.ok || !data.invoiceUrl) throw new Error();
      app.openInvoice(data.invoiceUrl, async result => {
        if (result === "paid" || result === "pending") {
          setNotice(ru ? "Проверяем оплату…" : "Verifying payment…");
          for (let i = 0; i < 8; i++) { await new Promise(resolve => window.setTimeout(resolve, 1500)); await pass.refresh(); }
          setNotice(ru ? "Статус обновлён. Проверь срок Pass." : "Status refreshed. Check your Pass expiry.");
        }
        setBusy(false);
      });
    } catch { setBusy(false); setNotice(ru ? "Не удалось открыть оплату" : "Could not open payment"); }
  }
  async function claim() {
    setBusy(true);
    try {
      const data = await pass.request("claim");
      if (typeof data.balance === "number") setBalance(data.balance);
      await pass.refresh();
      setNotice(data.balance == null ? (ru ? "Награда недоступна" : "Reward unavailable") : "+0.100 MOON");
    } catch { setNotice(ru ? "Не удалось получить награду" : "Could not claim reward"); }
    setBusy(false);
  }
  return <div className="mf-season-progress"><div><strong>MOONIX PASS</strong><span>99 ⭐ / 15 {ru ? "дней" : "days"}</span></div>
    <p>{ru ? "+10% за тап · ежедневный бонус · особая монета · без рекламы" : "+10% per tap · daily bonus · exclusive coin · no ads"}</p>
    {pass.active && <small>{ru ? "Активен до" : "Active until"} {new Date(pass.status.expires_at!).toLocaleString()}</small>}
    <button type="button" disabled={busy} onClick={() => void buy()}>{pass.active ? (ru ? "Продлить · 99 ⭐" : "Extend · 99 ⭐") : (ru ? "Купить · 99 ⭐" : "Buy · 99 ⭐")}</button>
    {pass.active && <button type="button" disabled={busy || claimed} onClick={() => void claim()}>{claimed ? (ru ? "Получено сегодня" : "Claimed today") : (ru ? "Забрать 0.100 MOON" : "Claim 0.100 MOON")}</button>}
    {notice && <small role="status">{notice}</small>}
  </div>;
}
