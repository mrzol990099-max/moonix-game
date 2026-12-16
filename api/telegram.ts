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
  const response = await fetch(
    `https://api.telegram.org/bot${botToken}/${method}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );

  const result = await response.json() as { ok?: boolean };
  return response.ok && result.ok === true;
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
  const command = messageText.split(/\\s+/)[0].split("@")[0];

  if (command === "/start" && message) {
    const appUrl =
      process.env.MOONIX_APP_URL || "https://moonix-game.vercel.app";

    const sent = await telegramApi(botToken, "sendMessage", {
      chat_id: message.chat.id,
      text:
        "🌙 Добро пожаловать в MOONIX!\\n\\n" +
        "Твоя лунная вселенная ждёт.\\n\\n" +
        "🚀 Запускай приложение, собирай MOONIX и развивай свою империю!",
      reply_markup: {
        inline_keyboard: [[{
          text: "🚀 Открыть MOONIX",
          web_app: { url: appUrl },
        }]],
      },
    });

    if (sent) {
      send(response, 200, { ok: true });
    } else {
      send(response, 502, { error: "Could not send start message" });
    }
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
