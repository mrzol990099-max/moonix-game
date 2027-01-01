import {
  createInvoicePayload,
  getSupabaseConfig,
  PRODUCTS,
  validateTelegramInitData,
  type ProductId,
} from "./_shared.js";

export async function POST(
  request: Request
): Promise<Response> {
  if (request.method !== "POST") {
    return Response.json({ error: "POST required" }, { status: 405 });
  }

  const botToken = process.env.BOT_TOKEN;

  if (!botToken) {
    return Response.json({ error: "BOT_TOKEN is missing" }, { status: 500 });
  }

  if (!getSupabaseConfig()) {
    return Response.json(
      { error: "Supabase server credentials are missing" },
      { status: 500 }
    );
  }

  let body: {
    product?: ProductId;
    initData?: string;
  };

  try {
    body = await request.json() as {
      product?: ProductId;
      initData?: string;
    };
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (
    !body.product ||
    !Object.hasOwn(PRODUCTS, body.product) ||
    typeof body.initData !== "string"
  ) {
    return Response.json(
      { error: "Invalid product or Telegram session" },
      { status: 400 }
    );
  }

  const user = validateTelegramInitData(body.initData, botToken);

  if (!user) {
    return Response.json(
      { error: "Telegram session is invalid or expired. Reopen MOONIX." },
      { status: 401 }
    );
  }

  const product = PRODUCTS[body.product];

  if (body.product === "moon_pass") {
    const db = getSupabaseConfig()!;
    try {
      const ready = await fetch(`${db.url}/rest/v1/moonix_pass?select=telegram_id&limit=1`, {
        headers: { apikey: db.serviceKey, Authorization: `Bearer ${db.serviceKey}` }
      });
      if (!ready.ok) throw new Error("Pass storage unavailable");
    } catch {
      return Response.json({ error: "Pass is not configured yet" }, { status: 503 });
    }
  }

  if (body.product === "aurora_bundle") {
    const db = getSupabaseConfig()!;
    try {
      const r = await fetch(`${db.url}/rest/v1/moonix_bundles?select=telegram_id&telegram_id=eq.${user.id}`, {
        headers: { apikey: db.serviceKey, Authorization: `Bearer ${db.serviceKey}` }
      });
      if (!r.ok) throw new Error();
      if ((await r.json() as unknown[]).length) return Response.json({ error: "Already owned" }, { status: 409 });
    } catch { return Response.json({ error: "Bundle not configured" }, { status: 503 }); }
  }

  const payload = createInvoicePayload(
    body.product,
    String(user.id),
    botToken
  );

  try {
    const telegramResponse = await fetch(
      `https://api.telegram.org/bot${botToken}/createInvoiceLink`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: product.title,
          description: product.description,
          payload,
          currency: "XTR",
          prices: [{ label: product.title, amount: product.stars }],
          provider_token: "",
        }),
      }
    );

    const result = await telegramResponse.json() as {
      ok?: boolean;
      result?: string;
      description?: string;
    };

    if (!telegramResponse.ok || !result.ok || !result.result) {
      return Response.json(
        {
          error:
            result.description ||
            "Telegram could not create the invoice",
        },
        { status: 502 }
      );
    }

    return Response.json({ invoiceUrl: result.result });
  } catch {
    return Response.json(
      { error: "Could not reach Telegram Payments" },
      { status: 502 }
    );
  }
}
