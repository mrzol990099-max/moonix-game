  import { Bot, InlineKeyboard, webhookCallback } from "grammy";
  
  declare const process: {
    env: Record<string, string | undefined>;
  };
  
  const BOT_TOKEN = process.env.BOT_TOKEN;
  const BOT_USERNAME = process.env.BOT_USERNAME || "moonix_game_bot";
  const MOONIX_APP_URL = process.env.MOONIX_APP_URL || "https://your-moonix-app.vercel.app";
  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
  
  if (!BOT_TOKEN || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("BOT_TOKEN, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  }
  
  const bot = new Bot(BOT_TOKEN);
  const DAILY_REWARD = 100; // 0.100 MOON
  const REFERRAL_REWARD = 500; // 0.500 MOON
  const REFERRAL_BONUS_3 = 1000; // 1.000 MOON
  const REFERRAL_BONUS_5 = 2500; // 2.500 MOON
  
  function formatMoonix(value: number) {
    return (value / 1000).toFixed(3);
  }
  
  type BotUser = {
    telegram_id: number;
    username: string | null;
    first_name: string | null;
    referred_by: number | null;
    referrals_count: number;
    referral_bonus_3_claimed: boolean;
    referral_bonus_5_claimed: boolean;
    daily_claimed_at: string | null;
  };
  
  function escapeHtml(value: string) {
    return value.replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    }[character] || character));
  }
  
  function appKeyboard() {
    return new InlineKeyboard()
      .webApp("🌙 Open Moonix", MOONIX_APP_URL)
      .row()
      .text("🎁 Daily bonus", "daily")
      .text("👥 Referrals", "referrals")
      .row()
      .text("👤 My profile", "profile")
      .text("❔ Help", "help");
  }
  
  async function supabase(path: string, init: RequestInit = {}) {
    return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY!,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
        ...(init.headers || {}),
      },
    });
  }
  
  async function getBotUser(telegramId: number): Promise<BotUser | null> {
    const response = await supabase(
      `bot_users?telegram_id=eq.${telegramId}&select=*`
    );
    if (!response.ok) throw new Error(`bot_users read failed: ${response.status}`);
    const rows = await response.json() as BotUser[];
    return rows[0] || null;
  }
  
  async function addPlayerPoints(telegramId: number, amount: number) {
    const read = await supabase(
      `players?telegram_id=eq.${telegramId}&select=points`
    );
    if (!read.ok) return false;
    const rows = await read.json() as Array<{ points: number }>;
    if (!rows[0]) {
      const created = await supabase("players", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({
          telegram_id: String(telegramId),
          username: "MOONIX EXPLORER",
          points: amount,
          energy: 1000,
          max_energy: 1000,
          tap_level: 1,
          energy_level: 1,
          evolution: 1,
          updated_at: new Date().toISOString(),
        }),
      });
      return created.ok;
    }
  
    const currentPoints = Number(rows[0].points) || 0;
    const update = await supabase(`players?telegram_id=eq.${telegramId}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ points: currentPoints + amount, updated_at: new Date().toISOString() }),
    });
    return update.ok;
  }
  
  async function applyReferralReward(telegramId: number, referredBy: number, referrer: BotUser) {
    const newReferralCount = (referrer.referrals_count || 0) + 1;
    const getsThreeBonus = newReferralCount >= 3 && !referrer.referral_bonus_3_claimed;
    const getsFiveBonus = newReferralCount >= 5 && !referrer.referral_bonus_5_claimed;
    const milestoneBonus = getsFiveBonus
      ? REFERRAL_BONUS_5
      : getsThreeBonus
        ? REFERRAL_BONUS_3
        : 0;
  
    const updated = await supabase(`bot_users?telegram_id=eq.${referredBy}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        referrals_count: newReferralCount,
        ...(getsThreeBonus ? { referral_bonus_3_claimed: true } : {}),
        ...(getsFiveBonus ? { referral_bonus_5_claimed: true } : {}),
        updated_at: new Date().toISOString(),
      }),
    });
    if (!updated.ok) return false;
  
    const referrerRewarded = await addPlayerPoints(referredBy, REFERRAL_REWARD + milestoneBonus);
    const invitedRewarded = await addPlayerPoints(telegramId, REFERRAL_REWARD);
    return referrerRewarded && invitedRewarded;
  }
  
  async function registerUser(ctx: { from?: { id: number; username?: string; first_name?: string }; match?: string }) {
    if (!ctx.from) return null;
  
    const telegramId = ctx.from.id;
    const payload = ctx.match?.trim() || "";
    const referralMatch = payload.match(/^ref_(\d+)$/);
    const referredBy = referralMatch ? Number(referralMatch[1]) : null;
    const validReferrer = referredBy && referredBy !== telegramId
      ? await getBotUser(referredBy)
      : null;
    const existing = await getBotUser(telegramId);
    if (existing) {
      if (!existing.referred_by && validReferrer && referredBy) {
        await supabase(`bot_users?telegram_id=eq.${telegramId}`, {
          method: "PATCH",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({ referred_by: referredBy, updated_at: new Date().toISOString() }),
        });
        await applyReferralReward(telegramId, referredBy, validReferrer);
      }
      return existing;
    }
  
    const user: BotUser = {
      telegram_id: telegramId,
      username: ctx.from.username || null,
      first_name: ctx.from.first_name || null,
      referred_by: validReferrer ? referredBy : null,
      referrals_count: 0,
      referral_bonus_3_claimed: false,
      referral_bonus_5_claimed: false,
      daily_claimed_at: null,
    };
  
    const created = await supabase("bot_users", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(user),
    });
    if (!created.ok) throw new Error(`bot_users write failed: ${created.status}`);
  
    if (validReferrer && referredBy) await applyReferralReward(telegramId, referredBy, validReferrer);
  
    return user;
  }
  
  async function claimDaily(telegramId: number) {
    const user = await getBotUser(telegramId);
    if (!user) return { ok: false, reason: "missing" as const };
  
    const today = new Date().toISOString().slice(0, 10);
    const lastClaim = user.daily_claimed_at
      ? new Date(user.daily_claimed_at).toISOString().slice(0, 10)
      : "";
    if (today === lastClaim) return { ok: false, reason: "claimed" as const };
  
    const rewarded = await addPlayerPoints(telegramId, DAILY_REWARD);
    if (!rewarded) return { ok: false, reason: "open_app" as const };
  
    await supabase(`bot_users?telegram_id=eq.${telegramId}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ daily_claimed_at: new Date().toISOString(), updated_at: new Date().toISOString() }),
    });
    return { ok: true, amount: DAILY_REWARD };
  }
  
  async function profileText(telegramId: number) {
    const user = await getBotUser(telegramId);
    const playerResponse = await supabase(`players?telegram_id=eq.${telegramId}&select=points`);
    const playerRows = playerResponse.ok ? await playerResponse.json() as Array<{ points: number }> : [];
    const points = Number(playerRows[0]?.points) || 0;
    return [
      "<b>YOUR MOONIX PROFILE</b>",
      "",
      `💎 Balance: <b>${formatMoonix(points)} MOON</b>`,
      `👥 Referrals: <b>${user?.referrals_count || 0}</b>`,
      "",
      "Open the app to mine, upgrade and evolve your coin.",
    ].join("\n");
  }
  
  async function referralText(telegramId: number) {
    const user = await getBotUser(telegramId);
    const link = `https://t.me/${BOT_USERNAME}?start=ref_${telegramId}`;
    return [
      "<b>MOONIX REFERRALS</b>",
      "",
      "Invite explorers and grow the Moonix universe together.",
      "",
      `👥 Your referrals: <b>${user?.referrals_count || 0}</b>`,
      `🎁 Reward: <b>${formatMoonix(REFERRAL_REWARD)} MOON</b> for you and your friend`,
      `🏆 3 referrals: <b>+${formatMoonix(REFERRAL_BONUS_3)} MOON</b>`,
      `🚀 5 referrals: <b>+${formatMoonix(REFERRAL_BONUS_5)} MOON</b>`,
      "",
      `<code>${link}</code>`,
    ].join("\n");
  }
  
  const welcomeText = (name: string) => [
    `<b>WELCOME TO MOONIX, ${escapeHtml(name.toUpperCase())}.</b>`,
    "",
    "A new mining universe is waiting for you.",
    "Tap the coin, unlock evolutions, build your Auto Miner and rise on the leaderboard.",
    "",
    "<i>The moon is yours.</i>",
  ].join("\n");
  
  bot.command("start", async (ctx) => {
    await registerUser(ctx);
    await ctx.reply(welcomeText(ctx.from?.first_name || "Explorer"), {
      parse_mode: "HTML",
      reply_markup: appKeyboard(),
      link_preview_options: { is_disabled: true },
    });
  });
  
  bot.command("help", async (ctx) => {
    await ctx.reply(
      "<b>MOONIX COMMAND CENTER</b>\n\n/start — open your Moonix dashboard\n/daily — claim your daily reward\n/referral — invite friends\n/profile — view your stats\n\nNeed help? Contact the Moonix support team.",
      { parse_mode: "HTML", reply_markup: appKeyboard() }
    );
  });
  
  bot.command("daily", async (ctx) => {
    await registerUser(ctx);
    const result = await claimDaily(ctx.from.id);
    const message = result.ok
      ? `🎁 <b>DAILY REWARD CLAIMED</b>\n\n+${formatMoonix(result.amount)} MOON has been added to your balance.`
      : result.reason === "claimed"
        ? "🌙 You already claimed today's reward. Come back tomorrow."
        : "Open Moonix once to create your player profile, then claim your daily reward here.";
    await ctx.reply(message, { parse_mode: "HTML", reply_markup: appKeyboard() });
  });
  
  bot.command("referral", async (ctx) => {
    await registerUser(ctx);
    await ctx.reply(await referralText(ctx.from.id), {
      parse_mode: "HTML",
      reply_markup: appKeyboard(),
      link_preview_options: { is_disabled: true },
    });
  });
  
  bot.command("profile", async (ctx) => {
    await registerUser(ctx);
    await ctx.reply(await profileText(ctx.from.id), {
      parse_mode: "HTML",
      reply_markup: appKeyboard(),
    });
  });
  
  bot.callbackQuery("daily", async (ctx) => {
    await ctx.answerCallbackQuery();
    const result = await claimDaily(ctx.from.id);
    const message = result.ok
      ? `🎁 <b>DAILY REWARD CLAIMED</b>\n\n+${formatMoonix(result.amount)} MOON added to your Moonix balance.`
      : result.reason === "claimed"
        ? "🌙 Already claimed today. Come back tomorrow."
        : "Open Moonix once first, then claim the reward here.";
    await ctx.reply(message, { parse_mode: "HTML", reply_markup: appKeyboard() });
  });
  
  bot.callbackQuery("referrals", async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(await referralText(ctx.from.id), {
      parse_mode: "HTML",
      reply_markup: appKeyboard(),
      link_preview_options: { is_disabled: true },
    });
  });
  
  bot.callbackQuery("profile", async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(await profileText(ctx.from.id), {
      parse_mode: "HTML",
      reply_markup: appKeyboard(),
    });
  });
  
  bot.callbackQuery("help", async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply("<b>MOONIX HELP</b>\n\nTap to mine MP, upgrade your coin, invite friends and claim one daily reward.\n\nUse /profile to see your stats.", {
      parse_mode: "HTML",
      reply_markup: appKeyboard(),
    });
  });
  
  bot.catch((error) => console.error("Moonix bot error", error.error));
  
  export default webhookCallback(bot, "http");
  
 
 
