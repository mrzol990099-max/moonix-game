import { useCallback, useEffect, useState } from "react";

export function useAuroraBundle() {
  const [owned, setOwned] = useState(false);
  const [selected, setSelected] = useState(() => localStorage.getItem("moonix-nebula-equipped") === "yes");
  const initData = window.Telegram?.WebApp?.initData;
  const refresh = useCallback(async () => {
    if (!initData) return false;
    try {
      const r = await fetch("/api/pass", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ initData, action: "bundle" }) });
      if (!r.ok) return false;
      const data = await r.json() as { owned: boolean };
      setOwned(data.owned === true);
      return data.owned === true;
    } catch { return false; }
  }, [initData]);
  useEffect(() => { void refresh(); }, [refresh]);
  const equip = (value: boolean) => {
    setSelected(value);
    localStorage.setItem("moonix-nebula-equipped", value ? "yes" : "no");
  };
  return { owned, equipped: owned && selected, equip, refresh };
}

export function AuroraBundleCard({ bundle, ru }: { bundle: ReturnType<typeof useAuroraBundle>; ru: boolean }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function buy() {
    const app = window.Telegram?.WebApp;
    if (!app?.initData || !app.openInvoice) { setNotice(ru ? "Открой игру в Telegram" : "Open in Telegram"); return; }
    setBusy(true); setNotice("");
    try {
      const r = await fetch("/api/stars", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ initData: app.initData, product: "aurora_bundle" }), signal: AbortSignal.timeout(15000) });
      const data = await r.json() as { invoiceUrl?: string };
      if (!r.ok || !data.invoiceUrl) throw new Error(r.status === 503 ? "setup" : "invoice");
      app.openInvoice(data.invoiceUrl, async result => {
        if (result === "paid" || result === "pending") {
          setNotice(ru ? "Проверяем покупку…" : "Verifying purchase…");
          let confirmed = false;
          for (let i = 0; i < 10 && !confirmed; i++) {
            await new Promise(resolve => window.setTimeout(resolve, 1500));
            confirmed = await bundle.refresh();
          }
          if (confirmed) { bundle.equip(true); setNotice(ru ? "Набор открыт!" : "Bundle unlocked!"); }
          else setNotice(ru ? "Проверка ещё идёт. Открой вкладку позже." : "Still verifying. Reopen this tab later.");
        }
        setBusy(false);
      });
    } catch (error) {
      setBusy(false);
      setNotice(error instanceof Error && error.message === "setup" ? (ru ? "Владельцу игры нужно выполнить moonix-bundle.sql в Supabase." : "The owner must run moonix-bundle.sql in Supabase.") : (ru ? "Не удалось открыть оплату." : "Could not open payment."));
    }
  }
  return <section className="moon-pass-card bundle-card">
    <div className="moon-pass-top"><div className="bundle-emblem" aria-hidden="true">✧</div>
      <div><span className="moon-pass-kicker">MOONIX COLLECTION</span><h2>Stellar Bundle</h2></div></div>
    <p className="moon-pass-description">{ru ? "Постоянный скин Nebula и рамка профиля в рейтинге." : "Permanent Nebula coin skin and a profile frame in the leaderboard."}</p>
    <div className="moon-pass-benefits"><span>✧ Nebula</span><span>✧ {ru ? "Рамка профиля" : "Profile frame"}</span></div>
    <div className="moon-pass-price"><strong>⭐ 1</strong><span>{ru ? "Разовая покупка" : "One-time purchase"}</span></div>
    {bundle.owned ? <button className="moon-pass-buy" onClick={() => bundle.equip(!bundle.equipped)}>{bundle.equipped ? (ru ? "Снять скин" : "Unequip skin") : (ru ? "Надеть скин" : "Equip skin")}</button>
      : <button className="moon-pass-buy" disabled={busy} onClick={() => void buy()}>{busy ? (ru ? "Подожди…" : "Please wait…") : (ru ? "Купить набор · 1 ⭐" : "Buy bundle · 1 ⭐")}</button>}
    {notice && <small role="status">{notice}</small>}
  </section>;
}
