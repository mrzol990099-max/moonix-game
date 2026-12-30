import { useCallback, useEffect, useState } from "react";
import "./moon-pass.css";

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
      setNotice(ru ? "Открываем оплату…" : "Opening payment…");
      const r = await fetch("/api/stars", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ product: "moon_pass", initData: app.initData }), signal: AbortSignal.timeout(15000) });
      const data = await r.json() as { invoiceUrl?: string; error?: string };
      if (!r.ok || !data.invoiceUrl) throw new Error(r.status === 503 ? "setup" : "invoice");
      app.openInvoice(data.invoiceUrl, async result => {
        if (result === "paid" || result === "pending") {
          setNotice(ru ? "Проверяем оплату…" : "Verifying payment…");
          for (let i = 0; i < 8; i++) { await new Promise(resolve => window.setTimeout(resolve, 1500)); await pass.refresh(); }
          setNotice(ru ? "Статус обновлён. Проверь срок Pass." : "Status refreshed. Check your Pass expiry.");
        }
        setBusy(false);
      });
    } catch (error) {
      setBusy(false);
      setNotice(error instanceof Error && error.message === "setup"
        ? (ru ? "Pass ещё настраивается в базе данных." : "Pass database setup is pending.")
        : (ru ? "Оплата не открылась. Попробуй ещё раз." : "Could not open payment. Please try again."));
    }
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
  const benefits = ru ? ["Бонус к каждому тапу", "Ежедневная награда", "Особая монета", "Без рекламы", "Доп. награда сезона"] : ["Tap bonus", "Daily reward", "Exclusive coin", "No ads", "Extra season reward"];
  return <section className="moon-pass-card">
    <div className="moon-pass-top"><div className="moon-pass-emblem" aria-hidden="true">♛</div>
      <div><span className="moon-pass-kicker">MOONIX PREMIUM</span><h2>Moonix Pass</h2></div></div>
    <p className="moon-pass-description">{ru ? "Открой премиум-преимущества на 15 дней." : "Unlock premium benefits for 15 days."}</p>
    <div className="moon-pass-benefits">{benefits.map(item => <span key={item}><i>✦</i>{item}</span>)}</div>
    <div className="moon-pass-price"><strong>⭐ 99</strong><span>{ru ? "15 дней · разовая покупка" : "15 days · one-time purchase"}</span></div>
    {pass.active && <small>{ru ? "Активен до" : "Active until"} {new Date(pass.status.expires_at!).toLocaleString()}</small>}
    <button className="moon-pass-buy" type="button" disabled={busy} onClick={() => void buy()}>{busy ? (ru ? "Подожди…" : "Please wait…") : pass.active ? (ru ? "Продлить Pass" : "Extend Pass") : (ru ? "Купить Pass" : "Buy Pass")}</button>
    {pass.active && <button type="button" disabled={busy || claimed} onClick={() => void claim()}>{claimed ? (ru ? "Получено сегодня" : "Claimed today") : (ru ? "Забрать 0.100 MOON" : "Claim 0.100 MOON")}</button>}
    {notice && <small role="status">{notice}</small>}
  </section>;
}
