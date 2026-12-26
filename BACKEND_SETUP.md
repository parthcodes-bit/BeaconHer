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
   `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` (without @), `TELEGRAM_WEBHOOK_SECRET`, `SITE_URL`, `ALLOWED_ORIGIN`, plus `VAPID_*`, `CRON_SECRET` and `GEMINI_API_KEY` (free, see below) as needed.

## 2b. Free AI assistant (Google Gemini free tier)
1. Go to **aistudio.google.com**, sign in with a Google account, click **Get API key → Create API key**. No card is needed for the free tier.
2. Save it as the secret `GEMINI_API_KEY` (Supabase → Edge Functions → Secrets, or in your `.env`). Never put it in `config.js` or GitHub.
3. Optional: `GEMINI_MODEL` lists model names to try in order (e.g. `gemini-3.5-flash-lite,gemini-3.8-flash`). Google changes model names often; if the assistant stops answering, open AI Studio, see which models are marked free, and update this secret.
4. Free-tier limits are shown in AI Studio and can change. When the limit is reached, the app automatically shows its basic offline safety tips instead.
5. **Privacy:** on the free tier Google may use prompts to improve its products. The app tells users not to type names, phone numbers or addresses. For stronger privacy, switch to a paid plan later.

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
| `safety-chat` | AI assistant via free Gemini key (30 messages/hour/user); basic offline tips if unavailable |
| `send-reminders` | Cron: due reminders → Web Push |
| `sms-status` | Optional Twilio delivery webhook |


## Trusted-contact push alerts (BeaconHer update)

This update adds opt-in Web Push alerts for trusted contacts. Each contact must open their own invitation link and tap **Enable notifications** on their own device. A user's own push subscription is not reused for contacts.

1. In Supabase Dashboard → SQL Editor, run `supabase/contact_push_schema.sql`. This migration creates only the two new `contact_push_*` tables; it does not reset or modify your existing tables or user data. Do not run a database reset.
2. Confirm the following Edge Function secrets are set: `SITE_URL=https://parthcodes-bit.github.io/BeaconHer`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT`. The public VAPID key in `config.js` must match `VAPID_PUBLIC_KEY`. Never put the private key in website files or GitHub.
3. From the project folder, deploy the updated functions:

   ```bash
   npx supabase@latest functions deploy sos
   npx supabase@latest functions deploy send-reminders
   ```

   `send-reminders` is redeployed because it shares the updated push helper.
4. Upload the website files to the existing GitHub Pages repository, keeping the `/BeaconHer/` folder path and all `assets` intact.
5. Open BeaconHer over HTTPS, sign in, go to Emergency Contacts, and use **Invite to push alerts** for a trusted contact. Send the link privately to the intended contact. They must open it on each device where they want alerts and tap **Enable notifications**.
6. Send a clearly labelled test alert first. A test alert is not an emergency and should not be used to verify a real emergency response.

Push delivery depends on the recipient's browser, network, notification permission, and device settings. The website cannot force a siren sound or override silent mode / Do Not Disturb. Keep Telegram and SMS/phone fallback available. For emergencies in India, call 112 directly.
