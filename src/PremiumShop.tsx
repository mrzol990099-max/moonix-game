import { useState } from "react";
import "./premium-shop.css";

type TelegramInvoiceStatus =
  | "paid"
  | "cancelled"
  | "failed"
  | "pending";

type ProductId =
  | "crown_1"
  | "crown_2"
  | "crown_3"
  | "ad_pass"
  | "energy_boost";

type Product = {
  id: ProductId;
  title: string;
  description: string;
  stars: number;
  badge?: string;
  featured?: boolean;
};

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
        openInvoice?: (
          url: string,
          callback?: (status: TelegramInvoiceStatus) => void
        ) => void;
      };
    };
  }
}

const PRODUCTS: Product[] = [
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
    featured: true,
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

type PremiumShopProps = {
  onClose?: () => void;
};

export default function PremiumShop({
  onClose,
}: PremiumShopProps) {
  const [loadingProduct, setLoadingProduct] =
    useState<ProductId | null>(null);

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] =
    useState<"success" | "error" | "info">("info");

  const showMessage = (
    text: string,
    type: "success" | "error" | "info"
  ) => {
    setMessage(text);
    setMessageType(type);
  };

  const buyProduct = async (product: Product) => {
    if (loadingProduct) return;

    const telegram = window.Telegram?.WebApp;
    const telegramId = telegram?.initDataUnsafe?.user?.id;

    if (!telegramId) {
      showMessage(
        "OPEN MOONIX INSIDE TELEGRAM TO MAKE A PURCHASE",
        "error"
      );
      return;
    }

    if (!telegram?.openInvoice) {
      showMessage(
        "TELEGRAM PAYMENTS ARE NOT AVAILABLE",
        "error"
      );
      return;
    }

    setLoadingProduct(product.id);
    setMessage("");

    try {
      const response = await fetch("/api/stars", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          product: product.id,
          telegramId: String(telegramId),
        }),
      });

      const data = (await response.json()) as {
        invoiceUrl?: string;
        error?: string;
      };

      if (!response.ok || !data.invoiceUrl) {
        throw new Error(
          data.error || "FAILED TO CREATE PAYMENT"
        );
      }

      telegram.openInvoice(
        data.invoiceUrl,
        (status: TelegramInvoiceStatus) => {
          setLoadingProduct(null);

          switch (status) {
            case "paid":
              showMessage(
                "PAYMENT SUCCESSFUL! YOUR PURCHASE IS BEING VERIFIED.",
                "success"
              );
              break;

            case "cancelled":
              showMessage(
                "PAYMENT CANCELLED",
                "info"
              );
              break;

            case "failed":
              showMessage(
                "PAYMENT FAILED. PLEASE TRY AGAIN.",
                "error"
              );
              break;

            case "pending":
              showMessage(
                "PAYMENT IS PENDING",
                "info"
              );
              break;

            default:
              showMessage(
                "PAYMENT STATUS UNKNOWN",
                "info"
              );
          }
        }
      );
    } catch (error) {
      console.error("MOONIX payment error:", error);

      setLoadingProduct(null);

      showMessage(
        error instanceof Error
          ? error.message
          : "SOMETHING WENT WRONG",
        "error"
      );
    }
  };

  return (
    <div className="premium-shop-overlay">
      <section className="premium-shop">
        <header className="premium-shop-header">
          <div>
            <span className="premium-shop-eyebrow">
              MOONIX UNIVERSE
            </span>

            <h2>PREMIUM SHOP</h2>

            <p>
              Unlock exclusive advantages
            </p>
          </div>

          {onClose && (
            <button
              type="button"
              className="premium-shop-close"
              onClick={onClose}
              aria-label="Close shop"
            >
              ×
            </button>
          )}
        </header>

        <div className="premium-shop-stars">
          <span className="premium-shop-stars-icon">
            ★
          </span>
          <span>PAY WITH TELEGRAM STARS</span>
        </div>

        <div className="premium-shop-products">
          {PRODUCTS.map((product) => (
            <article
              key={product.id}
              className={[
                "premium-product",
                product.featured
                  ? "premium-product-featured"
                  : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <div className="premium-product-info">
                <div className="premium-product-title-row">
                  <h3>{product.title}</h3>

                  {product.badge && (
                    <span className="premium-product-badge">
                      {product.badge}
                    </span>
                  )}
                </div>

                <p>{product.description}</p>
              </div>

              <button
                type="button"
                className="premium-product-buy"
                onClick={() => buyProduct(product)}
                disabled={loadingProduct !== null}
              >
                {loadingProduct === product.id ? (
                  <span>LOADING...</span>
                ) : (
                  <>
                    <span>★</span>
                    <strong>{product.stars}</strong>
                  </>
                )}
              </button>
            </article>
          ))}
        </div>

        {message && (
          <div
            className={`premium-shop-message premium-shop-message-${messageType}`}
            role="status"
          >
            {message}
          </div>
        )}

        <footer className="premium-shop-footer">
          SECURE PAYMENTS POWERED BY TELEGRAM
        </footer>
      </section>
    </div>
  );
}
