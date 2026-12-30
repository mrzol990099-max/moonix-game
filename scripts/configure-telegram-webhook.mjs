const token = process.env.BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const base = process.env.MOONIX_APP_URL;
if (!token || !secret || !base) throw new Error("Set BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET and MOONIX_APP_URL");
const url = new URL("/api/telegram", base);
if (url.protocol !== "https:") throw new Error("HTTPS is required");
const response = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ url: url.href, secret_token: secret, allowed_updates: ["message", "callback_query", "pre_checkout_query"] })
});
const result = await response.json();
if (!result.ok) throw new Error(result.description || "Webhook configuration failed");
console.log("Telegram webhook configured successfully");
