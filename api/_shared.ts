import { createHmac, timingSafeEqual } from "node:crypto";

export const PRODUCTS = {
  aurora_bundle: {
    title: "MOONIX AURORA BUNDLE",
    description: "Permanent Aurora profile frame and coin skin",
    stars: 1,
    days: 0,
    crownLevel: 0,
  },
  moon_pass: {
    title: "MOONIX PASS",
    description: "15 days of Moonix Pass benefits",
    stars: 1,
    days: 15,
    crownLevel: 0,
  },
  crown_1: {
    title: "MOONIX CROWN I",
    description: "+10% Auto Miner for 7 days",
    stars: 49,
    days: 7,
    crownLevel: 1,
  },
  crown_2: {
    title: "MOONIX CROWN II",
    description: "+25% Auto Miner for 30 days",
    stars: 149,
    days: 30,
    crownLevel: 2,
  },
  crown_3: {
    title: "MOONIX CROWN III",
    description: "+50% Auto Miner for 30 days",
    stars: 399,
    days: 30,
    crownLevel: 3,
  },
  ad_pass: {
    title: "MOONIX AD PASS",
    description: "No rewarded ads for 30 days",
    stars: 99,
    days: 30,
    crownLevel: 0,
  },
  energy_boost: {
    title: "MOONIX ENERGY BOOST",
    description: "+25% maximum energy for 7 days",
    stars: 39,
    days: 7,
    crownLevel: 0,
  },
} as const;

export type ProductId = keyof typeof PRODUCTS;

export type TelegramUser = {
  id: number;
  username?: string;
  first_name?: string;
};

function safeEqualHex(left: string, right: string): boolean {
  if (
    !/^[a-f0-9]+$/i.test(left) ||
    !/^[a-f0-9]+$/i.test(right) ||
    left.length !== right.length
  ) {
    return false;
  }

  return timingSafeEqual(
    Buffer.from(left, "hex"),
    Buffer.from(right, "hex")
  );
}

export function validateTelegramInitData(
  initData: string,
  botToken: string
): TelegramUser | null {
  if (!initData || initData.length > 8192) return null;

  const params = new URLSearchParams(initData);
  const receivedHash = params.get("hash");
  const authDate = Number(params.get("auth_date"));
  const userValue = params.get("user");

  if (!receivedHash || !Number.isFinite(authDate) || !userValue) {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);

  if (authDate > now + 60 || now - authDate > 86400) {
    return null;
  }

  params.delete("hash");

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = createHmac("sha256", "WebAppData")
    .update(botToken)
    .digest();

  const calculatedHash = createHmac("sha256", secretKey)
    .update(dataCheckString)
    .digest("hex");

  if (!safeEqualHex(receivedHash, calculatedHash)) {
    return null;
  }

  try {
    const user = JSON.parse(userValue) as TelegramUser;

    if (!Number.isSafeInteger(user.id) || user.id <= 0) {
      return null;
    }

    return user;
  } catch {
    return null;
  }
}

export function createInvoicePayload(
  product: ProductId,
  telegramId: string,
  botToken: string
): string {
  const expiresAt = Math.floor(Date.now() / 1000) + 172800;
  const unsigned = `mx1|${product}|${telegramId}|${expiresAt}`;

  const signature = createHmac("sha256", botToken)
    .update(unsigned)
    .digest("hex")
    .slice(0, 32);

  return `${unsigned}|${signature}`;
}

export function verifyInvoicePayload(
  payload: string,
  botToken: string
): { product: ProductId; telegramId: string } | null {
  const parts = payload.split("|");

  if (parts.length !== 5 || parts[0] !== "mx1") {
    return null;
  }

  const [, product, telegramId, expiresRaw, signature] = parts;

  if (
    !Object.hasOwn(PRODUCTS, product) ||
    !/^\d{1,20}$/.test(telegramId)
  ) {
    return null;
  }

  const expiresAt = Number(expiresRaw);
  const now = Math.floor(Date.now() / 1000);

  if (
    !Number.isSafeInteger(expiresAt) ||
    expiresAt < now ||
    expiresAt > now + 172860
  ) {
    return null;
  }

  const unsigned = `${parts[0]}|${product}|${telegramId}|${expiresRaw}`;

  const expected = createHmac("sha256", botToken)
    .update(unsigned)
    .digest("hex")
    .slice(0, 32);

  if (!safeEqualHex(signature, expected)) {
    return null;
  }

  return {
    product: product as ProductId,
    telegramId,
  };
}

export function getSupabaseConfig(): {
  url: string;
  serviceKey: string;
} | null {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) return null;

  return {
    url: url.replace(/\/$/, ""),
    serviceKey,
  };
}
