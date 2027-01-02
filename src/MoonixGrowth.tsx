import { useCallback, useEffect, useRef, useState } from "react";
import { growthApi as api, type Growth, type Sponsor } from "./useMoonixGrowth";
import "./moonix-growth.css";

function Notice({ growth, ru }: { growth: Growth; ru: boolean }) {
  if (growth.failed) return <p role="status">{ru ? "Сервис событий недоступен." : "Events service unavailable."} <button onClick={() => void growth.tick()}>{ru ? "Повторить" : "Retry"}</button></p>;
  if (!growth.message) return null;
  return <p role="status">{growth.message === "claimed" ? (ru ? "Награда получена" : "Reward claimed") : growth.message === "already" ? (ru ? "Награда уже получена" : "Already claimed") : (ru ? "Не удалось получить награду. Попробуй снова." : "Could not claim. Try again.")}</p>;
}

export function GrowthSeason({ growth, ru, reward }: { growth: Growth; ru: boolean; reward: (n: number) => void }) {
  const state = growth.snapshot?.state;
  const names = ru ? ["Лунный прилив", "Туманность", "Солнечная вспышка", "Путь затмения"] : ["Lunar Tide", "Nebula Drift", "Solar Flare", "Eclipse Run"];
  return <section className="growth-card growth-season">
    <span className="section-label">MOONIX EVENTS · UTC</span>
    <h3>{state ? names[state.theme % names.length] : (ru ? "Сезонное событие" : "Season event")}</h3>
    <p>{ru ? "Новая тема каждую неделю. Тапай монету и открывай награды." : "A new theme every week. Tap the coin to unlock rewards."}</p>
    {state && <><div className="growth-track"><i style={{ width: Math.min(100, state.taps / 1500 * 100) + "%" }} /></div>
      <small>{Math.min(state.taps, 1500)} / 1500 · {ru ? "Обновление раз в минуту" : "Updates every minute"}</small>
      {[100, 500, 1500].map((goal, i) => {
        const key = `season:${state.week}:${goal}`;
        const done = state.seasonClaims.includes(key) || growth.claimed.includes(key);
        return <div className="growth-row" key={goal}><span>{goal} {ru ? "тапов" : "taps"} · +{[.05, .15, .4][i].toFixed(3)} MOON</span>
          <button disabled={done || state.taps < goal || !growth.cloudReady} onClick={() => void growth.claim(key, reward)}>{done ? (ru ? "Получено" : "Claimed") : (ru ? "Забрать" : "Claim")}</button></div>;
      })}</>}
    <Notice growth={growth} ru={ru} />
  </section>;
}

export function GrowthReferral({ growth, ru, reward, link, copy, share }: {
  growth: Growth; ru: boolean; reward: (n: number) => void; link: string; copy: () => void; share: () => void;
}) {
  const state = growth.snapshot?.state;
  return <section className="growth-card">
    <span className="section-label">INVITE & EARN</span><h3>{ru ? "Пригласи друга" : "Invite a friend"}</h3>
    <p>{ru ? "Когда новый игрок проведёт в игре около двух минут, вы оба получите по 0.500 MOON." : "When a new player stays active for about two minutes, you both receive 0.500 MOON."}</p>
    <strong>{ru ? "Активных приглашённых" : "Qualified invites"} · {state?.invites ?? "—"}</strong>
    <div className="referral-link-box">{link}</div>
    <div className="growth-actions"><button onClick={copy}>{ru ? "Копировать" : "Copy"}</button><button onClick={share}>{ru ? "Поделиться" : "Share"}</button></div>
    {state?.rewards.filter(r => r.key.startsWith("invite:") && !growth.claimed.includes(r.key)).map(r => <div className="growth-row" key={r.key}>
      <span>+{(r.amount / 1000).toFixed(3)} MOON</span><button disabled={!growth.cloudReady} onClick={() => void growth.claim(r.key, reward)}>{ru ? "Забрать" : "Claim"}</button>
    </div>)}
    <Notice growth={growth} ru={ru} />
  </section>;
}

export function GrowthSponsors({ growth, slot, ru }: { growth: Growth; slot: "home" | "earn"; ru: boolean }) {
  return <>{growth.snapshot?.sponsors.filter(s => s.slots.includes(slot)).slice(0, 3).map(s => <SponsorBanner key={s.id} sponsor={s} growth={growth} slot={slot} ru={ru} />)}</>;
}
function SponsorBanner({ sponsor, growth, slot, ru }: { sponsor: Sponsor; growth: Growth; slot: "home" | "earn"; ru: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const seen = useRef(false);
  const track = growth.event;
  const subject = sponsor.id + ":" + slot;
  useEffect(() => {
    if (!ref.current || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting && e.intersectionRatio >= .5) && !seen.current) {
        seen.current = true; track("sponsor_view", subject);
      }
    }, { threshold: .5 });
    observer.observe(ref.current); return () => observer.disconnect();
  }, [track, subject]);
  return <aside ref={ref} className="growth-sponsor"><small>{ru ? "РЕКЛАМА · ПАРТНЁР" : "SPONSORED"}</small>
    <a href={sponsor.url} target="_blank" rel="noopener noreferrer sponsored" onClick={() => growth.event("sponsor_click", subject)}>
      {sponsor.image_url && <img src={sponsor.image_url} alt="" loading="lazy" />}
      <span><strong>{sponsor.name}</strong><em>{sponsor.description}</em></span><b>↗</b>
    </a></aside>;
}

