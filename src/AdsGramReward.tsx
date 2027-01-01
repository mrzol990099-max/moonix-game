import { useEffect, useRef, useState } from "react";

type Controller = { show: () => Promise<{ done: boolean }> };
type AdsGramWindow = Window & { Adsgram?: { init: (options: { blockId: string }) => Controller } };
let sdkPromise: Promise<void> | undefined;
function loadSdk(): Promise<void> {
  if ((window as AdsGramWindow).Adsgram) return Promise.resolve();
  if (!sdkPromise) sdkPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://sad.adsgram.ai/js/sad.min.js";
    script.onload = () => resolve();
    script.onerror = () => { script.remove(); reject(new Error("SDK unavailable")); };
    document.head.appendChild(script);
  }).catch(error => { sdkPromise = undefined; throw error; });
  return sdkPromise;
}

export function AdsGramReward({ playerId, ru, reward }: { playerId: string; ru: boolean; reward: (amount: number) => void }) {
  const blockId = import.meta.env.VITE_ADSGRAM_BLOCK_ID as string | undefined;
  const controller = useRef<Controller | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!blockId) return;
    let active = true;
    void loadSdk().then(() => {
      const sdk = (window as AdsGramWindow).Adsgram;
      if (active && sdk) { controller.current = sdk.init({ blockId }); setReady(true); }
    }).catch(() => { if (active) setMessage(ru ? "Реклама недоступна" : "Ads unavailable"); });
    return () => { active = false; controller.current = null; };
  }, [blockId, ru]);
  if (!blockId) return null;
  async function show() {
    if (!controller.current || busy) return;
    const key = "moonix-adsgram-" + playerId;
    const day = new Date().toISOString().slice(0, 10);
    let count = 0;
    try { const saved = JSON.parse(localStorage.getItem(key) || "null"); if (saved?.day === day) count = Number(saved.count) || 0; } catch { /* No local record. */ }
    if (count >= 3) { setMessage(ru ? "Лимит на сегодня" : "Daily limit reached"); return; }
    setBusy(true); setMessage("");
    try {
      const result = await controller.current.show();
      if (result.done) {
        localStorage.setItem(key, JSON.stringify({ day, count: count + 1 }));
        reward(100); setMessage("+0.100 MOON");
      }
    } catch { setMessage(ru ? "Видео не завершено или недоступно" : "Video skipped or unavailable"); }
    setBusy(false);
  }
  return <section className="sponsor-live"><span><small>AdsGram</small><strong>{ru ? "Видео за 0.100 MOON" : "Video for 0.100 MOON"}</strong>
    {message && <small role="status">{message}</small>}</span>
    <button className="sponsor-copy" disabled={!ready || busy} onClick={() => void show()}>{ru ? "Смотреть" : "Watch"}</button>
  </section>;
}
