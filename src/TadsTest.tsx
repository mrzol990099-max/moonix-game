import { useEffect, useRef, useState } from "react";

export function TadsTest({ ru, productionState = "loading" }: {
  ru: boolean;
  productionState?: "loading" | "ready" | "unavailable" | "sdk" | "request" | "timeout" | "error";
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | null>(null);
  const mounted = useRef(true);
  const tr = (en: string, russian: string) => ru ? russian : en;
  const productionLabels = {
    loading: tr("Loading", "Загрузка"), ready: tr("Ready to request", "Готово к запросу"),
    unavailable: tr("No matching ad (onAdsNotFound)", "Нет подходящей рекламы (onAdsNotFound)"),
    sdk: tr("SDK not loaded", "Скрипт не загружен"), request: tr("Requesting", "Запрос отправлен"),
    timeout: tr("No response", "Нет ответа"), error: tr("Request failed", "Ошибка запроса"),
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  function finish(text: string) {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    if (mounted.current) { setBusy(false); setMessage(text); }
  }

  async function test() {
    if (busy) return;
    const ads = window.tads?.ads;
    if (!ads) { finish(tr("TADS SDK is not loaded.", "Скрипт TADS не загрузился.")); return; }
    setBusy(true);
    setMessage(tr("Requesting a test ad…", "Запрашиваем тестовую рекламу…"));
    timer.current = window.setTimeout(() => finish(tr("TADS did not respond.", "TADS не ответил на запрос.")), 20000);
    try {
      const controller = await ads.init({
        placement: 13864,
        type: "FULLSCREEN_REWARDED",
        debug: true,
        onShowReward: () => finish(tr("Test impression received. No reward was issued.", "Тестовый показ получен. Награда не начисляется.")),
        onAdsNotFound: () => finish(tr("No test ad available.", "Тестовая реклама недоступна.")),
      });
      if (!mounted.current || timer.current === null) return;
      await controller.showAd();
    } catch {
      finish(tr("TADS test failed.", "Тест TADS завершился ошибкой."));
    }
  }

  return <details className="video-status">
    <summary>{tr("Ad diagnostics", "Проверка рекламы")}</summary>
    <p>{window.Telegram?.WebApp?.initData ? tr("Telegram launch detected.", "Запуск из Telegram обнаружен.") : tr("Telegram launch data is missing.", "Нет данных запуска Telegram.")}</p>
    <p>{window.tads?.ads ? tr("TADS SDK loaded.", "Скрипт TADS загружен.") : tr("TADS SDK not loaded.", "Скрипт TADS не загружен.")}</p>
    <p>{tr("Live video", "Обычное видео")} · {productionLabels[productionState]}</p>
    <p>{tr("App domain", "Домен игры")} · {window.location.origin}</p>
    <p>{tr("Video widget", "Виджет видео")} · 13864</p>
    <button type="button" disabled={busy} onClick={() => void test()}>{tr("Show test ad", "Показать тестовую рекламу")}</button>
    {message && <p role="status">{message}</p>}
  </details>;
}
