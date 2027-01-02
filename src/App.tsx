import { useMoonixFeatures, MoonixFeatures, WeeklyRank, SeasonPage } from "./MoonixFeatures";
import { MoonPassCard, useMoonPass } from "./MoonPass";
import { playTapEffect } from "./tapAudio";
import { TadsHomeBanner } from "./TadsHomeBanner";
import { SponsorHub, useSponsorChest } from "./SponsorHub";
import { AdsGramReward } from "./AdsGramReward";
import { TadsTest, type LiveAdResult } from "./TadsTest";
import { AuroraBundleCard, useAuroraBundle } from "./AuroraBundle";
import "./moonix-features.css";
      import { useEffect, useRef, useState, type MouseEvent } from "react";
      import "./App.css";
      
      const TADS_WIDGET_ID = 13863;
      const TADS_REWARDED_WIDGET_ID = 13864;
      const REWARDED_REWARD = 250;
      const REWARDED_LIMIT = 5;
      const REWARDED_WINDOW_MS = 60 * 60 * 1000;
      const REWARDED_USAGE_KEY = "moonix-rewarded-usage-v1";
      
      declare global {
        interface Window {
          tads?: {
            ads?: {
              init: (options: { placement: number; type: "STATIC" | "FULLSCREEN_REWARDED"; debug?: boolean; onAdsNotFound?: () => void; onClickReward?: (adId: string | number) => void; onShowReward?: (adId: string | number) => void }) => Promise<{ loadAd: () => Promise<void>; showAd: () => void | Promise<void> }>;
            };
          };
          Telegram?: {
            WebApp?: {
              initDataUnsafe?: {
                user?: {
                  id?: number;
                  username?: string;
                  first_name?: string;
                };
              };
              ready: () => void;
              expand: () => void;
              openInvoice: (url: string, callback?: (status: "paid" | "cancelled" | "failed" | "pending") => void) => void;
              initData?: string;
            };
          };
        }
      }
      
      const evolutions = [
        { name: "Dark Metal", cost: 0, material: "Black steel" },
        { name: "Chrome", cost: 7000, material: "Polished chrome" },
        { name: "Gold", cost: 28000, material: "Brushed gold" },
        { name: "Obsidian", cost: 105000, material: "Black obsidian" },
        { name: "Amethyst", cost: 350000, material: "Purple crystal" },
        { name: "Galaxy", cost: 1050000, material: "Cosmic platinum" },
        { name: "Phantom", cost: 2800000, material: "Spectral metal" },
        { name: "Quantum", cost: 8400000, material: "Quantum alloy" },
        { name: "Eclipse", cost: 21000000, material: "Eclipse titanium" },
        { name: "Dark Matter", cost: 56000000, material: "Dark matter" },
        { name: "Plasma", cost: 140000000, material: "Plasma core" },
        { name: "Titan", cost: 350000000, material: "Titanium" },
        { name: "Relic", cost: 840000000, material: "Ancient cosmic alloy" },
        { name: "Celestial", cost: 2100000000, material: "Celestial metal" },
        { name: "Moonix Prime", cost: 5600000000, material: "Prime matter" },
      ];
      
      const tapCosts = [
        0, 675, 2700, 10125, 27000,
        81000, 202500, 540000, 1350000, 3375000,
      ];
      
      const tapValues = [1, 2, 4, 7, 12, 20, 32, 50, 80, 125];
      
      const energyCosts = [
        0, 1350, 4725, 13500, 33750,
        81000, 202500, 540000, 1350000, 3375000,
      ];
      
      const autoClickCosts = [
        4500, 15000, 37500, 90000, 225000,
        600000, 1500000, 3750000, 9000000, 22500000,
      ];
      
      const autoClickValues = [0, 1, 2, 4, 7, 12, 20, 32, 50, 80, 125];
      const AUTO_CLICK_INTERVAL = 5000;
      
      type LeaderboardEntry = {
        name: string;
        points: number;
        isUser?: boolean;
        passBadge?: boolean;
        bundleBadge?: boolean;
        equippedCoin?: string;
        evolution?: number;
      };
      
      type SaveData = {
        points: number;
        energy: number;
        maxEnergy: number;
        tapLevel: number;
        energyLevel: number;
        autoClickLevel: number;
        evolution: number;
      };
      
      const SAVE_KEY = "moonix-save-v2";
      const LAST_SEEN_KEY = "moonix-last-seen-v1";
      const SOUND_PREF_KEY = "moonix-sound-enabled-v1";
      type TelegramIdentity = {
        id: string;
        username: string;
      };
      
      type FloatingGain = {
        id: number;
        amount: number;
        x: number;
        y: number;
      };
      
      function getTelegramIdentity(): TelegramIdentity {
        const telegramUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
        if (telegramUser?.id) {
          return {
            id: String(telegramUser.id),
            username: telegramUser.username
              ? `@${telegramUser.username}`
              : telegramUser.first_name || "MOONIX EXPLORER",
          };
        }
      
        return { id: "local-player", username: "MOONIX EXPLORER" };
      }
      

      
      const initialSave: SaveData = {
        points: 0,
        energy: 1000,
        maxEnergy: 1000,
        tapLevel: 1,
        energyLevel: 1,
        autoClickLevel: 0,
        evolution: 1,
      };
      
      function loadSave(): SaveData {
        try {
          const raw = localStorage.getItem(SAVE_KEY);
          if (!raw) return initialSave;
      
          const parsed = JSON.parse(raw);
          const saved: SaveData = {
            points: Math.max(0, Number(parsed.points) || 0),
            energy: Math.max(0, Number(parsed.energy) || 0),
            maxEnergy: Math.max(1000, Number(parsed.maxEnergy) || 1000),
            tapLevel: Math.min(10, Math.max(1, Number(parsed.tapLevel) || 1)),
            energyLevel: Math.min(10, Math.max(1, Number(parsed.energyLevel) || 1)),
            autoClickLevel: Math.min(10, Math.max(0, Number(parsed.autoClickLevel) || 0)),
            evolution: Math.min(15, Math.max(1, Number(parsed.evolution) || 1)),
          };
      
          const lastSeen = Number(localStorage.getItem(LAST_SEEN_KEY));
          if (Number.isFinite(lastSeen) && lastSeen > 0) {
            const recoveredEnergy = Math.floor(
              Math.max(0, Date.now() - lastSeen) / 5000
            );
            saved.energy = Math.min(
              saved.maxEnergy,
              saved.energy + recoveredEnergy
            );
            saved.points += recoveredEnergy * autoClickValues[saved.autoClickLevel];
          }
      
          localStorage.setItem(LAST_SEEN_KEY, String(Date.now()));
          return saved;
        } catch {
          return initialSave;
        }
      }
      
      const formatMP = (value: number) => (value / 1000).toFixed(3);
      
      type NavTab = "HOME" | "EARN" | "UPGRADE" | "RANK" | "PASS";
      
      function NavIcon({ tab }: { tab: NavTab }) {
        if (tab === "PASS") return <svg className="nav-svg-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 8l4 3 4-6 4 6 4-3-2 10H6z" />
          <path className="nav-svg-accent" d="M7 15.5h10" />
        </svg>;
        if (tab === "EARN") {
          return (
            <svg className="nav-svg-icon" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="8.2" />
              <path d="M9 10.2h6M9.5 13.8h5M10 7.8h4M10 16.2h4" />
              <path className="nav-svg-accent" d="M18.8 4.2v3.2M17.2 5.8h3.2" />
            </svg>
          );
        }
      
        if (tab === "UPGRADE") {
          return (
            <svg className="nav-svg-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3.5 19.3 7.7v8.6L12 20.5l-7.3-4.2V7.7L12 3.5Z" />
              <path className="nav-svg-accent" d="m13.3 6.9-4 6h3l-1.1 4.2 4.2-6.1h-3.1l1-4.1Z" />
            </svg>
          );
        }
      
        return <span aria-hidden="true">{tab === "HOME" ? "⌂" : "♛"}</span>;
      }
      
      function App() {
        const pass = useMoonPass();
        const bundle = useAuroraBundle(pass);
        const [sparkBurst, setSparkBurst] = useState(0);
        const [isLoading, setIsLoading] = useState(true);
        const [loadingProgress, setLoadingProgress] = useState(0);
      
        const [saved] = useState<SaveData>(() => loadSave());
      
        const [points, setPoints] = useState(saved.points);
        const [energy, setEnergy] = useState(saved.energy);
        const [maxEnergy, setMaxEnergy] = useState(saved.maxEnergy);
        const [tapLevel, setTapLevel] = useState(saved.tapLevel);
        const [energyLevel, setEnergyLevel] = useState(saved.energyLevel);
        const [autoClickLevel, setAutoClickLevel] = useState(saved.autoClickLevel);
        const [evolution, setEvolution] = useState(saved.evolution);
      
        const [activeTab, setActiveTab] = useState("HOME");
     const [language, setLanguage] = useState<"EN" | "RU">(() => localStorage.getItem("moonix-language") === "RU" ? "RU" : "EN");
     const tr = (en: string, ru: string) => (language === "RU" ? ru : en);
        const [notice, setNotice] = useState("");
        const [soundEnabled, setSoundEnabled] = useState(() => {
          try {
            return localStorage.getItem(SOUND_PREF_KEY) !== "false";
          } catch {
            return true;
          }
        });
        const [floatingGains, setFloatingGains] = useState<FloatingGain[]>([]);
        const [remoteReady, setRemoteReady] = useState(false);
        const [autoClickCloudReady, setAutoClickCloudReady] = useState(false);
        const [remoteLeaderboard, setRemoteLeaderboard] = useState<LeaderboardEntry[]>([]);
        const [referralCopied, setReferralCopied] = useState(false);
        const [player] = useState<TelegramIdentity>(() => getTelegramIdentity());
        const chest = useSponsorChest(player.id);
        const features = useMoonixFeatures(player.id);
        const coinAreaRef = useRef<HTMLElement | null>(null);
        const floatingGainIdRef = useRef(0);
        const audioContextRef = useRef<AudioContext | null>(null);
        const masterGainRef = useRef<GainNode | null>(null);
        const musicTimerRef = useRef<number | null>(null);
      const rewardedControllerRef = useRef<{ showAd: () => void | Promise<void> } | null>(null);
        const rewardChoiceRef = useRef<"moon" | "energy" | "chest" | null>(null);
      const [rewardedReady, setRewardedReady] = useState(false);
      const [videoState, setVideoState] = useState<"loading" | "ready" | "unavailable" | "sdk" | "request" | "timeout" | "error">("loading");
      const [lastVideoResult, setLastVideoResult] = useState<LiveAdResult>("none");
      const videoTimerRef = useRef<number | null>(null);
      const [adRetry, setAdRetry] = useState(0);
      const [rewardedUsage, setRewardedUsage] = useState<number[]>(() => {
        try {
          const stored = JSON.parse(localStorage.getItem(REWARDED_USAGE_KEY) || "[]");
          return Array.isArray(stored)
            ? stored.filter((time): time is number => typeof time === "number" && Date.now() - time < REWARDED_WINDOW_MS)
            : [];
        } catch {
          return [];
        }
      });
      
        const tapPower = tapValues[tapLevel - 1] + (pass.active ? Math.ceil(tapValues[tapLevel - 1] * 0.1) : 0);
        const autoClickPower = autoClickValues[autoClickLevel];
      const rewardedRemaining = Math.max(0, REWARDED_LIMIT - rewardedUsage.length);
      
        const ensureAudioContext = () => {
          let context = audioContextRef.current;
          if (!context || context.state === "closed") {
            const AudioContextClass = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (!AudioContextClass) throw new Error("Audio is unavailable");
            context = new AudioContextClass();
            const master = context.createGain();
            master.gain.value = soundEnabled ? 0.65 : 0.0001;
            master.connect(context.destination);
            audioContextRef.current = context;
            masterGainRef.current = master;
          }
          return context;
        };
      
        const playAmbientStep = (context: AudioContext, step: number) => {
          const chords = [
            [130.81, 196, 246.94, 329.63],
            [110, 164.81, 196, 293.66],
            [87.31, 130.81, 174.61, 220],
            [98, 146.83, 196, 246.94],
          ];
          const now = context.currentTime + 0.03;
          const master = masterGainRef.current;
          if (!master) return;
      
          if (step % 4 === 0) {
            chords[Math.floor(step / 4) % chords.length].forEach((frequency, voice) => {
              const oscillator = context.createOscillator();
              const volume = context.createGain();
              oscillator.type = voice === 0 ? "triangle" : "sine";
              oscillator.frequency.setValueAtTime(frequency, now);
              oscillator.detune.setValueAtTime(voice === 1 ? -5 : voice === 3 ? 5 : 0, now);
              volume.gain.setValueAtTime(0.0001, now);
              volume.gain.exponentialRampToValueAtTime(voice === 0 ? 0.03 : 0.013, now + 0.8);
              volume.gain.setTargetAtTime(0.0001, now + 3.4, 0.75);
              oscillator.connect(volume);
              volume.connect(master);
              oscillator.start(now);
              oscillator.stop(now + 6);
            });
          }
      
          if (step % 2 === 0) {
            const melody = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 783.99, 698.46];
            const oscillator = context.createOscillator();
            const volume = context.createGain();
            oscillator.type = "sine";
            oscillator.frequency.setValueAtTime(melody[step % melody.length], now);
            volume.gain.setValueAtTime(0.0001, now);
            volume.gain.exponentialRampToValueAtTime(0.018, now + 0.08);
            volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
            oscillator.connect(volume);
            volume.connect(master);
            oscillator.start(now);
            oscillator.stop(now + 0.8);
          }
        };
      
        const startAmbientMusic = (context: AudioContext) => {
          if (musicTimerRef.current !== null) window.clearInterval(musicTimerRef.current);
          let step = 0;
          playAmbientStep(context, step++);
          musicTimerRef.current = window.setInterval(() => playAmbientStep(context, step++), 1100);
        };
      
        useEffect(() => {
          if (!soundEnabled) return;
          const unlock = () => {
            try {
              const context = ensureAudioContext();
              if (context.state !== "running") void context.resume().catch(() => undefined);
              if (musicTimerRef.current === null) startAmbientMusic(context);
            } catch { /* Audio may be unavailable in this browser. */ }
          };
          const visibility = () => {
            const context = audioContextRef.current;
            if (document.hidden) {
              if (musicTimerRef.current !== null) window.clearInterval(musicTimerRef.current);
              musicTimerRef.current = null;
              if (context?.state === "running") void context.suspend().catch(() => undefined);
            } else if (context) unlock();
          };
          window.addEventListener("pointerdown", unlock);
          window.addEventListener("touchend", unlock);
          window.addEventListener("click", unlock, true);
          window.addEventListener("keydown", unlock);
          document.addEventListener("visibilitychange", visibility);
          return () => {
            window.removeEventListener("pointerdown", unlock);
            window.removeEventListener("touchend", unlock);
            window.removeEventListener("click", unlock, true);
            window.removeEventListener("keydown", unlock);
            document.removeEventListener("visibilitychange", visibility);
          };
        }, [soundEnabled]);

        const playTapSound = () => {
          if (!soundEnabled) return;
          void playTapEffect();
          try {
            const context = ensureAudioContext();
            if (context.state !== "running") void context.resume().catch(() => undefined);
            if (musicTimerRef.current === null) startAmbientMusic(context);
          } catch { /* Tap audio remains available through the audio element. */ }
        };

        const toggleSound = () => {
          const nextEnabled = !soundEnabled;
          setSoundEnabled(nextEnabled);
          try {
            localStorage.setItem(SOUND_PREF_KEY, String(nextEnabled));
          } catch {
            // Sound remains available for the current session.
          }
      
          if (nextEnabled) {
            void playTapEffect();
            const context = ensureAudioContext();
            const master = masterGainRef.current;
            if (master) {
              master.gain.cancelScheduledValues(context.currentTime);
              master.gain.setTargetAtTime(0.65, context.currentTime, 0.12);
            }
            if (context.state === "suspended") void context.resume().catch(() => undefined);
            startAmbientMusic(context);
          } else {
            const context = audioContextRef.current;
            const master = masterGainRef.current;
            if (context && master) {
              master.gain.cancelScheduledValues(context.currentTime);
              master.gain.setTargetAtTime(0.0001, context.currentTime, 0.06);
            }
            if (musicTimerRef.current !== null) {
              window.clearInterval(musicTimerRef.current);
              musicTimerRef.current = null;
            }
          }
        };
      
        useEffect(() => () => {
          if (musicTimerRef.current !== null) window.clearInterval(musicTimerRef.current);
          void audioContextRef.current?.close();
        }, []);
      
        useEffect(() => {
          if (activeTab !== "EARN") return;
     
           let cancelled = false;
           let attempts = 0;
      
          const timer = window.setInterval(() => {
            if (!window.tads?.ads) {
              attempts += 1;
              if (attempts >= 40) {
                window.clearInterval(timer);
                const hint = document.querySelector(".tads-earn-widget__hint");
                if (hint) hint.textContent = "No offer available right now.";
              }
              return;
            }
      
            window.clearInterval(timer);
            window.tads.ads.init({
              placement: TADS_WIDGET_ID,
              type: "STATIC",
              onAdsNotFound: () => {
                const hint = document.querySelector(".tads-earn-widget__hint");
                if (hint) hint.textContent = "No offer available right now.";
              },
            }).then((controller) => {
              if (cancelled) return;
              return Promise.race([
                controller.loadAd(),
                new Promise<void>((_, reject) => window.setTimeout(() => reject(new Error("TADS timeout")), 8000)),
              ]).then(() => {
                if (!cancelled) controller.showAd();
              });
            }).catch(() => {
              const hint = document.querySelector(".tads-earn-widget__hint");
              if (hint) hint.textContent = "No offer available right now.";
            });
          }, 250);
      
          return () => {
            cancelled = true;
            window.clearInterval(timer);
          };
        }, [activeTab, rewardedUsage.length, adRetry]);
     
        useEffect(() => {
          if (activeTab !== "EARN" && activeTab !== "HOME") return;
          let cancelled = false;
          let timer = 0;
          let attempts = 0;
          let noFill = false;
          setRewardedReady(false);
          setVideoState("loading");
          const init = () => {
            if (cancelled) return;
            const ads = window.tads?.ads;
            if (!ads) {
              if (++attempts < 40) timer = window.setTimeout(init, 250);
              else setVideoState("sdk");
              return;
            }
            void ads.init({
              placement: TADS_REWARDED_WIDGET_ID,
              type: "FULLSCREEN_REWARDED",
              onShowReward: () => {
                if (cancelled) return;
                setVideoState("ready");
                setRewardedReady(true);
                if (videoTimerRef.current !== null) window.clearTimeout(videoTimerRef.current);
                videoTimerRef.current = null;
                const choice = rewardChoiceRef.current;
                if (choice) setLastVideoResult("shown");
                rewardChoiceRef.current = null;
                if (choice && !cancelled && rewardedUsage.length < REWARDED_LIMIT) {
                  const now = Date.now();
                  setRewardedUsage(current => {
                    const recent = [...current, now].filter(time => now - time < REWARDED_WINDOW_MS);
                    localStorage.setItem(REWARDED_USAGE_KEY, JSON.stringify(recent));
                    return recent;
                  });
                  if (choice === "energy") {
                    setEnergy(maxEnergy);
                    setNotice(tr("ENERGY RESTORED", "ЭНЕРГИЯ ВОССТАНОВЛЕНА"));
                  } else if (choice === "chest") {
                    const amount = chest.open();
                    if (amount) { setPoints(current => current + amount); setNotice("+" + formatMP(amount) + " MOON"); }
                  } else {
                    setPoints(current => current + REWARDED_REWARD);
                    setNotice("+0.250 MOON");
                  }
                }
              },
              onAdsNotFound: () => {
                if (cancelled) return;
                setLastVideoResult("no-fill");
                if (videoTimerRef.current !== null) window.clearTimeout(videoTimerRef.current);
                videoTimerRef.current = null;
                noFill = true;
                rewardChoiceRef.current = null;
                setRewardedReady(false);
                setVideoState("unavailable");
              },
            }).then(controller => {
              if (cancelled || noFill) return;
              rewardedControllerRef.current = controller;
              setRewardedReady(true);
              setVideoState("ready");
            }).catch(() => {
              if (!cancelled) { setRewardedReady(false); setVideoState("error"); }
            });
          };
          init();
          return () => {
            cancelled = true;
            window.clearTimeout(timer);
            if (videoTimerRef.current !== null) window.clearTimeout(videoTimerRef.current);
            videoTimerRef.current = null;
            rewardedControllerRef.current = null;
            rewardChoiceRef.current = null;
            setRewardedReady(false);
          };
        }, [activeTab, adRetry, rewardedUsage.length, maxEnergy, chest.open]);

        const watchRewardedAd = (choice: "moon" | "energy" | "chest") => {
          const controller = rewardedControllerRef.current;
          if (!controller || rewardedUsage.length >= REWARDED_LIMIT) return;
          rewardChoiceRef.current = choice;
          setLastVideoResult("request");
          setVideoState("request");
          setRewardedReady(false);
          if (videoTimerRef.current !== null) window.clearTimeout(videoTimerRef.current);
          videoTimerRef.current = window.setTimeout(() => {
            videoTimerRef.current = null;
            rewardChoiceRef.current = null;
            setLastVideoResult("timeout");
            setVideoState("timeout");
            setRewardedReady(false);
          }, 20000);
          try {
            const shown = controller.showAd();
            if (shown) void shown.catch(() => {
              if (videoTimerRef.current !== null) window.clearTimeout(videoTimerRef.current);
              videoTimerRef.current = null;
              rewardChoiceRef.current = null;
              setLastVideoResult("error");
              setRewardedReady(false);
              setVideoState("error");
            });
          } catch {
            if (videoTimerRef.current !== null) window.clearTimeout(videoTimerRef.current);
            videoTimerRef.current = null;
            rewardChoiceRef.current = null;
            setLastVideoResult("error");
            setRewardedReady(false);
            setVideoState("error");
          }
        };

        const retryAds = () => {
          if (!window.tads?.ads) {
            const old = document.getElementById("moonix-tads-sdk");
            const script = document.createElement("script");
            script.id = "moonix-tads-sdk";
            script.src = "https://w.tads.me/widget.js";
            script.dataset.app = "app_sM9eIe4O41EFuSmM";
            old?.remove();
            document.head.appendChild(script);
          }
          setAdRetry(n => n + 1);
        };

        const videoStatus = videoState === "ready" ? null : <div className="video-status" role="status">
          <span>{videoState === "loading" ? tr("Loading ads…", "Загрузка рекламы…") :
            videoState === "sdk" ? tr("TADS could not load. Check your connection.", "TADS не загрузился. Проверь соединение.") :
            videoState === "request" ? tr("Requesting video…", "Запрашиваем видео…") :
            videoState === "timeout" ? tr("TADS did not respond. Try again.", "TADS не ответил на запрос. Попробуй ещё раз.") :
            videoState === "error" ? tr("TADS request failed. Try again.", "Ошибка запроса TADS. Попробуй ещё раз.") :
            tr("TADS found no matching ad for this request.", "TADS не нашёл подходящую рекламу для этого запроса.")}</span>
          {videoState !== "loading" && videoState !== "request" && <button type="button" onClick={retryAds}>{tr("Retry", "Повторить")}</button>}
        </div>;
    
        useEffect(() => {
          const webApp = window.Telegram?.WebApp;
          webApp?.ready();
          webApp?.expand();
      
          const loadCloudSave = async () => {
            try {
              const initData = window.Telegram?.WebApp?.initData;
              if (!initData) return;
              const response = await fetch("/api/players", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "load", initData })
              });
              if (!response.ok) return;
              const supportsAutoClick = true;
              const rows = await response.json();
              const cloudSave = rows[0];
              setAutoClickCloudReady(supportsAutoClick && (!cloudSave || Object.prototype.hasOwnProperty.call(cloudSave, "auto_click_level")));
      
              if (cloudSave) {
                const cloudMaxEnergy = Math.max(
                  1000,
                  Number(cloudSave.max_energy) || 1000
                );
                const cloudEnergy = Math.max(0, Number(cloudSave.energy) || 0);
                const lastCloudUpdate = Date.parse(cloudSave.updated_at);
                const offlineRecovery = Number.isFinite(lastCloudUpdate)
                  ? Math.floor(Math.max(0, Date.now() - lastCloudUpdate) / 5000)
                  : 0;
                const storedAutoClickLevel = Object.prototype.hasOwnProperty.call(
                  cloudSave,
                  "auto_click_level"
                )
                  ? Math.min(10, Math.max(0, Number(cloudSave.auto_click_level) || 0))
                  : autoClickLevel;
                // Keep a locally unlocked level if the new column was just added
                // with its default value of 0, then upload the higher value.
                const cloudAutoClickLevel = Math.max(autoClickLevel, storedAutoClickLevel);
      
                setPoints(
                  (Number(cloudSave.points) || 0) +
                    offlineRecovery * autoClickValues[cloudAutoClickLevel]
                );
                setEnergy(Math.min(cloudMaxEnergy, cloudEnergy + offlineRecovery));
                setMaxEnergy(cloudMaxEnergy);
                setTapLevel(Math.min(10, Math.max(1, Number(cloudSave.tap_level) || 1)));
                setEnergyLevel(Math.min(10, Math.max(1, Number(cloudSave.energy_level) || 1)));
                setAutoClickLevel(cloudAutoClickLevel);
                setEvolution(Math.min(15, Math.max(1, Number(cloudSave.evolution) || 1)));
              }
      
              setRemoteReady(true);
            } catch {
              console.warn('Cloud load unavailable');
            }
          };
      
          loadCloudSave();
        }, [player.id]);
      
        useEffect(() => {
          if (autoClickLevel <= 0) return;
      
          const timer = window.setInterval(() => {
            const gain = autoClickValues[autoClickLevel];
            if (!gain) return;
      
            setPoints((current) => current + gain);
            const bounds = coinAreaRef.current?.getBoundingClientRect();
            if (bounds) {
              const gainEvent: FloatingGain = {
                id: ++floatingGainIdRef.current,
                amount: gain,
                x: bounds.width / 2 + (Math.random() - 0.5) * 28,
                y: Math.max(45, bounds.height * 0.32),
              };
              setFloatingGains((current) => [...current, gainEvent]);
            }
          }, AUTO_CLICK_INTERVAL);
      
          return () => window.clearInterval(timer);
        }, [autoClickLevel]);
      
        useEffect(() => {
          const loadLeaderboard = async () => {
            try {
              const initData = window.Telegram?.WebApp?.initData;
              if (!initData) return;
              const response = await fetch("/api/players", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "leaderboard", initData }) });
              if (!response.ok) return;
              const rows = await response.json();
              setRemoteLeaderboard(
                rows as LeaderboardEntry[]
              );
            } catch {
              // Keep the local fallback leaderboard when the network is unavailable.
            }
          };
      
          loadLeaderboard();
          const timer = window.setInterval(loadLeaderboard, 15000);
          return () => window.clearInterval(timer);
        }, [player.id]);
      
        useEffect(() => {
          if (!remoteReady) return;
      
          const saveCloudPlayer = async () => {
            try {
              const initData = window.Telegram?.WebApp?.initData;
              if (!initData) return;
              const response = await fetch("/api/players", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "save", initData, player: {
                  points, energy, max_energy: maxEnergy, tap_level: tapLevel,
                  energy_level: energyLevel, evolution,
                  ...(autoClickCloudReady ? { auto_click_level: autoClickLevel } : {})
                } })
              });
              if (!response.ok) console.warn("Cloud save failed", response.status);
            } catch {
              // LocalStorage remains the offline fallback.
            }
          };
      
          const timer = window.setTimeout(saveCloudPlayer, 800);
          return () => window.clearTimeout(timer);
        }, [
          remoteReady,
          autoClickCloudReady,
          player,
          points,
          energy,
          maxEnergy,
          tapLevel,
          energyLevel,
          autoClickLevel,
          evolution,
        ]);
      
        useEffect(() => {
          const start = Date.now();
          const duration = 3200;
      
          const progressTimer = window.setInterval(() => {
            const progress = Math.min(
              100,
              Math.round(((Date.now() - start) / duration) * 100)
            );
            setLoadingProgress(progress);
          }, 40);
      
          const finishTimer = window.setTimeout(() => {
            setLoadingProgress(100);
            setIsLoading(false);
          }, duration);
      
          return () => {
            window.clearInterval(progressTimer);
            window.clearTimeout(finishTimer);
          };
        }, []);
      
        useEffect(() => {
          const data: SaveData = {
            points,
            energy,
            maxEnergy,
            tapLevel,
            energyLevel,
            autoClickLevel,
            evolution,
          };
      
          localStorage.setItem(SAVE_KEY, JSON.stringify(data));
          localStorage.setItem(LAST_SEEN_KEY, String(Date.now()));
        }, [points, energy, maxEnergy, tapLevel, energyLevel, autoClickLevel, evolution]);
      
        useEffect(() => {
          const timer = window.setInterval(() => {
            setEnergy((current) => Math.min(current + 1, maxEnergy));
            localStorage.setItem(LAST_SEEN_KEY, String(Date.now()));
          }, 5000);
      
          const markLastSeen = () => {
            localStorage.setItem(LAST_SEEN_KEY, String(Date.now()));
          };
      
          window.addEventListener("pagehide", markLastSeen);
      
          return () => {
            window.clearInterval(timer);
            window.removeEventListener("pagehide", markLastSeen);
            markLastSeen();
          };
        }, [maxEnergy]);
      
        const tap = (event: MouseEvent<HTMLButtonElement>) => {
          if (energy < 1) {
            setNotice("ENERGY DEPLETED");
            return;
          }
      
          const bounds = coinAreaRef.current?.getBoundingClientRect();
          if (bounds) {
            const x = event.detail === 0 ? bounds.width / 2 : event.clientX - bounds.left;
            const y = event.detail === 0 ? 110 : event.clientY - bounds.top;
            const gain: FloatingGain = {
              id: ++floatingGainIdRef.current,
              amount: tapPower,
              x: Math.max(20, Math.min(bounds.width - 20, x + (Math.random() - 0.5) * 16)),
              y: Math.max(20, Math.min(bounds.height - 25, y)),
            };
            setFloatingGains((current) => [...current, gain]);
          }
          playTapSound();
          const bonus = features.tapFeature();
          setPoints((current) => current + tapPower + bonus);
          setEnergy((current) => current - 1);
          setNotice(`+${formatMP(tapPower + bonus)} MOON${bonus ? ` · COMBO +${formatMP(bonus)}` : ""}`);
        };
      
        const buyTapUpgrade = () => {
          if (tapLevel >= tapCosts.length) {
            setNotice("TAP CORE MAX LEVEL");
            return;
          }
      
          const cost = tapCosts[tapLevel];
      
          if (points < cost) {
            setNotice("NOT ENOUGH MOON");
            return;
          }
      
          setPoints((current) => current - cost);
          setTapLevel((current) => current + 1);
          setNotice("TAP CORE UPGRADED");
        };
      
        const buyEnergyUpgrade = () => {
          if (energyLevel >= energyCosts.length) {
            setNotice("ENERGY CORE MAX LEVEL");
            return;
          }
      
          const cost = energyCosts[energyLevel];
      
          if (points < cost) {
            setNotice("NOT ENOUGH MOON");
            return;
          }
      
          setPoints((current) => current - cost);
          setEnergyLevel((current) => current + 1);
          setMaxEnergy((current) => current + 250);
          setEnergy((current) => Math.min(current + 250, maxEnergy + 250));
          setNotice("ENERGY CORE UPGRADED");
        };
      
        const buyAutoClickUpgrade = () => {
          if (autoClickLevel >= autoClickValues.length - 1) {
            setNotice("AUTO MINER MAX LEVEL");
            return;
          }
      
          const cost = autoClickCosts[autoClickLevel];
          if (points < cost) {
            setNotice("NOT ENOUGH MOON");
            return;
          }
      
          setPoints((current) => current - cost);
          setAutoClickLevel((current) => current + 1);
          setNotice("AUTO MINER UPGRADED");
        };
      
        const buyEvolution = () => {
          if (evolution >= evolutions.length) {
            setNotice("MAXIMUM EVOLUTION REACHED");
            return;
          }
      
          const next = evolutions[evolution];
      
          if (points < next.cost) {
            setNotice("NOT ENOUGH MOON");
            return;
          }
      
          setPoints((current) => current - next.cost);
          setEvolution((current) => current + 1);
          setNotice("COIN EVOLVED");
        };
      
        const nextEvolution = evolutions[evolution] ?? null;
        const nextTapCost = tapCosts[tapLevel] ?? null;
        const nextEnergyCost = energyCosts[energyLevel] ?? null;
        const nextAutoClickCost = autoClickCosts[autoClickLevel] ?? null;
        const leaderboardSource: LeaderboardEntry[] = remoteLeaderboard.length > 0
          ? remoteLeaderboard
          : [{ name: player.username, points, isUser: true }];
        const leaderboard = [...leaderboardSource]
          .sort((a, b) => b.points - a.points)
          .map((entry, index) => ({ ...entry, rank: index + 1 }));
        const userRank = leaderboard.find((entry) => entry.isUser)?.rank ?? leaderboard.length;
        const referralLink = `https://t.me/moonix_universe_bot?start=ref_${player.id}`;
      
        const copyReferralLink = async () => {
          try {
            await navigator.clipboard.writeText(referralLink);
            setReferralCopied(true);
            setNotice("REFERRAL LINK COPIED");
            window.setTimeout(() => setReferralCopied(false), 1800);
          } catch {
            setNotice("COPY THE LINK FROM REFERRALS");
          }
        };
      
        const shareReferralLink = () => {
          const shareText = "Join me in Moonix — tap, mine and evolve together.";
          window.open(
            `https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${encodeURIComponent(shareText)}`,
            "_blank",
            "noopener,noreferrer"
          );
        };
      
        if (isLoading) {
          return (
            <main className="loading-screen">
              <div className="loading-background" />
              <div className="loading-vignette" />
              <div className="loading-stars" />
      
              <div className="loading-top">
                <div className="loading-brand">
                  <div className="loading-brand-mark">M</div>
                  <div className="loading-brand-name">MOONIX</div>
                  <div className="loading-brand-caption">
                    THE MOON IS YOURS
                  </div>
                </div>
              </div>
      
              <div className="loading-center">
                <div className="loading-orbit loading-orbit-outer">
                  <span className="orbit-particle particle-one" />
                  <span className="orbit-particle particle-two" />
                </div>
      
                <div className="loading-orbit loading-orbit-middle">
                  <span className="orbit-particle particle-three" />
                </div>
      
                <div className="loading-core">
                  <div className="loading-core-inner">
                    <span className="loading-core-symbol">M</span>
                  </div>
                </div>
      
                <div className="loading-core-glow" />
                <div className="loading-center-caption">
                  A NEW UNIVERSE AWAITS
                </div>
              </div>
      
              <div className="loading-bottom">
                <div className="loading-title">
                  ENTERING THE MOONIX UNIVERSE
                </div>
      
                <div className="loading-progress-row">
                  <div className="loading-progress">
                    <div
                      className="loading-progress-fill"
                      style={{ width: `${loadingProgress}%` }}
                    />
                  </div>
                  <span className="loading-percent">
                    {loadingProgress}%
                  </span>
                </div>
      
                <div className="loading-status">
                  <span className="loading-status-dot" />
                  INITIALIZING YOUR JOURNEY
                </div>
              </div>
            </main>
          );
        }
      
        return (
          <main className={`moonix-app evolution-${evolution} mf-skin-classic${pass.status.expires_at && pass.skinEnabled ? " moon-pass-active" : ""}`}>
            <div className="cosmic-background" />
            <div className="background-vignette" />
            <div className="background-stars" />
      
            <header className="header">
              <div className="brand">
                <div className="brand-logo">M</div>
                <div>
                  <h1>MOONIX</h1>
                  <p>{tr("THE MOON IS YOURS", "ЛУНА ТВОЯ")}</p>
                </div>
              </div>
      
              <div className="header-actions">
                <button type="button" className="language-toggle" onClick={() => { const next = language === "EN" ? "RU" : "EN"; setLanguage(next); localStorage.setItem("moonix-language", next); }} aria-label={language === "EN" ? "Switch to Russian" : "Switch to English"}>{language === "EN" ? "RU" : "EN"}</button>
                <button
                  type="button"
                  className={`sound-toggle ${soundEnabled ? "is-on" : ""}`}
                  onClick={toggleSound}
                  aria-pressed={soundEnabled}
                  aria-label={soundEnabled ? "Отключить музыку и звук нажатия" : "Включить музыку и звук нажатия"}
                  title={soundEnabled ? "Sound on" : "Sound off"}
                >
                  <span className="sound-toggle-icon" aria-hidden="true">{soundEnabled ? "♫" : "♪"}</span>
                  <span className="sound-toggle-label">{soundEnabled ? tr("SOUND ON", "ЗВУК ВКЛ") : tr("SOUND OFF", "ЗВУК ВЫКЛ")}</span>
                </button>
                <div className="level-badge">
                  <span>{tr("LEVEL", "УРОВЕНЬ")}</span>
                  <strong>{String(evolution).padStart(2, "0")}</strong>
                </div>
              </div>
            </header>
      
            <div className="user-panel">
              <div className="user-avatar">M</div>
              <div className="user-info">
                <strong>{player.username}</strong>
                <span>{evolutions[evolution - 1].name} {tr("collector", "коллекционер")}</span>
              </div>
              <div className="online-dot" />
            </div>
      
            <section className="balance-panel">
              <div>
                <span className="section-label">{tr("TOTAL BALANCE", "ОБЩИЙ БАЛАНС")}</span>
                <div className="balance-number">
                  {formatMP(points)} <span>MOON</span>
                </div>
                <div className="balance-caption">{tr("MOONIX POINTS", "ОЧКИ MOONIX")}</div>
              </div>
              <div className="balance-symbol">M</div>
            </section>
      
            {activeTab === "HOME" && (
              <>
                <section className="home-stage tab-enter tab-panel-home">
                  <div className="stage-atmosphere" />
                  <div className="scene-caption">
                    SOMEWHERE IN THE MOONIX UNIVERSE
                  </div>
                </section>
      
                <section className="coin-area tab-enter tab-panel-home" ref={coinAreaRef}>
                  <div className="coin-aura" />
                  <div className="coin-fog coin-fog-back" />
                  <div className="coin-orbit orbit-one" />
                  <div className="coin-orbit orbit-two" />
      
                  <button
                    className={`coin coin-level-${evolution}${pass.status.expires_at && pass.skinEnabled || bundle.equipped ? " coin-aurora" : ""}${bundle.equipped ? " coin-nebula" : ""}`}
                    onClick={(event) => { if (pass.active) setSparkBurst(n => n + 1); tap(event); }}
                    aria-label="Tap Moonix coin"
                  >
                    {true ? (
                      <>
                        <img className="coin-art" src={`/images/coin-${Math.min(evolution, 12)}.png`}
                          alt={`Moonix coin evolution ${evolution}`} draggable={false} />
                        {(pass.status.expires_at && pass.skinEnabled || bundle.equipped) && <span className="aurora-ink" aria-hidden="true"
                          style={{ maskImage: `url(/images/coin-${Math.min(evolution, 12)}.png)`, WebkitMaskImage: `url(/images/coin-${Math.min(evolution, 12)}.png)` }} />}
                        {bundle.equipped && <span className="nebula-stars" aria-hidden="true" style={{ maskImage: `url(/images/coin-${Math.min(evolution, 12)}.png)`, WebkitMaskImage: `url(/images/coin-${Math.min(evolution, 12)}.png)` }} />}
                        {pass.active && sparkBurst > 0 && <span key={sparkBurst} className="pass-sparks" aria-hidden="true">
                          {Array.from({ length: 12 }, (_, i) => <span key={i} style={{ transform: `rotate(${i * 30 + (sparkBurst % 3) * 8}deg)` }}><i /></span>)}
                        </span>}
                      </>
                    ) : (
                      <div className="coin-edge">
                        <div className="coin-face">
                          <div className="coin-rim">
                            <div className="coin-center">
                              <span className="coin-crown">✦</span>
                              <span className="coin-m">M</span>
                              <span className="coin-bottom">MOONIX</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </button>
      
                  {features.combo >= 2 && <div className="mf-combo" aria-live="off"><span>{tr("COMBO", "КОМБО")}</span><strong>×{features.combo}</strong></div>}
                  <div className="tap-feedback-layer" aria-hidden="true">
                    {floatingGains.map((gain) => (
                      <span
                        className="floating-gain"
                        key={gain.id}
                        style={{ left: gain.x, top: gain.y }}
                        onAnimationEnd={() => setFloatingGains((current) => current.filter((item) => item.id !== gain.id))}
                      >
                        +{formatMP(gain.amount)} MOON
                      </span>
                    ))}
                  </div>
      
                  <div className="coin-fog coin-fog-front" />
      
                  <div className="tap-message">{notice || "TAP TO MINE"}</div>
                  <div className="tap-subtitle">
                    +{formatMP(tapPower)} MOON PER TAP
                    {autoClickPower > 0 ? ` · AUTO +${formatMP(autoClickPower)} / 5 SEC` : ""}
                  </div>
                </section>
      
                <section className="energy-panel tab-enter tab-panel-home">
                  <div className="energy-top">
                    <div className="energy-title">
                      <span className="energy-icon">ϟ</span>
                      <span>{tr("ENERGY", "ЭНЕРГИЯ")}</span>
                    </div>
                    <strong>{energy} / {maxEnergy}</strong>
                  </div>
      
                  <div className="energy-track">
                    <div
                      className="energy-fill"
                      style={{ width: `${(energy / maxEnergy) * 100}%` }}
                    />
                  </div>
      
                  <div className="energy-bottom">
                    <span>{tr("ENERGY CORE LVL", "ЯДРО ЭНЕРГИИ")} {energyLevel}</span>
                    <span>{tr("+1 / 5 SEC", "+1 / 5 СЕК")}</span>
                  </div>
                  {videoStatus}
                  <button className="energy-ad-button" type="button" disabled={!rewardedReady || rewardedRemaining <= 0 || energy >= maxEnergy}
                    onClick={() => watchRewardedAd("energy")}>
                    {energy >= maxEnergy ? tr("Energy is full", "Энергия полная") : tr("Watch ad to refill energy", "Видео за полную энергию")} · {rewardedRemaining}/{REWARDED_LIMIT}
                  </button>
                </section>
                <TadsHomeBanner ru={language === "RU"} />
              </>
            )}
      
            {activeTab === "UPGRADE" && (
              <section className="upgrade-section tab-enter tab-panel-upgrade">
                <div className="upgrade-heading">
                  <div>
                    <span className="section-label">{tr("DEVELOP YOUR POWER", "РАЗВИВАЙ МОЩЬ")}</span>
                    <h2>{tr("UPGRADE CENTER", "ЦЕНТР УЛУЧШЕНИЙ")}</h2>
                  </div>
                </div>
      
                <div className="upgrade-card">
                  <div className="upgrade-icon">M</div>
                  <div className="upgrade-info">
                    <strong>{tr("COIN EVOLUTION", "ЭВОЛЮЦИЯ МОНЕТЫ")}</strong>
                    <span>{evolutions[evolution - 1].name}</span>
                    <small>
                      {nextEvolution
                        ? `${tr("NEXT", "ДАЛЕЕ")}: ${nextEvolution.name}`
                        : tr("FINAL EVOLUTION", "ФИНАЛЬНАЯ ЭВОЛЮЦИЯ")}
                    </small>
                  </div>
                  <button
                    className="buy-button"
                    disabled={!nextEvolution || points < nextEvolution.cost}
                    onClick={buyEvolution}
                  >
                    {nextEvolution ? `${formatMP(nextEvolution.cost)} MOON` : "MAX"}
                  </button>
                </div>
      
                <div className="upgrade-card">
                  <div className="upgrade-icon">✦</div>
                  <div className="upgrade-info">
                    <strong>{tr("TAP CORE", "ЯДРО ТАПА")}</strong>
                    <span>Level {tapLevel} · {formatMP(tapPower)} MOON per tap</span>
                    <small>
                      {nextTapCost !== null
                        ? `${tr("NEXT", "ДАЛЕЕ")}: ${formatMP(tapValues[tapLevel])} ${tr("MOON PER TAP", "MOON ЗА ТАП")}`
                        : "MAXIMUM POWER"}
                    </small>
                  </div>
                  <button
                    className="buy-button"
                    disabled={nextTapCost === null || points < nextTapCost}
                    onClick={buyTapUpgrade}
                  >
                    {nextTapCost !== null ? `${formatMP(nextTapCost)} MOON` : "MAX"}
                  </button>
                </div>
      
                <div className="upgrade-card upgrade-card-featured auto-miner-card">
                  <div className="upgrade-icon">◉</div>
                  <div className="upgrade-info">
                    <strong>{tr("AUTO MINER", "АВТОМАЙНЕР")}</strong>
                    <span>Level {autoClickLevel} · +{formatMP(autoClickPower)} MOON / 5 SEC</span>
                    <small>
                      {nextAutoClickCost !== null
                        ? `${tr("NEXT", "ДАЛЕЕ")}: +${formatMP(autoClickValues[autoClickLevel + 1])} MOON / 5 ${tr("SEC", "СЕК")}`
                        : "MAXIMUM AUTO POWER"}
                    </small>
                  </div>
                  <button
                    className="buy-button"
                    disabled={nextAutoClickCost === null || points < nextAutoClickCost}
                    onClick={buyAutoClickUpgrade}
                  >
                    {nextAutoClickCost !== null
                      ? `${formatMP(nextAutoClickCost)} MOON`
                      : "MAX"}
                  </button>
                </div>
      
                <div className="upgrade-card">
                  <div className="upgrade-icon">ϟ</div>
                  <div className="upgrade-info">
                    <strong>{tr("ENERGY CORE", "ЯДРО ЭНЕРГИИ")}</strong>
                    <span>Level {energyLevel} · {maxEnergy} capacity</span>
                    <small>{tr("+250 MAX ENERGY PER LEVEL", "+250 К МАКС. ЭНЕРГИИ ЗА УРОВЕНЬ")}</small>
                  </div>
                  <button
                    className="buy-button"
                    disabled={nextEnergyCost === null || points < nextEnergyCost}
                    onClick={buyEnergyUpgrade}
                  >
                    {nextEnergyCost !== null
                      ? `${formatMP(nextEnergyCost)} MOON`
                      : "MAX"}
                  </button>
                </div>
      
                <div className="evolution-list">
                  <span className="section-label">{tr("EVOLUTION COLLECTION", "КОЛЛЕКЦИЯ ЭВОЛЮЦИЙ")}</span>
                  <h2>{tr("15 COIN FORMS", "15 ФОРМ МОНЕТЫ")}</h2>
      
                  {evolutions.map((item, index) => (
                    <div
                      className={`evolution-row ${index < evolution ? "unlocked" : ""}`}
                      key={item.name}
                    >
                      <span className="evolution-number">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <div>
                        <strong>{item.name}</strong>
                        <small>{item.material}</small>
                      </div>
                      <span className="evolution-status">
                        {index < evolution ? tr("UNLOCKED", "ОТКРЫТО") : formatMP(item.cost) + " MOON"}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
      
            {activeTab === "EARN" && (
              <section className="upgrade-section tab-enter tab-panel-earn">
                <span className="section-label">{tr("GROW YOUR BALANCE", "УВЕЛИЧИВАЙ БАЛАНС")}</span>
                <h2>{tr("MOONIX EARN", "ЗАРАБОТОК MOONIX")}</h2>
      
                {videoStatus}
                <TadsTest ru={language === "RU"} productionState={videoState} lastResult={lastVideoResult}
                  liveReady={rewardedReady && rewardedRemaining > 0} onLive={() => watchRewardedAd("moon")} onRetry={retryAds} />
                <SponsorHub chest={chest} ru={language === "RU"} adReady={rewardedReady && rewardedRemaining > 0}
                  onChest={() => watchRewardedAd("chest")} />
                <AdsGramReward playerId={player.id} ru={language === "RU"} reward={amount => setPoints(current => current + amount)} />
                <div className="earn-summary-card">
                  <div className="earn-summary-orbit">
                    <span className="earn-summary-core">M</span>
                  </div>
                  <div>
                    <span className="earn-summary-label">{tr("REWARD HUB", "ЦЕНТР НАГРАД")}</span>
                    <strong>{tr("MORE MOON. MORE EVOLUTIONS.", "БОЛЬШЕ MOON. БОЛЬШЕ ЭВОЛЮЦИЙ.")}</strong>
                    <p>{tr("Complete partner tasks and turn your time into Moonix Points.", "Выполняй задания партнёров и получай очки Moonix.")}</p>
                  </div>
                </div>
      
                <div className="referral-panel">
                  <div className="referral-panel-top">
                    <div>
                      <span className="earn-summary-label">{tr("INVITE & EARN", "ПРИГЛАСИ И ЗАРАБОТАЙ")}</span>
                      <strong>{tr("BUILD THE MOONIX CREW", "СОБЕРИ КОМАНДУ MOONIX")}</strong>
                    </div>
                    <div className="referral-reward">+0.250 MOON</div>
                    <div className="referral-reward">+0.500 MOON</div>
                  </div>
                  <p>{tr("Invite a friend and both explorers receive a Moonix reward.", "Пригласи друга, и вы оба получите награду Moonix.")}</p>
                  <p>{tr("Invite a friend for +0.500 MOON each. Reach 3 referrals for +1.000 MOON, then 5 for +2.500 MOON.", "За друга — +0.500 MOON. За 3 приглашённых — +1.000 MOON, за 5 — +2.500 MOON.")}</p>
                  <div className="referral-link-box">{referralLink}</div>
                  <div className="referral-actions">
                    <button type="button" className="referral-action-button" onClick={copyReferralLink}>
                      {referralCopied ? tr("COPIED", "СКОПИРОВАНО") : tr("COPY LINK", "КОПИРОВАТЬ")}
                    </button>
                    <button type="button" className="referral-action-button referral-action-primary" onClick={shareReferralLink}>
                      {tr("INVITE FRIENDS", "ПРИГЛАСИТЬ ДРУЗЕЙ")}
                    </button>
                  </div>
                </div>
      
                {<div className="tads-earn-widget" aria-label="Sponsored offer">
                  <div id={"tads-container-" + TADS_WIDGET_ID} />
                  <span className="tads-earn-widget__hint">{tr("Loading offer…", "Загрузка предложения…")}</span>
                </div>}
      
                <div className="earn-task-list">
                  {[
                    ["WATCH & EARN", "Watch a rewarded video", "▶", "+0.250 MOON", "5 REWARDS / HOUR", ""],
                    ["TELEGRAM TASKS", "Subscribe to partner channels", "✦", "+0.500 MOON", "PARTNERS SOON", ""],
                    ["REFERRALS", "Invite friends to Moonix", "↗", "+0.250 MOON", "COMING SOON", ""],
                    ["BINANCE PARTNER", "Open the official referral page", "◈", "MP AFTER SETUP", "LINK ACTIVE · TRACKING PENDING", "https://www.binance.com/register?ref=440052362"],
                  ].map(([title, description, icon, reward, status, url]) => (
                    <div className="earn-task-card" key={title}>
                      <div className="earn-task-icon">{icon}</div>
                      <div className="earn-task-info">
                        <div className="earn-task-title-row">
                          <strong>{tr(title, ({ "WATCH & EARN": "СМОТРИ И ЗАРАБАТЫВАЙ", "TELEGRAM TASKS": "ЗАДАНИЯ TELEGRAM", "REFERRALS": "ПРИГЛАШЕНИЯ", "BINANCE PARTNER": "ПАРТНЁР BINANCE" } as Record<string, string>)[title] || title)}</strong>
                          <span>{reward}</span>
                        </div>
                        <p>{tr(description, ({ "Watch a rewarded video": "Посмотри видео за награду", "Subscribe to partner channels": "Подпишись на каналы партнёров", "Invite friends to Moonix": "Пригласи друзей в Moonix", "Open the official referral page": "Открой официальную страницу по ссылке" } as Record<string, string>)[description] || description)}</p>
                        <small>{tr(status, ({ "5 REWARDS / HOUR": "5 НАГРАД / ЧАС", "PARTNERS SOON": "СКОРО", "COMING SOON": "СКОРО", "LINK ACTIVE · TRACKING PENDING": "ССЫЛКА ДОСТУПНА" } as Record<string, string>)[status] || status)}</small>
                      </div>
                      {title === "WATCH & EARN" ? (
                        <button
                          type="button"
                          className="earn-task-button earn-task-link"
                          onClick={() => watchRewardedAd("moon")}
                          disabled={!rewardedReady || rewardedRemaining <= 0}
                        >
                          {rewardedReady ? `${tr("WATCH", "СМОТРЕТЬ")} ${rewardedRemaining}/5` : tr("LOADING", "ЗАГРУЗКА")}
                        </button>
                      ) : url ? (
                        <a
                          className="earn-task-button earn-task-link"
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          OPEN
                        </a>
                      ) : (
                        <button type="button" className="earn-task-button" disabled>
                          SOON
                        </button>
                      )}
                    </div>
                  ))}
                </div>
      
                <p className="earn-note">
                  Rewarded ads are ready when TADS has an available offer.
                </p>
                <MoonixFeatures features={features} evolution={evolution} name={player.username} points={points} rank={userRank} reward={amount => setPoints(p => p + amount)} ru={language === "RU"} />
              </section>
            )}
      
            {activeTab === "PASS" && <><MoonPassCard pass={pass} ru={language === "RU"} setBalance={setPoints} /><AuroraBundleCard bundle={bundle} ru={language === "RU"} /><SeasonPage premium={pass.active} features={features} ru={language === "RU"} reward={amount => setPoints(p => p + amount)} /></>}

            {activeTab === "RANK" && (
              <section className="upgrade-section rank-section tab-enter tab-panel-rank">
                <span className="section-label">{tr("MOONIX COMMUNITY", "СООБЩЕСТВО MOONIX")}</span>
                <h2>{tr("LEADERBOARD", "ТАБЛИЦА ЛИДЕРОВ")}</h2>
      
                <WeeklyRank ru={language === "RU"} />
                <div className="rank-summary">
                  <div className="rank-summary-icon">♛</div>
                  <div>
                    <span>{tr("YOUR CURRENT RANK", "ТВОЁ МЕСТО")}</span>
                    <strong>#{userRank}</strong>
                  </div>
                  <div className="rank-summary-points">
                    <span>{tr("BALANCE", "БАЛАНС")}</span>
                    <strong>{formatMP(points)} MOON</strong>
                  </div>
                </div>
      
                <div className="leaderboard-list">
                  {leaderboard.map((entry) => (
                    <div
                      className={`leaderboard-row ${entry.isUser ? "leaderboard-row-user" : ""}${entry.bundleBadge || (entry.isUser && bundle.owned) ? " bundle-frame" : ""}`}
                      key={entry.name}
                    >
                      <span className={`leaderboard-place place-${entry.rank}`}>
                        {entry.rank <= 3 ? ["♛", "②", "③"][entry.rank - 1] : entry.rank}
                      </span>
                      <span className={`rank-coin-preview rank-coin-${entry.isUser ? pass.equippedCoin : (entry.equippedCoin ?? "classic")}`} aria-hidden="true">
                        <img src={`/images/coin-${Math.min(12, Math.max(1, entry.isUser ? evolution : (entry.evolution ?? 1)))}.png`} alt="" />
                      </span>
                      <div className="leaderboard-player">
                        <strong><span className={entry.passBadge || (entry.isUser && pass.status.expires_at) ? "pass-gold-name" : undefined}>{entry.name}</span> {(entry.bundleBadge || (entry.isUser && bundle.owned)) && <span className="bundle-rank-mark">✧</span>} {(entry.passBadge || (entry.isUser && pass.status.expires_at)) && <span className="rank-pass-badge" title="Moonix Pass">♛ PASS</span>}</strong>
                        <small>{entry.isUser ? tr("YOU", "ТЫ") : tr("PLAYER", "ИГРОК")} · {language === "RU" ? "Монета" : "Coin"} Lv. {entry.isUser ? evolution : (entry.evolution ?? 1)}</small>
                      </div>
                      <span className="leaderboard-score">{formatMP(entry.points)} MOON</span>
                    </div>
                  ))}
                </div>
      
                <p className="rank-note">{tr("Ranking updates automatically with your Moonix Points.", "Рейтинг обновляется автоматически по очкам Moonix.")}</p>
              </section>
            )}
      
            <nav className="bottom-nav">
              {["HOME", "EARN", "UPGRADE", "PASS", "RANK"].map((tab) => (
                <button
                  key={tab}
                  className={`nav-button ${activeTab === tab ? "active" : ""}`}
                  onClick={() => {
                    setActiveTab(tab);
                    setNotice("");
                  }}
                >
                  <span className="nav-icon">
                    <NavIcon tab={tab as NavTab} />
                  </span>
                  <span>{tr(tab, tab === "HOME" ? "ГЛАВНАЯ" : tab === "EARN" ? "ЗАРАБОТОК" : tab === "UPGRADE" ? "УЛУЧШЕНИЯ" : tab === "PASS" ? "ПРОПУСК" : "РАНГ")}</span>
                </button>
              ))}
            </nav>
      
            <footer>MOONIX UNIVERSE © 2026</footer>
          </main>
        );
      }
      
      export default App;
      
     
     
    
    
   
   
  
  
 
 
