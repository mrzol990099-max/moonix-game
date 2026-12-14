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
    from?: {
      id: number;
      first_name?: string;
    };
    text?: string;
    successful_payment?: TelegramPayment;
  };
};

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
  request: Request
): Promise<Response> {
  if (request.method !== "POST") {
    return Response.json(
      { error: "POST required" },
      { status: 405 }
    );
  }

  const botToken = process.env.BOT_TOKEN;
  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;

  if (!botToken || !webhookSecret) {
    return Response.json(
      { error: "Telegram webhook is not configured" },
      { status: 500 }
    );
  }

  if (
    request.headers.get("x-telegram-bot-api-secret-token") !==
    webhookSecret
  ) {
    return Response.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  let update: TelegramUpdate;

  try {
    update = await request.json() as TelegramUpdate;
  } catch {
    return Response.json(
      { error: "Invalid JSON" },
      { status: 400 }
    );
  }

  // ==========================================
  // /START COMMAND
  // ==========================================

  const message = update.message;
  const messageText = message?.text?.trim() || "";
  const command = messageText.split(/\s+/)[0].split("@")[0];

  if (command === "/start") {
    const appUrl =
      process.env.MOONIX_APP_URL ||
      "https://moonix-game.vercel.app";

    const sent = await telegramApi(
      botToken,
      "sendMessage",
      {
        chat_id: message!.chat.id,

        text:
          "🌙 Добро пожаловать в MOONIX!\n\n" +
          "Твоя лунная вселенная ждёт.\n\n" +
          "🚀 Запускай приложение, собирай MOONIX и развивай свою империю!",

        reply_markup: {
          inline_keyboard: [
            [
              {
                text: "🚀 Открыть MOONIX",
                web_app: {
                  url: appUrl,
                },
              },
            ],
          ],
        },
      }
    );

    return sent
      ? Response.json({ ok: true })
      : Response.json(
          { error: "Could not send start message" },
          { status: 502 }
        );
  }

  // ==========================================
  // TELEGRAM STARS PRE-CHECKOUT
  // ==========================================

  if (update.pre_checkout_query) {
    const query = update.pre_checkout_query;

    const decoded = verifyInvoicePayload(
      query.invoice_payload,
      botToken
    );

    const product = decoded
      ? PRODUCTS[decoded.product]
      : null;

    const valid = Boolean(
      decoded &&
      product &&
      decoded.telegramId === String(query.from.id) &&
      query.currency === "XTR" &&
      query.total_amount === product.stars
    );

    const answered = await telegramApi(
      botToken,
      "answerPreCheckoutQuery",
      {
        pre_checkout_query_id: query.id,
        ok: valid,

        ...(valid
          ? {}
          : {
              error_message:
                "This MOONIX invoice is invalid or expired. Please create a new invoice.",
            }),
      }
    );

    return answered
      ? Response.json({ ok: true })
      : Response.json(
          { error: "Could not answer pre-checkout query" },
          { status: 502 }
        );
  }

  // ==========================================
  // SUCCESSFUL PAYMENT
  // ==========================================

  const payment = message?.successful_payment;
  const telegramUserId = message?.from?.id;

  if (!payment || !telegramUserId) {
    return Response.json({
      ok: true,
      ignored: true,
    });
  }

  const decoded = verifyInvoicePayload(
    payment.invoice_payload,
    botToken
  );

  if (
    !decoded ||
    decoded.telegramId !== String(telegramUserId)
  ) {
    return Response.json(
      { error: "Invalid payment payload" },
      { status: 400 }
    );
  }

  const product = PRODUCTS[decoded.product];

  if (
    payment.currency !== "XTR" ||
    payment.total_amount !== product.stars ||
    !payment.telegram_payment_charge_id
  ) {
    return Response.json(
      { error: "Payment details do not match the invoice" },
      { status: 400 }
    );
  }

  const supabase = getSupabaseConfig();

  if (!supabase) {
    console.error(
      "MOONIX payment webhook: Supabase is not configured"
    );

    return Response.json(
      {
        error:
          "Payment received but activation is pending retry",
      },
      { status: 500 }
    );
  }

  try {
    const response = await fetch(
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

          p_telegram_payment_charge_id:
            payment.telegram_payment_charge_id,

          p_provider_payment_charge_id:
            payment.provider_payment_charge_id || "",
        }),
      }
    );

    if (!response.ok) {
      const detail = await response.text();

      console.error(
        "MOONIX payment persistence failed:",
        detail
      );

      return Response.json(
        {
          error:
            "Payment received but activation is pending retry",
        },
        { status: 500 }
      );
    }

    return Response.json({ ok: true });

  } catch (error) {
    console.error(
      "MOONIX payment webhook error:",
      error
    );

    return Response.json(
      {
        error:
          "Payment activation failed; Telegram will retry",
      },
      { status: 500 }
    );
  }
}