type Overview = { daily: Array<{ day: string; users: number }>; totalUsers: number; sessions7d: number; adViews7d: number;
  sponsorViews7d: number; sponsorClicks7d: number; qualified7d: number; retentionEligible: number; retentionReturned: number };

export function GrowthAdmin({ growth, ru }: { growth: Growth; ru: boolean }) {
  const [open, setOpen] = useState(false);
  const [stats, setStats] = useState<Overview | null>(null);
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const tr = (en: string, russian: string) => ru ? russian : en;
  const refresh = useCallback(async () => {
    try {
      const [overview, list] = await Promise.all([api("overview"), api("sponsors")]);
      setStats(overview as Overview); setSponsors(list as Sponsor[]);
    } catch { setMessage("error"); }
  }, []);
  if (!growth.snapshot?.admin) return null;
  const metric = [
    [tr("Players tracked", "Игроков в учёте"), stats?.totalUsers],
    [tr("Sessions · 7d", "Сессии · 7 дн."), stats?.sessions7d],
    [tr("Ad impressions · 7d", "Показы видео · 7 дн."), stats?.adViews7d],
    [tr("Qualified invites · 7d", "Активные приглашения · 7 дн."), stats?.qualified7d],
    [tr("Sponsor views · 7d", "Показы партнёров · 7 дн."), stats?.sponsorViews7d],
    [tr("Sponsor clicks · 7d", "Переходы партнёров · 7 дн."), stats?.sponsorClicks7d],
  ];
  async function save(form: HTMLFormElement) {
    const data = new FormData(form);
    const start = String(data.get("start") || ""); const end = String(data.get("end") || "");
    const slots = ["home", "earn"].filter(slot => data.get(slot));
    setBusy(true); setMessage("");
    try {
      await api("saveSponsor", { name: data.get("name"), description: data.get("description"), url: data.get("url"),
        image: data.get("image"), slots, start: start ? new Date(start).toISOString() : "", end: end ? new Date(end).toISOString() : "" });
      form.reset(); setMessage("saved"); await refresh(); await growth.tick();
    } catch { setMessage("error"); }
    finally { setBusy(false); }
  }
  async function toggle(s: Sponsor) {
    setBusy(true); setMessage("");
    try { await api("toggleSponsor", { id: s.id, active: !s.active }); await refresh(); await growth.tick(); }
    catch { setMessage("error"); }
    finally { setBusy(false); }
  }
  return <section className="growth-card growth-admin">
    <button className="growth-admin-toggle" onClick={() => { if (!open) { setMessage(""); void refresh(); } setOpen(v => !v); }}>
      {tr("Owner dashboard", "Панель владельца")} {open ? "−" : "+"}
    </button>
    {open && <><h3>{tr("Analytics", "Аналитика")}</h3>
      {stats && <><div className="growth-metrics">{metric.map(([label, value]) => <div key={label}><small>{label}</small><strong>{value ?? "—"}</strong></div>)}</div>
        <p>{tr("D1 retention", "Возврат на следующий день")} · {stats.retentionEligible ? (100 * stats.retentionReturned / stats.retentionEligible).toFixed(1) + "%" : "—"}</p>
        <div className="growth-chart">{stats.daily.map(d => <div key={d.day} title={`${d.day}: ${d.users}`}><i style={{ height: Math.max(3, d.users / Math.max(1, ...stats.daily.map(x => x.users)) * 65) + "px" }} /><small>{d.day.slice(5)}</small></div>)}</div>
        <small>{tr("Game-reported events; revenue comes from the ad network dashboard.", "События из игры. Доход смотри в кабинете рекламной сети.")}</small></>}
      <button onClick={() => void refresh()}>{tr("Refresh", "Обновить")}</button>
      <h3>{tr("Sponsor placements", "Спонсорские размещения")}</h3>
      {sponsors.map(s => <div className="growth-row" key={s.id}><span>{s.name} · {s.active ? tr("Active", "Включён") : tr("Paused", "Выключен")}</span>
        <button disabled={busy} onClick={() => void toggle(s)}>{s.active ? tr("Pause", "Выключить") : tr("Enable", "Включить")}</button></div>)}
      <form onSubmit={e => { e.preventDefault(); void save(e.currentTarget); }}>
        <strong>{tr("New placement", "Новое размещение")}</strong>
        <input name="name" required maxLength={80} placeholder={tr("Sponsor name", "Название партнёра")} />
        <input name="description" maxLength={160} placeholder={tr("Short description", "Краткое описание")} />
        <input name="url" type="url" required placeholder="https://" />
        <input name="image" type="url" placeholder={tr("Image URL (optional)", "Ссылка на картинку (необязательно)")} />
        <div className="growth-actions"><label><input name="home" type="checkbox" defaultChecked /> {tr("Home", "Главная")}</label>
          <label><input name="earn" type="checkbox" defaultChecked /> {tr("Earn", "Заработок")}</label></div>
        <label>{tr("Starts (optional)", "Начало (необязательно)")}<input name="start" type="datetime-local" /></label>
        <label>{tr("Ends (optional)", "Конец (необязательно)")}<input name="end" type="datetime-local" /></label>
        <button disabled={busy} type="submit">{tr("Publish placement", "Добавить размещение")}</button>
      </form>
      {message && <p role="status">{message === "saved" ? tr("Placement saved", "Размещение сохранено") : tr("Request failed. Check the fields and try again.", "Ошибка запроса. Проверь поля и попробуй снова.")}</p>}
    </>}
  </section>;
}
