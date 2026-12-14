import { useCallback, useEffect, useState } from "react";
import "./premium-shop.css";

type ProductId =
  | "crown_1"
  | "crown_2"
  | "crown_3"
  | "ad_pass"
  | "energy_boost";

type InvoiceStatus = "paid" | "cancelled" | "failed" | "pending";

type Product = {
  id: ProductId;
  title: string;
  description: string;
  stars: number;
  badge?: string;
};

type Entitlements = {
  crown_level?: number;
  crown_expires_at?: string | null;
  ad_pass_expires_at?: string | null;
  energy_boost_expires_at?: string | null;
};

/* Совместимость с существующим описанием Telegram WebApp */
type TelegramWebAppWithInitData = NonNullable<
  NonNullable<Window["Telegram"]>["WebApp"]
> & {
  initData?: string;
};

const products: Product[] = [
  {
    id: "crown_1",
    title: "MOONIX CROWN I",
    description: "+10% Auto Miner for 7 days",
    stars: 49,
  },
  {
    id: "crown_2",
    title: "MOONIX CROWN II",
    description: "+25% Auto Miner for 30 days",
    stars: 149,
    badge: "POPULAR",
  },
  {
    id: "crown_3",
    title: "MOONIX CROWN III",
    description: "+50% Auto Miner for 30 days",
    stars: 399,
    badge: "ELITE",
  },
  {
    id: "ad_pass",
    title: "MOONIX AD PASS",
    description: "No rewarded ads for 30 days",
    stars: 99,
  },
  {
    id: "energy_boost",
    title: "MOONIX ENERGY BOOST",
    description: "+25% maximum energy for 7 days",
    stars: 39,
  },
];

function isActive(value?: string | null): boolean {
  return Boolean(value && Date.parse(value) > Date.now());
}

export default function PremiumShop() {
  const [loading, setLoading] = useState<ProductId | null>(null);
  const [notice, setNotice] = useState("");
  const [entitlements, setEntitlements] =
    useState<Entitlements | null>(null);

  const webApp = window.Telegram?.WebApp as
    | TelegramWebAppWithInitData
    | undefined;

  const initData = webApp?.initData;

  const loadEntitlements = useCallback(async (session: string) => {
    try {
      const response = await fetch("/api/entitlements", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          initData: session,
        }),
      });

      if (!response.ok) return null;

      const data = (await response.json()) as Entitlements;
      setEntitlements(data);

      return data;
    } catch (error) {
      console.error("MOONIX entitlements error:", error);
      return null;
    }
  }, []);

  useEffect(() => {
    if (initData) {
      void loadEntitlements(initData);
    }
  }, [initData, loadEntitlements]);

  const waitForActivation = async (
    session: string,
    productId: ProductId,
    previous: Entitlements | null
  ) => {
    const expiryKey =
      productId.startsWith("crown_")
        ? "crown_expires_at"
        : productId === "ad_pass"
          ? "ad_pass_expires_at"
          : "energy_boost_expires_at";

    const previousExpiry = previous?.[expiryKey] ?? null;

    for (let attempt = 0; attempt < 8; attempt += 1) {
      await new Promise((resolve) =>
        window.setTimeout(resolve, 1500)
      );

      const data = await loadEntitlements(session);
      const currentExpiry = data?.[expiryKey] ?? null;

      if (
        isActive(currentExpiry) &&
        currentExpiry !== previousExpiry
      ) {
        return true;
      }
    }

    return false;
  };

  const buy = async (product: Product) => {
    if (loading) return;

    const currentWebApp = window.Telegram?.WebApp as
      | TelegramWebAppWithInitData
      | undefined;

    const session = currentWebApp?.initData;

    if (!session || !currentWebApp?.openInvoice) {
      setNotice(
        "OPEN MOONIX INSIDE TELEGRAM TO PURCHASE WITH STARS."
      );
      return;
    }

    setLoading(product.id);
    setNotice("");

    try {
      const previousEntitlements =
        entitlements ?? await loadEntitlements(session);

      const response = await fetch("/api/stars", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          product: product.id,
          initData: session,
        }),
      });

      const data = (await response.json()) as {
        invoiceUrl?: string;
        error?: string;
      };

      if (!response.ok || !data.invoiceUrl) {
        throw new Error(
          data.error || "COULD NOT CREATE PAYMENT INVOICE"
        );
      }

      currentWebApp.openInvoice(
        data.invoiceUrl,
        (status: InvoiceStatus) => {
          setLoading(null);

          if (status === "paid") {
            setNotice(
              "PAYMENT RECEIVED. VERIFYING YOUR PREMIUM BENEFIT..."
            );

            void waitForActivation(
              session,
              product.id,
              previousEntitlements
            ).then((activated) => {
              setNotice(
                activated
                  ? "PURCHASE ACTIVATED. YOUR PREMIUM BENEFIT IS SAVED."
                  : "PAYMENT RECEIVED. ACTIVATION IS STILL PROCESSING; REOPEN THE SHOP IN A MOMENT."
              );
            });
          } else if (status === "cancelled") {
            setNotice("PAYMENT CANCELLED.");
          } else if (status === "failed") {
            setNotice("PAYMENT FAILED. PLEASE TRY AGAIN.");
          } else {
            setNotice("PAYMENT IS PENDING.");
          }
        }
      );
    } catch (error) {
      setLoading(null);

      setNotice(
        error instanceof Error
          ? error.message
          : "PAYMENT UNAVAILABLE"
      );
    }
  };

  return (
    <section className="premium-shop">
      <div className="premium-shop__heading">
        <span className="section-label">MOONIX PREMIUM</span>
        <h2>STARS SHOP</h2>
        <p>
          Exclusive boosts and premium access. Secure payments with Telegram Stars.
        </p>
      </div>

      <div className="premium-shop__grid">
        {products.map((item) => (
          <article
            className="premium-product"
            key={item.id}
          >
            <div className="premium-product__icon">♛</div>

            <div className="premium-product__body">
              <strong>
                {item.title}
                {item.badge ? ` · ${item.badge}` : ""}
              </strong>

              <span>{item.description}</span>
            </div>

            <button
              type="button"
              onClick={() => buy(item)}
              disabled={loading !== null}
            >
              {loading === item.id
                ? "..."
                : `${item.stars} ⭐`}
            </button>
          </article>
        ))}
      </div>

      {notice && (
        <p
          className="premium-shop__notice"
          role="status"
        >
          {notice}
        </p>
      )}

      {entitlements && (
        <div className="premium-shop__notice">
          {isActive(entitlements.crown_expires_at)
            ? `CROWN ${entitlements.crown_level ?? 0} ACTIVE`
            : ""}

          {isActive(entitlements.ad_pass_expires_at)
            ? " · AD PASS ACTIVE"
            : ""}

          {isActive(entitlements.energy_boost_expires_at)
            ? " · ENERGY BOOST ACTIVE"
            : ""}
        </div>
      )}

      <button
        type="button"
        className="ton-placeholder"
        disabled
      >
        ◈ TON WALLET — SOON
      </button>
    </section>
  );
}
