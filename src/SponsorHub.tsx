import { useCallback, useEffect, useState } from "react";
import "./sponsor-hub.css";

const CHEST_LIMIT = 3;
const dayKey = () => new Date().toISOString().slice(0, 10);
type ChestRecord = { day: string; count: number; last: number };
function readChest(id: string): ChestRecord {
  try {
    const value = JSON.parse(localStorage.getItem("moonix-chest-" + id) || "null") as ChestRecord | null;
    if (value?.day === dayKey() && Number.isInteger(value.count) && value.count >= 0) return value;
  } catch { /* Start a new local daily record. */ }
  return { day: dayKey(), count: 0, last: 0 };
}
export function useSponsorChest(id: string) {
  const [record, setRecord] = useState(() => readChest(id));
  useEffect(() => {
    const timer = window.setInterval(() => setRecord(readChest(id)), 30000);
    return () => window.clearInterval(timer);
  }, [id]);
  const open = useCallback(() => {
    const current = readChest(id);
    if (current.count >= CHEST_LIMIT) return 0;
    const random = new Uint32Array(1);
    crypto.getRandomValues(random);
    const roll = random[0] / 4294967296;
    const amount = roll < .45 ? 50 : roll < .75 ? 100 : roll < .94 ? 150 : 250;
    const next = { day: dayKey(), count: current.count + 1, last: amount };
    localStorage.setItem("moonix-chest-" + id, JSON.stringify(next));
    setRecord(next);
    return amount;
  }, [id]);
  return { remaining: Math.max(0, CHEST_LIMIT - record.count), last: record.last, open };
}

function safeHttps(value: string | undefined): string | undefined {
  try { const url = new URL(value || ""); return url.protocol === "https:" ? url.href : undefined; }
  catch { return undefined; }
}
export function SponsorHub({ chest, ru, adReady, onChest }: {
  chest: ReturnType<typeof useSponsorChest>; ru: boolean; adReady: boolean; onChest: () => void;
}) {
  const name = import.meta.env.VITE_SPONSOR_NAME as string | undefined;
  const link = safeHttps(import.meta.env.VITE_SPONSOR_URL);
  const image = safeHttps(import.meta.env.VITE_SPONSOR_IMAGE_URL);
  return <div className="sponsor-hub">
    <section className="sponsor-chest">
      <div className="sponsor-chest-icon" aria-hidden="true">✦</div>
      <div className="sponsor-chest-info"><span className="section-label">MOONIX CHEST</span>
        <h3>{ru ? "Рекламный сундук" : "Reward chest"}</h3>
        <p>{ru ? "Посмотри видео и получи случайно от 0.050 до 0.250 MOON." : "Watch an ad for a random 0.050–0.250 MOON reward."}</p>
        <small>{ru ? "Осталось сегодня" : "Remaining today"} · {chest.remaining}/3</small>
      </div>
      <button type="button" disabled={!adReady || chest.remaining === 0} onClick={onChest}>
        {chest.remaining === 0 ? (ru ? "До завтра" : "Tomorrow") : ru ? "Смотреть" : "Watch"}
      </button>
      {chest.last > 0 && <small className="chest-last">✓ {ru ? "Последняя награда" : "Last reward"} +{(chest.last / 1000).toFixed(3)} MOON</small>}
    </section>
    {name && link && <a className="sponsor-live" href={link} target="_blank" rel="noopener noreferrer sponsored">
      {image && <img src={image} alt="" />}<span><small>{ru ? "Партнёр" : "Sponsor"}</small><strong>{name}</strong></span><b>↗</b>
    </a>}
    <a className="sponsor-kit-link" href="?sponsors=1" target="_blank" rel="noopener noreferrer">
      {ru ? "Для спонсоров · медиа-кит" : "For sponsors · Media kit"} ↗
    </a>
  </div>;
}

export function SponsorPage() {
  const contact = import.meta.env.VITE_SPONSOR_CONTACT as string | undefined;
  const validContact = contact && (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(contact) || !!safeHttps(contact));
  const [copied, setCopied] = useState(false);
  const pitch = "Moonix — Telegram Mini App с игрой-кликером. Предлагаем баннер на главном экране, размещение в разделе наград и спонсорское событие. Готовы обсудить формат, сроки и отчёт по показам.";
  return <main className="sponsor-page">
    <span className="section-label">MOONIX · PARTNERS</span><h1>Moonix Media Kit</h1>
    <p>{pitch}</p>
    <div className="sponsor-kit-grid">
      <article><strong>01</strong><h2>Главный экран</h2><p>Текстово-графический баннер рядом с игровой монетой.</p></article>
      <article><strong>02</strong><h2>Раздел наград</h2><p>Партнёрское размещение в центре заданий.</p></article>
      <article><strong>03</strong><h2>Событие</h2><p>Тематическое событие с согласованными наградами и сроками.</p></article>
    </div>
    <p>Статистику аудитории и стоимость размещения предоставим при обсуждении. Показы и клики можно оценивать по отчётам рекламной сети.</p>
    {validContact && <a className="sponsor-kit-link" href={contact}>Связаться</a>}
    <button className="sponsor-copy" onClick={() => { void navigator.clipboard.writeText(pitch).then(() => setCopied(true)).catch(() => setCopied(false)); }}>
      {copied ? "Скопировано" : "Скопировать предложение"}
    </button>
    <a className="sponsor-kit-link" href="/">← Moonix</a>
  </main>;
}
