import { useCallback, useEffect, useRef, useState } from "react";

type Progress = { day: string; taps: number; total: number; claimed: string[]; skin: string };
const today = () => new Date().toISOString().slice(0, 10);
function readProgress(id: string): Progress {
  const fresh = { day: today(), taps: 0, total: 0, claimed: [], skin: "classic" };
  try {
    const p = JSON.parse(localStorage.getItem("moonix-features-" + id) || "null") as Progress | null;
    if (!p) return fresh;
    return { ...fresh, ...p, ...(p.day !== today() ? { day: today(), taps: 0, claimed: [] } : {}) };
  } catch { return fresh; }
}
export function useMoonixFeatures(id: string) {
  const [progress, setProgress] = useState(() => readProgress(id));
  const lastTap = useRef(0);
  const streak = useRef(0);
  const [combo, setCombo] = useState(0);
  useEffect(() => { localStorage.setItem("moonix-features-" + id, JSON.stringify(progress)); }, [id, progress]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (Date.now() - lastTap.current > 1200) setCombo(0);
      setProgress(p => p.day === today() ? p : { ...p, day: today(), taps: 0, claimed: [] });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);
  const tapFeature = useCallback(() => {
    const now = Date.now();
    streak.current = now - lastTap.current < 1200 ? streak.current + 1 : 1;
    lastTap.current = now;
    setCombo(streak.current);
    setProgress(p => ({ ...p, ...(p.day !== today() ? { day: today(), taps: 0, claimed: [] } : {}), taps: (p.day === today() ? p.taps : 0) + 1, total: p.total + 1 }));
    return streak.current % 10 === 0 ? 2 : 0;
  }, []);
  return { progress, setProgress, combo, tapFeature };
}
type Features = ReturnType<typeof useMoonixFeatures>;
export function MoonixFeatures({ features, evolution, name, points, rank, reward, ru }: {
  features: Features; evolution: number; name: string; points: number; rank: number; reward: (amount: number) => void; ru: boolean;
}) {
  const { progress: p, setProgress } = features;
  const tasks = [
    { id: "tap50", title: ru ? "Сделай 50 тапов" : "Tap 50 times", value: p.taps, goal: 50, reward: 20 },
    { id: "tap250", title: ru ? "Сделай 250 тапов" : "Tap 250 times", value: p.taps, goal: 250, reward: 50 },
    { id: "evo", title: ru ? "Открой вторую эволюцию" : "Unlock evolution 2", value: evolution, goal: 2, reward: 30 },
  ];
  const achievements = [
    [ru ? "Первый шаг" : "First steps", p.total >= 1],
    [ru ? "Тысяча тапов" : "Thousand taps", p.total >= 1000],
    [ru ? "Эволюция IV" : "Evolution IV", evolution >= 4],
  ] as const;
  const skins = [
    ["classic", ru ? "Классика" : "Classic", 0],
    ["ice", ru ? "Лёд" : "Ice", 50],
    ["sunset", ru ? "Закат" : "Sunset", 250],
  ] as const;
  async function shareCard() {
    const canvas = document.createElement("canvas");
    canvas.width = 720; canvas.height = 960;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const bg = ctx.createLinearGradient(0, 0, 720, 960);
    bg.addColorStop(0, "#161047"); bg.addColorStop(1, "#090914");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 720, 960);
    ctx.textAlign = "center"; ctx.fillStyle = "#c4adff";
    ctx.font = "bold 56px sans-serif"; ctx.fillText("MOONIX", 360, 110);
    ctx.beginPath(); ctx.arc(360, 350, 125, 0, Math.PI * 2); ctx.fillStyle = "#7955de"; ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "bold 100px sans-serif"; ctx.fillText("M", 360, 385);
    ctx.font = "bold 36px sans-serif"; ctx.fillText(name.slice(0, 24), 360, 555);
    ctx.font = "bold 44px sans-serif"; ctx.fillText((points / 1000).toFixed(3) + " MOON", 360, 640);
    ctx.font = "28px sans-serif"; ctx.fillText("EVOLUTION " + evolution + "  ·  RANK #" + rank, 360, 720);
    ctx.fillStyle = "#c4adff"; ctx.fillText("MOONIX UNIVERSE", 360, 880);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
    if (!blob) return;
    const file = new File([blob], "moonix-card.png", { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch { return; }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = file.name; a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <div className="moonix-features">
    <h3>{ru ? "Ежедневные задания" : "Daily missions"}</h3>
    {tasks.map(t => {
      const claimed = p.claimed.includes(t.id);
      return <div className="mf-row" key={t.id}><div><strong>{t.title}</strong><small>{Math.min(t.value, t.goal)} / {t.goal} · +{(t.reward / 1000).toFixed(3)} MOON</small></div>
        <button disabled={claimed || t.value < t.goal} onClick={() => {
          if (claimed || t.value < t.goal) return;
          setProgress(old => ({ ...old, claimed: [...old.claimed, t.id] })); reward(t.reward);
        }}>{claimed ? (ru ? "Готово" : "Claimed") : (ru ? "Забрать" : "Claim")}</button></div>;
    })}
    <h3>{ru ? "Достижения" : "Achievements"}</h3>
    {achievements.map(([title, unlocked]) => <div className="mf-row" key={title}><strong>{unlocked ? "🏆" : "🔒"} {title}</strong><small>{unlocked ? (ru ? "Открыто" : "Unlocked") : (ru ? "Закрыто" : "Locked")}</small></div>)}
    <h3>{ru ? "Коллекция эффектов" : "Skin collection"}</h3>
    {skins.map(([key, title, goal]) => <div className="mf-row" key={key}><strong>{title}</strong><button disabled={p.total < goal || p.skin === key} onClick={() => setProgress(old => ({ ...old, skin: key }))}>{p.skin === key ? (ru ? "Выбрано" : "Equipped") : p.total < goal ? goal + " taps" : (ru ? "Выбрать" : "Equip")}</button></div>)}
    <button className="mf-share" onClick={() => void shareCard()}>{ru ? "Поделиться карточкой игрока" : "Share player card"}</button>
  </div>;
}

export function WeeklyRank({ ru }: { ru: boolean }) {
  const [rows, setRows] = useState<Array<{ name: string; score: number }>>([]);
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    const initData = window.Telegram?.WebApp?.initData;
    if (!initData) return;
    let active = true;
    const refresh = async () => {
      try {
        const r = await fetch("/api/players", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "weekly", initData }) });
        if (!r.ok) { if (active) setAvailable(false); return; }
        const data = await r.json() as Array<{ name: string; score: number }>;
        if (active) { setRows(data); setAvailable(true); }
      } catch { if (active) setAvailable(false); }
    };
    void refresh(); const timer = window.setInterval(refresh, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  return <div className="moonix-features"><h3>{ru ? "Недельный сезон" : "Weekly season"}</h3>
    {!available && <small>{ru ? "Сезон пока недоступен" : "Season unavailable for now"}</small>}
    {rows.map((row, i) => <div className="mf-row" key={i}><strong>#{i + 1} {row.name}</strong><small>{(row.score / 1000).toFixed(3)} MOON</small></div>)}
  </div>;
}
