          import { useEffect, useRef, useState, type MouseEvent } from "react";
          import "./App.css";
 import PremiumShop from "./PremiumShop";
          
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
                  init: (options: { placement: number; type: "STATIC" | "FULLSCREEN_REWARDED"; onAdsNotFound?: () => void; onShowReward?: (adId: string | number) => void }) => Promise<{ loadAd: () => Promise<void>; showAd: () => void }>;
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
                };
              };
            }
          }
          
          const evolutions = [
            { name: "Dark Metal", cost: 0, material: "Black steel" },
            { name: "Chrome", cost: 5000, material: "Polished chrome" },
            { name: "Gold", cost: 20000, material: "Brushed gold" },
            { name: "Obsidian", cost: 75000, material: "Black obsidian" },
            { name: "Amethyst", cost: 250000, material: "Purple crystal" },
            { name: "Galaxy", cost: 750000, material: "Cosmic platinum" },
            { name: "Phantom", cost: 2000000, material: "Spectral metal" },
            { name: "Quantum", cost: 6000000, material: "Quantum alloy" },
            { name: "Eclipse", cost: 15000000, material: "Eclipse titanium" },
            { name: "Dark Matter", cost: 40000000, material: "Dark matter" },
            { name: "Plasma", cost: 100000000, material: "Plasma core" },
            { name: "Titan", cost: 250000000, material: "Titanium" },
            { name: "Relic", cost: 600000000, material: "Ancient cosmic alloy" },
            { name: "Celestial", cost: 1500000000, material: "Celestial metal" },
            { name: "Moonix Prime", cost: 4000000000, material: "Prime matter" },
          ];
          
          const tapCosts = [
            0, 500, 2000, 7500, 20000,
            60000, 150000, 400000, 1000000, 2500000,
          ];
          
          const tapValues = [1, 2, 4, 7, 12, 20, 32, 50, 80, 125];
          
          const energyCosts = [
            0, 1000, 3500, 10000, 25000,
            60000, 150000, 400000, 1000000, 2500000,
          ];
          
          const autoClickCosts = [
            3000, 10000, 25000, 60000, 150000,
            400000, 1000000, 2500000, 6000000, 15000000,
          ];
          
          const autoClickValues = [0, 1, 2, 4, 7, 12, 20, 32, 50, 80, 125];
          const AUTO_CLICK_INTERVAL = 5000;
          
          type LeaderboardEntry = {
            name: string;
            points: number;
            isUser?: boolean;
          };
          
          const leaderboardSeed: LeaderboardEntry[] = [
            { name: "LUNAR WOLF", points: 8420 },
            { name: "NOVA SEEKER", points: 6240 },
            { name: "VOID WALKER", points: 4875 },
            { name: "ASTRA PRIME", points: 3510 },
            { name: "ORBITAL MIND", points: 2240 },
            { name: "DARK COMET", points: 1180 },
            { name: "STAR FORGER", points: 640 },
            { name: "PHANTOM MOON", points: 230 },
          ];
          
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
          const SUPABASE_URL = "https://cfdsthurjnxzgfvrsmnb.supabase.co";
          const SUPABASE_KEY = "sb_publishable_FkipnSZoIf11rTobH-G7ow_PLyAPV0n";
          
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
          
          const supabaseHeaders = {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${SUPABASE_KEY}`,
            "Content-Type": "application/json",
          };
          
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
          
          type NavTab = "HOME" | "EARN" | "UPGRADE" | "RANK";
          
          function NavIcon({ tab }: { tab: NavTab }) {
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
         const [language, setLanguage] = useState<"EN" | "RU">("EN");
         const tr = (en: string, ru: string) => (language === "RU" ? ru : en);
       const taskRu: Record<string, string> = {
         "WATCH & EARN": "СМОТРИ И ЗАРАБАТЫВАЙ",
         "Watch a rewarded video": "Посмотри рекламу и получи награду",
         "5 REWARDS / HOUR": "5 НАГРАД В ЧАС",
         "TELEGRAM TASKS": "ЗАДАНИЯ TELEGRAM",
         "Subscribe to partner channels": "Подпишись на каналы партнёров",
         "PARTNERS SOON": "ПАРТНЁРЫ СКОРО",
         "REFERRALS": "РЕФЕРАЛЫ",
         "Invite friends to Moonix": "Приглашай друзей в MOONIX",
         "COMING SOON": "СКОРО",
         "BINANCE PARTNER": "ПАРТНЁР BINANCE",
         "Open the official referral page": "Открой официальную реферальную страницу",
         "LINK ACTIVE · TRACKING PENDING": "ССЫЛКА АКТИВНА · ОТСЛЕЖИВАНИЕ СКОРО",
         "MP AFTER SETUP": "MOON ПОСЛЕ НАСТРОЙКИ",
       };
            const [notice, setNotice] = useState("");
            const [soundEnabled, setSoundEnabled] = useState(() => {
              try {
                return localStorage.getItem(SOUND_PREF_KEY) === "true";
              } catch {
                return false;
              }
            });
            const [floatingGains, setFloatingGains] = useState<FloatingGain[]>([]);
            const [remoteReady, setRemoteReady] = useState(false);
            const [autoClickCloudReady, setAutoClickCloudReady] = useState(false);
            const [remoteLeaderboard, setRemoteLeaderboard] = useState<LeaderboardEntry[]>([]);
            const [referralCopied, setReferralCopied] = useState(false);
            const [player] = useState<TelegramIdentity>(() => getTelegramIdentity());
            const coinAreaRef = useRef<HTMLElement | null>(null);
            const floatingGainIdRef = useRef(0);
            const audioContextRef = useRef<AudioContext | null>(null);
            const masterGainRef = useRef<GainNode | null>(null);
            const musicTimerRef = useRef<number | null>(null);
          const rewardedControllerRef = useRef<{ showAd: () => void } | null>(null);
          const [rewardedReady, setRewardedReady] = useState(false);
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
          
            const tapPower = tapValues[tapLevel - 1];
            const autoClickPower = autoClickValues[autoClickLevel];
          const rewardedRemaining = Math.max(0, REWARDED_LIMIT - rewardedUsage.length);
          
            const ensureAudioContext = () => {
              let context = audioContextRef.current;
              if (!context || context.state === "closed") {
                context = new AudioContext();
                const master = context.createGain();
                master.gain.value = soundEnabled ? 0.24 : 0.0001;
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
          
            const playTapSound = () => {
              if (!soundEnabled) return;
              const context = ensureAudioContext();
              if (context.state === "suspended") void context.resume().catch(() => undefined);
              if (musicTimerRef.current === null) startAmbientMusic(context);
              const master = masterGainRef.current;
              if (!master) return;
          
              const now = context.currentTime;
              [740, 1110].forEach((frequency, index) => {
                const oscillator = context.createOscillator();
                const volume = context.createGain();
                oscillator.type = "sine";
                oscillator.frequency.setValueAtTime(frequency, now);
                oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.35, now + 0.11);
                volume.gain.setValueAtTime(0.0001, now);
                volume.gain.exponentialRampToValueAtTime(index === 0 ? 0.11 : 0.07, now + 0.012);
                volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
                oscillator.connect(volume);
                volume.connect(master);
                oscillator.start(now);
                oscillator.stop(now + 0.24);
              });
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
                const context = ensureAudioContext();
                const master = masterGainRef.current;
                if (master) {
                  master.gain.cancelScheduledValues(context.currentTime);
                  master.gain.setTargetAtTime(0.24, context.currentTime, 0.12);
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
            }, [activeTab, rewardedUsage.length]);
         
             useEffect(() => {
              if (activeTab !== "EARN") return;
        
              let cancelled = false;
              let attempts = 0;
        
              const timer = window.setInterval(() => {
                if (!window.tads?.ads) {
                  attempts += 1;
                  if (attempts >= 40) window.clearInterval(timer);
                  return;
                }
        
                window.clearInterval(timer);
                window.tads.ads.init({
                  placement: TADS_REWARDED_WIDGET_ID,
                  type: "FULLSCREEN_REWARDED",
                  onShowReward: () => {
                    if (!cancelled && rewardedUsage.length < REWARDED_LIMIT) {
                      const now = Date.now();
                      setRewardedUsage((current) => {
                        const recent = [...current, now].filter((time) => now - time < REWARDED_WINDOW_MS);
                        localStorage.setItem(REWARDED_USAGE_KEY, JSON.stringify(recent));
                        return recent;
                      });
                      setPoints((current) => current + REWARDED_REWARD);
                      setNotice("+0.250 MOON REWARD RECEIVED");
                    }
                  },
                  onAdsNotFound: () => setRewardedReady(false),
                }).then((controller) => {
                  if (cancelled) return;
                  rewardedControllerRef.current = controller;
                  setRewardedReady(true);
                }).catch(() => setRewardedReady(false));
              }, 250);
        
              return () => {
                window.clearInterval(timer);
                rewardedControllerRef.current = null;
                setRewardedReady(false);
              };
            }, [activeTab]);
        
            const watchRewardedAd = () => {
              if (!rewardedControllerRef.current) {
                setNotice("AD NOT READY YET");
                return;
              }
        
              rewardedControllerRef.current.showAd();
            };
        
            useEffect(() => {
              const webApp = window.Telegram?.WebApp;
              webApp?.ready();
              webApp?.expand();
          
              const loadCloudSave = async () => {
                try {
                  const playerQuery = `${SUPABASE_URL}/rest/v1/players?telegram_id=eq.${encodeURIComponent(player.id)}`;
                  let response = await fetch(
                    `${playerQuery}&select=*,auto_click_level`,
                    { headers: supabaseHeaders }
                  );
                  const supportsAutoClick = response.ok;
                  if (!response.ok) {
                    response = await fetch(`${playerQuery}&select=*`, {
                      headers: supabaseHeaders,
                    });
                  }
                  const rows = await response.json();
                  const cloudSave = rows[0];
                  setAutoClickCloudReady(supportsAutoClick);
          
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
                  setRemoteReady(true);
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
                  const response = await fetch(
                    `${SUPABASE_URL}/rest/v1/players?select=telegram_id,username,points&order=points.desc&limit=50`,
                    { headers: supabaseHeaders }
                  );
                  if (!response.ok) return;
                  const rows = await response.json();
                  setRemoteLeaderboard(
                    rows.map((row: { telegram_id: string; username: string; points: number }) => ({
                      name: row.username || "MOONIX EXPLORER",
                      points: Number(row.points) || 0,
                      isUser: row.telegram_id === player.id,
                    }))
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
                  await fetch(`${SUPABASE_URL}/rest/v1/players`, {
                    method: "POST",
                    headers: {
                      ...supabaseHeaders,
                      Prefer: "resolution=merge-duplicates,return=minimal",
                    },
                    body: JSON.stringify({
                      telegram_id: player.id,
                      username: player.username,
                      points,
                      energy,
                      max_energy: maxEnergy,
                      tap_level: tapLevel,
                      energy_level: energyLevel,
                      evolution,
                      updated_at: new Date().toISOString(),
                      ...(autoClickCloudReady ? { auto_click_level: autoClickLevel } : {}),
                    }),
                  });
                } catch {
                  // LocalStorage remains the offline fallback.
                }
              };
          
              saveCloudPlayer();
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
              setPoints((current) => current + tapPower);
              setEnergy((current) => current - 1);
              setNotice(`+${tapPower} MP`);
            };
          
            const buyTapUpgrade = () => {
              if (tapLevel >= tapCosts.length) {
                setNotice("TAP CORE MAX LEVEL");
                return;
              }
          
              const cost = tapCosts[tapLevel];
          
              if (points < cost) {
                setNotice("NOT ENOUGH MP");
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
                setNotice("NOT ENOUGH MP");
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
                setNotice("NOT ENOUGH MP");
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
                setNotice("NOT ENOUGH MP");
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
            const leaderboardSource = remoteLeaderboard.length > 0
              ? remoteLeaderboard
              : [...leaderboardSeed, {
              name: "MOONIX EXPLORER",
              points,
              isUser: true,
            }];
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
                        {tr("THE MOON IS YOURS", "ЛУНА ТВОЯ")}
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
                      {tr("ENTERING THE MOONIX UNIVERSE", "ВХОД ВО ВСЕЛЕННУЮ MOONIX")}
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
                      {tr("INITIALIZING YOUR JOURNEY", "ПОДГОТОВКА ПУТЕШЕСТВИЯ")}
                    </div>
                  </div>
                </main>
              );
            }
          
            return (
              <main className={`moonix-app evolution-${evolution}`}>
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
                    <button type="button" className="language-toggle" onClick={() => setLanguage((current) => (current === "EN" ? "RU" : "EN"))} aria-label="Change language">
                      {language}
                    </button>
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
                    <span>{evolutions[evolution - 1].name} collector</span>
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
                        {tr("SOMEWHERE IN THE MOONIX UNIVERSE", "ГДЕ-ТО ВО ВСЕЛЕННОЙ MOONIX")}
                      </div>
                    </section>
          
                    <section className="coin-area tab-enter tab-panel-home" ref={coinAreaRef}>
                      <div className="coin-aura" />
                      <div className="coin-fog coin-fog-back" />
                      <div className="coin-orbit orbit-one" />
                      <div className="coin-orbit orbit-two" />
          
                      <button
                        className={`coin coin-level-${evolution}`}
                        onClick={tap}
                        aria-label="Tap Moonix coin"
                      >
                        {evolution <= 12 ? (
                          <img
                            className="coin-art"
                            src={`/images/coin-${evolution}.png`}
                            alt={`Moonix coin evolution ${evolution}`}
                            draggable={false}
                          />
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
          
                      <div className="tap-message">{notice || tr("TAP TO MINE", "ЖМИ, ЧТОБЫ ДОБЫВАТЬ")}</div>
                      <div className="tap-subtitle">
                        +{formatMP(tapPower)} MOON {tr("PER TAP", "ЗА ТАП")}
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
                        <span>ENERGY CORE LVL {energyLevel}</span>
                        <span>+1 / 5 SEC</span>
                      </div>
                    </section>
                  </>
                )}
          
                {activeTab === "UPGRADE" && (
                  <section className="upgrade-section tab-enter tab-panel-upgrade">
                    <div className="upgrade-heading">
                      <div>
                        <span className="section-label">{tr("DEVELOP YOUR POWER", "РАЗВИВАЙ МОЩЬ")}</span>
                        <h2>{tr("UPGRADE CENTER", "ЦЕНТР УЛУЧШЕНИЙ")}</h2>
                   <PremiumShop />
                      </div>
                    </div>
          
                    <div className="upgrade-card">
                      <div className="upgrade-icon">M</div>
                      <div className="upgrade-info">
                        <strong>{tr("COIN EVOLUTION", "ЭВОЛЮЦИЯ МОНЕТЫ")}</strong>
                        <span>{evolutions[evolution - 1].name}</span>
                        <small>
                          {nextEvolution
                            ? `NEXT: ${nextEvolution.name}`
                            : "FINAL EVOLUTION"}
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
                        <span>Level {tapLevel} · {tapPower} MP per tap</span>
                        <small>
                          {nextTapCost !== null
                            ? `NEXT: ${tapValues[tapLevel]} MP PER TAP`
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
                        <span>Level {autoClickLevel} · +{autoClickPower} MP / 5 SEC</span>
                        <small>
                          {nextAutoClickCost !== null
                            ? `NEXT: +${autoClickValues[autoClickLevel + 1]} MP / 5 SEC`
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
                        <small>+250 MAX ENERGY PER LEVEL</small>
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
                            {index < evolution ? "UNLOCKED" : formatMP(item.cost) + " MOON"}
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
          
                    <div className="earn-summary-card">
                      <div className="earn-summary-orbit">
                        <span className="earn-summary-core">M</span>
                      </div>
                      <div>
                        <span className="earn-summary-label">{tr("REWARD HUB", "ЦЕНТР НАГРАД")}</span>
                        <strong>{tr("MORE MP. MORE MOON.", "БОЛЬШЕ MOON. БОЛЬШЕ ВОЗМОЖНОСТЕЙ.")}</strong>
                        <p>{tr("Complete partner tasks and turn your time into Moonix Points.", "Выполняй задания партнёров и превращай время в MOON.")}</p>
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
                      <p>{tr("Invite a friend and both explorers receive a Moonix reward.", "Пригласи друга — награда будет у вас обоих.")}</p>
                      <p>Invite a friend for +0.500 MOON each. Reach 3 referrals for +1.000 MOON, then 5 for +2.500 MOON.</p>
                      <div className="referral-link-box">{referralLink}</div>
                      <div className="referral-actions">
                        <button type="button" className="referral-action-button" onClick={copyReferralLink}>
                          {referralCopied ? tr("COPIED", "СКОПИРОВАНО") : tr("COPY LINK", "КОПИРОВАТЬ ССЫЛКУ")}
                        </button>
                        <button type="button" className="referral-action-button referral-action-primary" onClick={shareReferralLink}>
                          INVITE FRIENDS
                        </button>
                      </div>
                    </div>
          
                    <div className="tads-earn-widget" aria-label="Sponsored offer">
                      <div id={"tads-container-" + TADS_WIDGET_ID} />
                      <span className="tads-earn-widget__hint">{tr("Loading offer…", "Загрузка рекламы…")}</span>
                    </div>
          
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
                              <strong>{language === "RU" ? taskRu[title] || title : title}</strong>
                              <span>{reward}</span>
                            </div>
                            <p>{language === "RU" ? taskRu[description] || description : description}</p>
                            <small>{language === "RU" ? taskRu[status] || status : status}</small>
                          </div>
                          {title === "WATCH & EARN" ? (
                            <button
                              type="button"
                              className="earn-task-button earn-task-link"
                              onClick={watchRewardedAd}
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
                      Rewards will activate after AdsGram and partner verification are connected.
                    </p>
                  </section>
                )}
          
                {activeTab === "RANK" && (
                  <section className="upgrade-section rank-section tab-enter tab-panel-rank">
                    <span className="section-label">{tr("MOONIX COMMUNITY", "СООБЩЕСТВО MOONIX")}</span>
                    <h2>{tr("LEADERBOARD", "ТАБЛИЦА ЛИДЕРОВ")}</h2>
          
                    <div className="rank-summary">
                      <div className="rank-summary-icon">♛</div>
                      <div>
                        <span>{tr("YOUR CURRENT RANK", "ТВОЁ МЕСТО")}</span>
                        <strong>#{userRank}</strong>
                      </div>
                      <div className="rank-summary-points">
                        <span>BALANCE</span>
                        <strong>{formatMP(points)} MP</strong>
                      </div>
                    </div>
          
                    <div className="leaderboard-list">
                      {leaderboard.map((entry) => (
                        <div
                          className={`leaderboard-row ${entry.isUser ? "leaderboard-row-user" : ""}`}
                          key={entry.name}
                        >
                          <span className={`leaderboard-place place-${entry.rank}`}>
                            {entry.rank <= 3 ? ["♛", "②", "③"][entry.rank - 1] : entry.rank}
                          </span>
                          <div className="leaderboard-player">
                            <strong>{entry.name}</strong>
                            <small>{entry.isUser ? "YOU · MOONIX EXPLORER" : "MOONIX EXPLORER"}</small>
                          </div>
                          <span className="leaderboard-score">{formatMP(entry.points)} MOON</span>
                        </div>
                      ))}
                    </div>
          
                    <p className="rank-note">Ranking updates automatically with your Moonix Points.</p>
                  </section>
                )}
          
                <nav className="bottom-nav">
                  {["HOME", "EARN", "UPGRADE", "RANK"].map((tab) => (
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
                      <span>{tr(tab, tab === "HOME" ? "ГЛАВНАЯ" : tab === "EARN" ? "ЗАРАБОТОК" : tab === "UPGRADE" ? "УЛУЧШЕНИЯ" : "РАНГ")}</span>
                    </button>
                  ))}
                </nav>
          
                <footer>MOONIX UNIVERSE © 2026</footer>
              </main>
            );
          }
          
          export default App;
          
         
         
        
        
       
       
      
      
     
     
    
    
   
   
  
  
 
 
