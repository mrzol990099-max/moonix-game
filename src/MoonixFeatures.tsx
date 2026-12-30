import { useCallback, useEffect, useRef, useState } from "react";

type Progress = { day: string; taps: number; total: number; claimed: string[]; skin: string;
  dailyBestCombo?: number; week?: string; weekTaps?: number; seasonClaims?: string[]; achievementClaims?: string[];
  loginDay?: string; loginStreak?: number; loginClaimDay?: string;
};
const today = () => new Date().toISOString().slice(0, 10);
function weekKey() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
}
function refreshProgress(p: Progress): Progress {
  const day = today();
  const week = weekKey();
  const yesterday = new Date(Date.parse(day) - 86400000).toISOString().slice(0, 10);
  return { ...p,
    ...(p.day !== day ? { day, taps: 0, claimed: [], dailyBestCombo: 0 } : {}),
    ...(p.week !== week ? { week, weekTaps: 0, seasonClaims: [] } : {}),
    ...(p.loginDay !== day ? { loginDay: day, loginStreak: p.loginDay === yesterday ? (p.loginStreak || 0) + 1 : 1 } : {})
  };
}
function readProgress(id: string): Progress {
  const fresh = { day: today(), taps: 0, total: 0, claimed: [], skin: "classic" };
  try {
    const p = JSON.parse(localStorage.getItem("moonix-features-" + id) || "null") as Progress | null;
    return refreshProgress(p ? { ...fresh, ...p } : fresh);
  } catch { return refreshProgress(fresh); }
}
function comboWindow(streak: number) {
  return streak >= 100 ? 500 : streak >= 50 ? 700 : streak >= 25 ? 900 : 1200;
}
const comboRewards: Record<number, number> = { 10: 2, 25: 5, 50: 10, 100: 25 };
export function useMoonixFeatures(id: string) {
  const [progress, setProgress] = useState(() => readProgress(id));
  const lastTap = useRef(0);
  const streak = useRef(0);
  const comboTimer = useRef<number | null>(null);
  const [combo, setCombo] = useState(0);
  const [challenge, setChallenge] = useState<{ ends: number; taps: number } | null>(null);
  useEffect(() => { localStorage.setItem("moonix-features-" + id, JSON.stringify(progress)); }, [id, progress]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setChallenge(c => c && c.ends < Date.now() && c.taps < 30 ? null : c && c.taps < 30 ? { ...c } : c);
      setProgress(p => p.day === today() && p.week === weekKey() ? p : refreshProgress(p));
    }, 1000);
    return () => { window.clearInterval(timer); if (comboTimer.current !== null) window.clearTimeout(comboTimer.current); };
  }, []);
  const tapFeature = useCallback(() => {
    const now = Date.now();
    streak.current = now - lastTap.current < comboWindow(streak.current) ? streak.current + 1 : 1;
    lastTap.current = now;
    setCombo(streak.current);
    if (comboTimer.current !== null) window.clearTimeout(comboTimer.current);
    comboTimer.current = window.setTimeout(() => { streak.current = 0; setCombo(0); }, comboWindow(streak.current));
    setChallenge(c => c && c.ends >= now ? { ...c, taps: Math.min(30, c.taps + 1) } : c);
    setProgress(previous => {
      const p = refreshProgress(previous);
      return { ...p, taps: p.taps + 1, total: p.total + 1, weekTaps: (p.weekTaps || 0) + 1, dailyBestCombo: Math.max(p.dailyBestCombo || 0, streak.current) };
    });
    return comboRewards[streak.current] || 0;
  }, []);
  return { progress, setProgress, combo, tapFeature, challenge, setChallenge };
}
type Features = ReturnType<typeof useMoonixFeatures>;
export function MoonixFeatures({ features, evolution, name, points, rank, reward, ru }: {
  features: Features; evolution: number; name: string; points: number; rank: number; reward: (amount: number) => void; ru: boolean;
}) {
  const { progress: p, setProgress } = features;
  const tasks = [
    { id: "tap50", title: ru ? "Сделай 50 тапов" : "Tap 50 times", value: p.taps, goal: 50, reward: 20 },
    { id: "tap250", title: ru ? "Сделай 250 тапов" : "Tap 250 times", value: p.taps, goal: 250, reward: 50 },
    { id: "combo10", title: ru ? "Собери комбо ×10" : "Reach a ×10 combo", value: p.dailyBestCombo || 0, goal: 10, reward: 30 },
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
    ["violet", ru ? "Неон" : "Neon", 1000],
    ["solar", ru ? "Солнце" : "Solar", 5000],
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
    <details><summary>{ru ? "Как играть" : "How to play"}</summary><p>{ru ? "Нажимай на монету, улучшай тап и автокликер. Быстрые серии дают бонус. Забирай награды здесь." : "Tap the coin, upgrade taps and the auto miner. Fast streaks earn a bonus. Claim rewards here."}</p></details>
    <h3>{ru ? "Тап-спринт" : "Tap sprint"}</h3>
    <div className="mf-row earn-task-card"><div><strong>{ru ? "30 тапов за 20 секунд" : "30 taps in 20 seconds"}</strong>
      <small>{features.challenge ? features.challenge.taps + " / 30 · " + Math.max(0, Math.ceil((features.challenge.ends - Date.now()) / 1000)) + "s" : "+0.025 MOON"}</small></div>
      <button className="earn-task-button earn-task-link" disabled={p.claimed.includes("sprint")} onClick={() => {
        if (p.claimed.includes("sprint")) return;
        if (features.challenge && features.challenge.taps >= 30) {
          setProgress(old => ({ ...old, claimed: [...old.claimed, "sprint"] }));
          features.setChallenge(null); reward(25);
        } else if (!features.challenge) features.setChallenge({ ends: Date.now() + 20000, taps: 0 });
      }}>{p.claimed.includes("sprint") ? (ru ? "Получено" : "Claimed") : features.challenge?.taps === 30 ? (ru ? "Забрать" : "Claim") : features.challenge ? (ru ? "Тапай!" : "Tap now!") : (ru ? "Старт" : "Start")}</button>
    </div>
    <h3>{ru ? "Вход каждый день" : "Daily check-in"}</h3>
    <div className="mf-row earn-task-card"><div><strong>{ru ? "Серия входов" : "Login streak"} · {p.loginStreak || 1}</strong>
      <small>+{((Math.min(p.loginStreak || 1, 7) * 10) / 1000).toFixed(3)} MOON</small></div>
      <button className="earn-task-button earn-task-link" disabled={p.loginClaimDay === today()} onClick={() => {
        if (p.loginClaimDay === today()) return;
        setProgress(old => ({ ...old, loginClaimDay: today() }));
        reward(Math.min(p.loginStreak || 1, 7) * 10);
      }}>{p.loginClaimDay === today() ? (ru ? "Получено" : "Claimed") : (ru ? "Забрать" : "Claim")}</button>
    </div>
    <h3>{ru ? "Достижения" : "Achievements"}</h3>
    {achievements.map(([title, unlocked], index) => {
      const key = String(index);
      const claimed = p.achievementClaims?.includes(key);
      const amount = (index + 1) * 20;
      return <div className="mf-row earn-task-card" key={title}><div><strong>{unlocked ? "🏆" : "🔒"} {title}</strong><small>+{(amount / 1000).toFixed(3)} MOON</small></div>
        <button className="earn-task-button earn-task-link" disabled={!unlocked || claimed} onClick={() => {
          if (!unlocked || claimed) return;
          setProgress(old => ({ ...old, achievementClaims: [...(old.achievementClaims || []), key] })); reward(amount);
        }}>{claimed ? (ru ? "Получено" : "Claimed") : (ru ? "Забрать" : "Claim")}</button></div>;
    })}
    <h3>{ru ? "Коллекция эффектов" : "Skin collection"}</h3>
    {skins.map(([key, title, goal]) => <div className="mf-row earn-task-card" key={key}><strong>{title}</strong><button className="earn-task-button earn-task-link" disabled={p.total < goal || p.skin === key} onClick={() => setProgress(old => ({ ...old, skin: key }))}>{p.skin === key ? (ru ? "Выбрано" : "Equipped") : p.total < goal ? goal + " taps" : (ru ? "Выбрать" : "Equip")}</button></div>)}
    <button className="earn-task-button earn-task-link mf-share" onClick={() => void shareCard()}>{ru ? "Поделиться карточкой игрока" : "Share player card"}</button>
    <div className="mf-daily-section">
      <div className="mf-daily-heading"><div><span className="section-label">{ru ? "КАЖДЫЙ ДЕНЬ" : "DAILY RESET"}</span>
        <h3>{ru ? "Ежедневные задания" : "Daily missions"}</h3></div>
        <small>{ru ? "Сброс в 00:00 UTC" : "Resets at 00:00 UTC"}</small>
      </div>
      {tasks.map((t, index) => {
        const claimed = p.claimed.includes(t.id);
        const ready = t.value >= t.goal;
        const percent = Math.min(100, t.value / t.goal * 100);
        return <div className={`earn-task-card ${ready ? "is-ready" : ""}`} key={t.id}>
          <span className="earn-task-icon" aria-hidden="true">{["◈", "◇", "✧"][index]}</span>
          <div className="earn-task-info"><div className="earn-task-title-row"><strong>{t.title}</strong><span>+{(t.reward / 1000).toFixed(3)} MOON</span></div>
            <p>{Math.min(t.value, t.goal)} / {t.goal}</p>
            <div className="mf-daily-track" role="progressbar" aria-label={t.title} aria-valuenow={Math.min(t.value, t.goal)} aria-valuemin={0} aria-valuemax={t.goal}><i style={{ width: percent + "%" }} /></div>
          </div>
          <button className={`earn-task-button ${ready && !claimed ? "earn-task-link" : ""}`} disabled={claimed || !ready} onClick={() => {
            if (claimed || !ready) return;
            setProgress(old => ({ ...old, claimed: [...old.claimed, t.id] })); reward(t.reward);
          }}>{claimed ? (ru ? "Готово" : "Claimed") : ready ? (ru ? "Забрать" : "Claim") : (ru ? "В процессе" : "In progress")}</button>
        </div>;
      })}
    </div>
  </div>;
}

export function SeasonPage({ features, ru, reward, premium = false }: {
  features: Features; ru: boolean; reward: (amount: number) => void; premium?: boolean;
}) {
  const { progress: p, setProgress } = features;
  const tiers = [{ goal: 100, amount: 30 }, { goal: 500, amount: 80 }, { goal: 1500, amount: 200 }, ...(premium ? [{ goal: 2500, amount: 250 }] : [])];
  const taps = p.weekTaps || 0;
  const maxGoal = premium ? 2500 : 1500;
  const claim = (goal: number, amount: number) => {
    if (taps < goal || p.seasonClaims?.includes(String(goal))) return;
    setProgress(old => ({ ...old, seasonClaims: [...(old.seasonClaims || []), String(goal)] }));
    reward(amount);
  };
  return <section className="upgrade-section tab-enter mf-season-page">
    <span className="section-label">{ru ? "НЕДЕЛЬНЫЙ СЕЗОН" : "WEEKLY SEASON"}</span>
    <h2>{ru ? "СЕЗОННЫЙ ПРОПУСК" : "SEASON PASS"}</h2>
    <div className="mf-season-hero">
      <div className="mf-season-badge" aria-hidden="true">♛</div>
      <div><strong>{ru ? "Открывай награды" : "Unlock rewards"}</strong>
        <p>{ru ? "Нажимай на монету. За каждые этапы получай MOON." : "Tap the coin to unlock MOON rewards at each milestone."}</p></div>
    </div>
    <div className="mf-season-progress">
      <div><strong>{ru ? "Твой прогресс" : "Your progress"}</strong><span>{Math.min(taps, maxGoal)} / {maxGoal}</span></div>
      <div className="mf-season-track" role="progressbar" aria-label={ru ? "Тапы за неделю" : "Weekly taps"} aria-valuenow={Math.min(taps, maxGoal)} aria-valuemin={0} aria-valuemax={maxGoal}><i style={{ width: Math.min(100, taps / maxGoal * 100) + "%" }} /></div>
      <small>{ru ? "Сброс каждый понедельник в 00:00 UTC" : "Resets every Monday at 00:00 UTC"}</small>
    </div>
    <h3 className="mf-season-heading">{ru ? "Награды сезона" : "Season rewards"}</h3>
    <div className="mf-season-list">
      {tiers.map((tier, index) => {
        const claimed = p.seasonClaims?.includes(String(tier.goal));
        const ready = taps >= tier.goal;
        return <div className={`mf-season-row ${ready ? "is-ready" : ""}`} key={tier.goal}>
          <span className="mf-season-level">0{index + 1}</span>
          <div className="mf-season-info"><strong>+{(tier.amount / 1000).toFixed(3)} MOON</strong>
            <small>{tier.goal} {ru ? "тапов" : "taps"}</small></div>
          <button type="button" disabled={!ready || claimed} onClick={() => claim(tier.goal, tier.amount)}>
            {claimed ? (ru ? "Получено" : "Claimed") : ready ? (ru ? "Забрать" : "Claim") : (ru ? "Закрыто" : "Locked")}
          </button>
        </div>;
      })}
    </div>
  </section>;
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
