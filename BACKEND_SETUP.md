# BeaconHer 4.3 — Backend setup (free path: Telegram + your own phone)

Two ways to alert contacts, both free:
1. **Send from my phone** — works immediately, no setup. SOS opens pre-filled SMS / WhatsApp messages; you press Send.
2. **Telegram bot** — automatic. Each contact opens an invite link once and taps **Start** (that is their consent). After that, SOS messages them (text + location pin) without you touching anything.

Paid SMS (Twilio) is still in the code but **optional**; skip it.

## 1. Database
Supabase → SQL Editor → paste all of `supabase/schema.sql` → Run. (Safe to re-run; tested.)

## 2. Telegram bot (5 minutes)
1. In Telegram open **@BotFather** → `/newbot` → name it **BeaconHer Alerts**, username like `BeaconHerBot` (must end in `bot`; add digits if taken). Copy the **token**. Optional: `/setuserpic` and upload `assets/icons/icon-512.png` as its picture.
2. Make up a long random string for `TELEGRAM_WEBHOOK_SECRET`.
3. Fill `supabase/functions/.env.example` → copy to `supabase/functions/.env` (never commit it):
   `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` (without @), `TELEGRAM_WEBHOOK_SECRET`, `SITE_URL`, `ALLOWED_ORIGIN`, plus `VAPID_*`, `CRON_SECRET`, `ANTHROPIC_API_KEY` as needed.

## 3. Front-end config
Edit `config.js`: `supabaseUrl`, `supabaseAnonKey`, `vapidPublicKey` (from `npx web-push generate-vapid-keys`; the private half goes in the secrets).

## 4. Deploy (run these inside the BeaconHer folder; needs Node.js installed)
```
npx supabase@latest login
npx supabase@latest link --project-ref YOUR-PROJECT-REF
npx supabase@latest secrets set --env-file supabase/functions/.env
npx supabase@latest functions deploy sos location safety-chat send-reminders sms-status telegram-webhook
```

## 5. Tell Telegram where to send updates (once)
Replace the three values and run:
```
curl "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
  -d "url=https://YOUR-PROJECT-REF.supabase.co/functions/v1/telegram-webhook" \
  -d "secret_token=<TELEGRAM_WEBHOOK_SECRET>"
```
It should answer `{"ok":true,...}`.

## 6. Reminders (optional)
Edit `supabase/cron.sql` (project ref + the same `CRON_SECRET`), enable `pg_cron` and `pg_net`, run it. Also adds a nightly job that wipes expired location data.

## 7. Publish the site
Upload this folder to GitHub Pages / Netlify. `SITE_URL` must match it (live-location links point to `SITE_URL/track.html`). For you: `SITE_URL=https://parthcodes-bit.github.io/BeaconHer` and `ALLOWED_ORIGIN=https://parthcodes-bit.github.io`.

## 8. Test in this order
1. Contacts tab → **Connect Telegram** on a contact (use yourself first) → send the link to that Telegram account → tap Start → the contact shows "Telegram connected".
2. SOS → **Send a test message** → the Telegram account receives it.
3. Only then connect real contacts who have agreed.
4. Check "Send from my phone" on your phone too (SMS and WhatsApp buttons).

## Limits (be honest with users)
- BeaconHer does **not** call 112 or the police.
- Telegram alerts reach only contacts who installed Telegram and tapped Start. Everyone else needs the "Send from my phone" route.
- A contact can send `/stop` to the bot at any time; they are then no longer messaged.
- Live location updates only while the sender's page stays open.
- Telegram's bot API is free for this volume. The Supabase and Claude API free tiers/usage limits are yours to check.

## Functions
| Function | Purpose |
|---|---|
| `sos` | Status, SOS/test alerts (Telegram, optional SMS), Telegram invites, test push |
| `telegram-webhook` | Receives Start/Stop from contacts (secret-verified) |
| `location` | Live link create/update/stop; public read by secret token |
| `safety-chat` | AI assistant (30 messages/hour/user) |
| `send-reminders` | Cron: due reminders → Web Push |
| `sms-status` | Optional Twilio delivery webhook |
