import { useCallback, useEffect, useState } from "react";
import "./moon-pass.css";

type CoinSkin = "classic" | "aurora" | "nebula";
type PassStatus = { expires_at: string | null; last_claim: string | null; equipped_coin?: CoinSkin };
export function useMoonPass() {
  const [status, setStatus] = useState<PassStatus>({ expires_at: null, last_claim: null });
  const equippedCoin = status.equipped_coin ?? "classic";
  const skinEnabled = equippedCoin === "aurora";
  const equipCoin = async (coin: CoinSkin) => {
    const initData = window.Telegram?.WebApp?.initData;
    if (!initData) return false;
    try {
      const r = await fetch("/api/pass", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ initData, action: "equip", coin }) });
      if (!r.ok) return false;
      setStatus(old => ({ ...old, equipped_coin: coin }));
      return true;
    } catch { return false; }
  };
  const equipSkin = (enabled: boolean) => { void equipCoin(enabled ? "aurora" : "classic").then(ok => { if (!ok) window.alert("Could not equip skin / Не удалось сменить скин"); }); };
  const initData = window.Telegram?.WebApp?.initData;
  const request = useCallback(async (action: "status" | "claim") => {
    if (!initData) throw new Error("Telegram required");
    const r = await fetch("/api/pass", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ initData, action }) });
    if (!r.ok) throw new Error("Pass unavailable");
    return await r.json() as PassStatus & { balance?: number | null };
  }, [initData]);
  const refresh = useCallback(async () => { try { setStatus(await request("status")); } catch { /* unavailable */ } }, [request]);
  useEffect(() => { void refresh(); const timer = window.setInterval(refresh, 60000); return () => window.clearInterval(timer); }, [refresh]);
  return { status, active: Boolean(status.expires_at && Date.parse(status.expires_at) > Date.now()), request, refresh, skinEnabled, equipSkin, equippedCoin, equipCoin };
}

export function MoonPassCard({ pass, ru, setBalance }: { pass: ReturnType<typeof useMoonPass>; ru: boolean; setBalance: (n: number) => void }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [celebrate, setCelebrate] = useState(false);
  useEffect(() => { if (!pass.active) return; setCelebrate(true); const timer = window.setTimeout(() => setCelebrate(false), 3000); return () => window.clearTimeout(timer); }, [pass.active]);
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
      setNotice(data.balance == null ? (ru ? "Награда недоступна" : "Reward unavailable") : "");
    } catch { setNotice(ru ? "Не удалось получить награду" : "Could not claim reward"); }
    setBusy(false);
  }
  const benefits = ru ? ["Бонус к каждому тапу", "Ежедневная награда", "Особая монета", "Золотой ник", "Доп. награда сезона"] : ["Tap bonus", "Daily reward", "Exclusive coin", "Gold player name", "Extra season reward"];
  return <section className={`moon-pass-card${pass.active ? " is-active" : ""}${celebrate ? " pass-celebrate" : ""}`}>
    <div className="moon-pass-top"><div className="moon-pass-emblem" aria-hidden="true">♛</div>
      <div><span className="moon-pass-kicker">MOONIX PREMIUM</span><h2>Moonix Pass</h2></div></div>
    <p className="moon-pass-description">{ru ? "Открой премиум-преимущества на 15 дней." : "Unlock premium benefits for 15 days."}</p>
    <div className="moon-pass-benefits">{benefits.map(item => <span key={item}><i>✦</i>{item}</span>)}</div>
    <div className="moon-pass-price"><strong>⭐ 1</strong><span>{ru ? "15 дней · разовая покупка" : "15 days · one-time purchase"}</span></div>
    {pass.active && <div className="pass-active-panel"><span className="pass-active-label">✦ {ru ? "PASS АКТИВЕН" : "PASS ACTIVE"}</span>
      <small>{ru ? "До" : "Until"} {new Date(pass.status.expires_at!).toLocaleDateString(ru ? "ru-RU" : "en-US")}</small></div>}
    {pass.status.expires_at && <div className="pass-skin-row"><span className="pass-skin-preview" aria-hidden="true">M</span><div><strong>Moonix Aurora</strong><small>{ru ? "Открытый скин" : "Unlocked skin"}</small></div>
      <button type="button" className="pass-equip" onClick={() => pass.equipSkin(!pass.skinEnabled)}>{pass.skinEnabled ? (ru ? "Снять" : "Unequip") : (ru ? "Надеть" : "Equip")}</button></div>}
    <button className="moon-pass-buy" type="button" disabled={busy} onClick={() => void buy()}>{busy ? (ru ? "Подожди…" : "Please wait…") : pass.active ? (ru ? "Продлить Pass" : "Extend Pass") : (ru ? "Купить Pass" : "Buy Pass")}</button>
    {pass.active && <button type="button" disabled={busy || claimed} onClick={() => void claim()}>{claimed ? (ru ? "✓ Награда получена" : "✓ Reward claimed") : (ru ? "Забрать 0.100 MOON" : "Claim 0.100 MOON")}</button>}
    {notice && <small role="status">{notice}</small>}
  </section>;
}
