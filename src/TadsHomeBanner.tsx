import { useEffect, useState } from "react";
import "./tads-home.css";

// Existing TGB placement. Replace with a dedicated home widget ID when available.
const HOME_WIDGET_ID = 13863;

export function TadsHomeBanner({ ru }: { ru: boolean }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let attempts = 0;
    let timer = 0;
    let noFill = false;
    const init = () => {
      if (cancelled) return;
      if (!window.tads?.ads) {
        if (++attempts < 40) timer = window.setTimeout(init, 250);
        return;
      }
      void window.tads.ads.init({
        placement: HOME_WIDGET_ID,
        type: "STATIC",
        onAdsNotFound: () => { noFill = true; if (!cancelled) setVisible(false); }
      }).then(async controller => {
        if (cancelled || noFill) return;
        setVisible(true);
        await controller.loadAd();
        if (cancelled || noFill) return;
        controller.showAd();
      }).catch(() => { if (!cancelled) setVisible(false); });
    };
    init();
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, []);
  return <aside className="tads-home-banner" aria-label={ru ? "Реклама" : "Advertisement"} hidden={!visible}>
    <small>{ru ? "Реклама" : "Sponsored"}</small>
    <div id={"tads-container-" + HOME_WIDGET_ID} />
  </aside>;
}
