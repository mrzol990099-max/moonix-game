const products = {
  crown_1: { title: "MOONIX CROWN I", description: "+10% Auto Miner for 7 days", stars: 49, days: 7 },
  crown_2: { title: "MOONIX CROWN II", description: "+25% Auto Miner for 30 days", stars: 149, days: 30 },
  crown_3: { title: "MOONIX CROWN III", description: "+50% Auto Miner for 30 days", stars: 399, days: 30 },
  ad_pass: { title: "MOONIX AD PASS", description: "No rewarded ads for 30 days", stars: 99, days: 30 },
  energy_boost: { title: "MOONIX ENERGY BOOST", description: "+25% maximum energy for 7 days", stars: 39, days: 7 },
} as const;

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== "POST") return Response.json({ error: "POST required" }, { status: 405 });

  const botToken = process.env.BOT_TOKEN;
  if (!botToken) return Response.json({ error: "BOT_TOKEN is missing" }, { status: 500 });

  const body = await request.json() as { product?: keyof typeof products; telegramId?: string };
  const item = body.product ? products[body.product] : undefined;
  if (!item || !body.telegramId) return Response.json({ error: "Invalid product or user" }, { status: 400 });

  const payload = JSON.stringify({ product: body.product, telegramId: body.telegramId, days: item.days });
  const telegramResponse = await fetch(`https://api.telegram.org/bot${botToken}/createInvoiceLink`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: item.title,
      description: item.description,
      payload,
      currency: "XTR",
      prices: [{ label: item.title, amount: item.stars }],
      provider_token: "",
    }),
  });

  const result = await telegramResponse.json() as { ok: boolean; result?: string; description?: string };
  if (!result.ok || !result.result) return Response.json({ error: result.description || "Invoice failed" }, { status: 502 });
  return Response.json({ invoiceUrl: result.result });
}
