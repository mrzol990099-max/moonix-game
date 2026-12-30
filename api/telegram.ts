import {
  getSupabaseConfig,
  PRODUCTS,
  verifyInvoicePayload,
} from "./_shared.js";

type TelegramPayment = {
  currency: string;
  total_amount: number;
  invoice_payload: string;
  telegram_payment_charge_id: string;
  provider_payment_charge_id: string;
};

type TelegramUpdate = {
  callback_query?: { id: string; from: { id: number }; message?: { chat: { id: number }; message_id?: number }; data?: string };
  pre_checkout_query?: {
    id: string;
    from: { id: number };
    currency: string;
    total_amount: number;
    invoice_payload: string;
  };
  message?: {
    chat: { id: number };
    from?: { id: number; first_name?: string };
    text?: string;
    successful_payment?: TelegramPayment;
  };
};

// Vercel Node.js function request/response shape.
type VercelRequest = {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
};

type VercelResponse = {
  status(code: number): VercelResponse;
  json(body: Record<string, unknown>): VercelResponse;
};

function send(
  response: VercelResponse,
  status: number,
  body: Record<string, unknown>
): void {
  response.status(status).json(body);
}

async function telegramApi(
  botToken: string,
  method: string,
  body: Record<string, unknown>
): Promise<boolean> {
  try {
  const response = await fetch(
    `https://api.telegram.org/bot${botToken}/${method}`,
    {
      method: "POST",
      signal: AbortSignal.timeout(5000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );

  const result = await response.json() as { ok?: boolean };
  if (!response.ok || !result.ok) console.error('Telegram API failed', method, response.status);
  return response.ok && result.ok === true;
  } catch { console.error('Telegram API request failed', method); return false; }
}

function menu(appUrl: string) {
  return { inline_keyboard: [
    [{ text: "🌙 Open Moonix", web_app: { url: appUrl } }],
    [{ text: "🎁 Daily bonus", callback_data: "daily" }, { text: "👥 Referrals", callback_data: "referrals" }],
    [{ text: "👤 My profile", callback_data: "profile" }, { text: "❔ Help", callback_data: "help" }]
  ] };
}

export default async function handler(
  request: VercelRequest,
  response: VercelResponse
): Promise<void> {
  if (request.method !== "POST") {
    send(response, 405, { error: "POST required" });
    return;
  }

  const botToken = process.env.BOT_TOKEN;
  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;

  if (!botToken || !webhookSecret) {
    send(response, 500, { error: "Telegram webhook is not configured" });
    return;
  }

  const secretHeader = request.headers["x-telegram-bot-api-secret-token"];
  const receivedSecret = Array.isArray(secretHeader)
    ? secretHeader[0]
    : secretHeader;

  if (receivedSecret !== webhookSecret) {
    send(response, 401, { error: "Unauthorized" });
    return;
  }

  let update: TelegramUpdate;
  try {
    const body = typeof request.body === "string"
      ? JSON.parse(request.body)
      : request.body;
    update = body as TelegramUpdate;
    if (!update || typeof update !== "object") throw new Error("Invalid body");
  } catch {
    send(response, 400, { error: "Invalid JSON" });
    return;
  }

  const message = update.message;
  const messageText = message?.text?.trim() || "";
  const command = messageText.split(/\s+/)[0].split("@")[0];

  const appUrl = process.env.MOONIX_APP_URL || "https://moonix-game.vercel.app";
  if (command === "/start") {
    const webhookUrl = new URL("/api/telegram", appUrl);
    if (webhookUrl.protocol === "https:") {
      const configured = await telegramApi(botToken, "setWebhook", {
        url: webhookUrl.href,
        secret_token: webhookSecret,
        allowed_updates: ["message", "callback_query", "pre_checkout_query"]
      });
      if (!configured) console.error("Could not configure Telegram callback delivery");
    }
  }
  const callback = update.callback_query;
  const action = callback?.data || ({ "/daily": "daily", "/referral": "referrals", "/profile": "profile", "/help": "help" } as Record<string,string>)[command];
  if (callback) {
    await telegramApi(botToken, "answerCallbackQuery", { callback_query_id: callback.id });
  }
  if ((command === "/start" && message) || action) {
    const chatId = callback?.message?.chat.id ?? message?.chat.id;
    if (!chatId) { send(response, 200, { ok: true }); return; }
    let text = "🌙 WELCOME TO MOONIX\n\nTap the coin, unlock evolutions, build your Auto Miner and rise on the leaderboard.\n\nThe moon is yours.";
    if (action === "help") text = "❔ MOONIX HELP\n\nOpen Moonix to mine and upgrade. Use /daily for the daily bonus, /referral for invites and /profile for your stats.";
    if (action === "daily") {
      const id = callback?.from.id ?? message?.from?.id;
      const config = getSupabaseConfig();
      text = "🎁 Gift unavailable right now. Please try again later.";
      if (id && config) {
        try {
          const r = await fetch(`${config.url}/rest/v1/rpc/claim_moonix_daily`, {
            method: "POST", headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": "application/json" },
            body: JSON.stringify({ p_telegram_id: String(id) }), signal: AbortSignal.timeout(5000)
          });
          if (r.ok) {
            const result = await r.json() as string;
            text = result === "ok" ? "🎁 Gift received! +0.100 MOON added to your balance." :
              result === "claimed" ? "🎁 You already claimed today's gift. Come back tomorrow." :
              "🎁 Open Moonix once to create your player profile, then claim your gift.";
          } else console.error("Daily claim failed", r.status);
        } catch { console.error("Daily claim request failed"); }
      }
    }
    if (action === "profile") {
      const id = callback?.from.id ?? message?.from?.id;
      const config = getSupabaseConfig();
      text = "👤 Your MOONIX profile\n\nOpen Moonix to view your balance.";
      if (id && config) {
        const result = await fetch(`${config.url}/rest/v1/players?telegram_id=eq.${id}&select=points`, { headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}` } });
        if (result.ok) {
          const rows = await result.json() as Array<{ points: number }>;
          text = `👤 YOUR MOONIX PROFILE\n\n💎 Balance: ${((Number(rows[0]?.points) || 0) / 1000).toFixed(3)} MOON`;
        }
      }
    }
    if (action === "referrals") {
      const id = callback?.from.id ?? message?.from?.id;
      const username = process.env.BOT_USERNAME || "moonix_game_bot";
      text = `👥 MOONIX REFERRALS\n\nhttps://t.me/${username}?start=ref_${id}`;
    }
    const messageId = callback?.message?.message_id;
    let sent = false;
    if (messageId) {
      sent = await telegramApi(botToken, "editMessageText", { chat_id: chatId, message_id: messageId, text, reply_markup: menu(appUrl) });
    }
    if (!sent) sent = await telegramApi(botToken, "sendMessage", { chat_id: chatId, text, reply_markup: menu(appUrl) });
    send(response, sent ? 200 : 502, { ok: sent });
    return;
  }

  if (update.pre_checkout_query) {
    const query = update.pre_checkout_query;
    const decoded = verifyInvoicePayload(query.invoice_payload, botToken);
    const product = decoded ? PRODUCTS[decoded.product] : null;
    const valid = Boolean(
      decoded &&
      product &&
      decoded.telegramId === String(query.from.id) &&
      query.currency === "XTR" &&
      query.total_amount === product.stars
    );

    const answered = await telegramApi(botToken, "answerPreCheckoutQuery", {
      pre_checkout_query_id: query.id,
      ok: valid,
      ...(valid ? {} : {
        error_message:
          "This MOONIX invoice is invalid or expired. Please create a new invoice.",
      }),
    });

    if (answered) {
      send(response, 200, { ok: true });
    } else {
      send(response, 502, { error: "Could not answer pre-checkout query" });
    }
    return;
  }

  const payment = message?.successful_payment;
  const telegramUserId = message?.from?.id;

  if (!payment || !telegramUserId) {
    send(response, 200, { ok: true, ignored: true });
    return;
  }

  const decoded = verifyInvoicePayload(payment.invoice_payload, botToken);
  if (!decoded || decoded.telegramId !== String(telegramUserId)) {
    send(response, 400, { error: "Invalid payment payload" });
    return;
  }

  const product = PRODUCTS[decoded.product];
  if (
    payment.currency !== "XTR" ||
    payment.total_amount !== product.stars ||
    !payment.telegram_payment_charge_id
  ) {
    send(response, 400, { error: "Payment details do not match the invoice" });
    return;
  }

  const supabase = getSupabaseConfig();
  if (!supabase) {
    console.error("MOONIX payment webhook: Supabase is not configured");
    send(response, 500, {
      error: "Payment received but activation is pending retry",
    });
    return;
  }

  try {
    const supabaseResponse = await fetch(
      `${supabase.url}/rest/v1/rpc/process_moonix_star_payment`,
      {
        method: "POST",
        headers: {
          apikey: supabase.serviceKey,
          Authorization: `Bearer ${supabase.serviceKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          p_telegram_id: decoded.telegramId,
          p_product_id: decoded.product,
          p_stars: payment.total_amount,
          p_telegram_payment_charge_id: payment.telegram_payment_charge_id,
          p_provider_payment_charge_id: payment.provider_payment_charge_id || "",
        }),
      }
    );

    if (!supabaseResponse.ok) {
      const detail = await supabaseResponse.text();
      console.error("MOONIX payment persistence failed:", detail);
      send(response, 500, {
        error: "Payment received but activation is pending retry",
      });
      return;
    }

    send(response, 200, { ok: true });
  } catch (error) {
    console.error("MOONIX payment webhook error:", error);
    send(response, 500, {
      error: "Payment activation failed; Telegram will retry",
    });
  }
}
