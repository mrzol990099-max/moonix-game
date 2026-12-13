import { useEffect, useRef, useState, type MouseEvent } from "react";
import "./App.css";

declare global {
  interface Window {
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
  0, 2500, 10000, 35000, 100000,
  300000, 900000, 2500000, 7000000, 20000000,
];

const tapValues = [1, 2, 4, 7, 12, 20, 32, 50, 80, 125];

const energyCosts = [
  0, 5000, 18000, 60000, 180000,
  500000, 1500000, 4000000, 12000000, 30000000,
];

const autoClickCosts = [
  10000, 35000, 100000, 300000, 900000,
  2500000, 7000000, 20000000, 60000000, 150000000,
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
