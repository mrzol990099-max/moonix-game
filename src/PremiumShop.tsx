import { useState } from "react";
import "./premium-shop.css";

type ProductId = "crown_1" | "crown_2" | "crown_3" | "ad_pass" | "energy_boost";

const products: Array<{ id: ProductId; title: string; price: number; description: string }> = [
  { id: "crown_1", title: "CROWN I", price: 49, description: "+10% Auto Miner for 7 days" },
  { id: "crown_2", title: "CROWN II", price: 149, description: "+25% Auto Miner for 30 days" },
  { id: "crown_3", title: "CROWN III", price: 399, description: "+50% Auto Miner and premium crown for 30 days" },
  { id: "ad_pass", title: "AD PASS", price: 99, description: "No rewarded ads for 30 days" },
  { id: "energy_boost", title: "ENERGY BOOST", price: 39, description: "+25% maximum energy for 7 days" },
];

export default function PremiumShop() {
  const [loading, setLoading] = useState<ProductId | null>(null);
  const [notice, setNotice] = useState("");

  const buy = async (product: ProductId) => {
    const telegramId = window.Telegram?.WebApp?.initDataUnsafe?.user?.id;
    if (!telegramId) {
      setNotice("Open MOONIX inside Telegram first.");
      return;
    }

    setLoading(product);
    setNotice("");

    try {
      const response = await fetch("/api/stars", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product, telegramId: String(telegramId) }),
      });
      const data = await response.json();
      if (!response.ok || !data.invoiceUrl) throw new Error(data.error || "Invoice unavailable");

      window.Telegram?.WebApp?.openInvoice?.(data.invoiceUrl, (status) => {
        setNotice(status === "paid" ? "Payment confirmed." : `Payment status: ${status}`);
      });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Payment unavailable");
    } finally {
      setLoading(null);
    }
  };

  return (
    <section className="premium-shop">
      <div className="premium-shop__heading">
        <span className="section-label">MOONIX PREMIUM</span>
        <h2>STARS SHOP</h2>
        <p>Temporary boosts and premium access. Payments use Telegram Stars.</p>
      </div>

      <div className="premium-shop__grid">
        {products.map((item) => (
          <article className="premium-product" key={item.id}>
            <div className="premium-product__icon">♛</div>
            <div className="premium-product__body">
              <strong>{item.title}</strong>
              <span>{item.description}</span>
            </div>
            <button type="button" onClick={() => buy(item.id)} disabled={loading !== null}>
              {loading === item.id ? "..." : `${item.price} ⭐`}
            </button>
          </article>
        ))}
      </div>

      {notice && <p className="premium-shop__notice">{notice}</p>}

      <button type="button" className="ton-placeholder" disabled>
        ◈ TON WALLET — SOON
      </button>
    </section>
  );
}
