# Moonix sponsorship

The media kit is available at the deployed app URL with `?sponsors=1`.
Set the following public Vercel environment variables and redeploy when a partner is ready.

- `VITE_SPONSOR_CONTACT` — a real `mailto:` address or HTTPS contact page.
- `VITE_SPONSOR_NAME` and `VITE_SPONSOR_URL` — the agreed sponsor name and HTTPS destination. The placement stays hidden until both are set.
- `VITE_SPONSOR_IMAGE_URL` — optional HTTPS image URL.
- `VITE_ADSGRAM_BLOCK_ID` — a Reward block ID from the AdsGram publisher dashboard. The extra ad button stays hidden without it.

Do not put secrets in variables prefixed with VITE. The sponsor placement is a link, not a verified conversion tracker. Agree on campaign measurement and terms before selling it.
The chest and optional AdsGram reward limits currently use local device storage, matching the existing client reward flow. They are suitable for a prototype and can be reset by the player. Use signed server-side reward callbacks and a database ledger before assigning valuable rewards.

## Outreach drafts

### GAMEE partnerships

Official contact form: https://wiki.gamee.com/partner-with-gamee

Hello GAMEE partnerships team,

I run Moonix, a Telegram Mini App clicker. We are preparing a small sponsorship and rewarded-task program. Would Moonix be eligible to join your publisher network? Please share minimum traffic requirements, supported regions, campaign terms and the integration process. We can provide current audience and placement statistics on request.

### AdsGram publisher support

Official support: support@adsgram.ai

Hello AdsGram team,

I am the developer of Moonix, a Telegram Mini App clicker. I would like to add a rewarded ad placement alongside our existing advertising. Could you confirm publisher eligibility, available regions and how to configure a Reward block? I would also appreciate guidance on reward verification and reporting.

### TADS account manager

Official contact: https://t.me/tads_manager

Hello! I run Moonix, a Telegram Mini App already using TADS widgets. We have added a home placement and a voluntary reward chest. Could you advise on suitable categories, reporting and how to configure signed reward webhooks? We would also like to discuss direct sponsorship opportunities when our audience grows.

These drafts have not been sent. Add the real app link and current verified statistics before sending.
