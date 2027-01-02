# Moonix growth setup

1. In Supabase SQL Editor, run `moonix-growth.sql` once. It is safe to rerun.
2. In Vercel, add `MOONIX_ADMIN_IDS` with the numeric Telegram user IDs of the owners, separated by commas. Redeploy after changing environment variables. Keep `BOT_TOKEN`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` configured on the server.
3. Open Moonix in Telegram as an owner. In Earn, open Owner dashboard to see statistics and manage sponsor placements. Enter a real HTTPS destination and optionally an image URL and start/end times. Placements appear only in selected slots while active.

The dashboard reports in-game events. Ad revenue and validated impressions should be checked in the ad network dashboard. Referral rewards require a new player to open the bot through the invitation and remain active for three server-spaced checks, about two minutes. Both players can claim 0.500 MOON. Existing players cannot be referred again.

Weekly events reset Monday at 00:00 UTC. Tap progress is reported in batches, capped at 240 per accepted minute. These are client-reported taps and game points, so this is suitable for in-game rewards, not cash payouts. Rewards are acknowledged after the existing cloud save succeeds. Sponsor views and clicks are deduplicated per game session and placement.
