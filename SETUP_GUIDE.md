# BeaconHer — Quick start (GitHub Pages + Supabase)

Your site: https://parthcodes-bit.github.io/BeaconHer/

## 1. Supabase (free)
1. Create or open your project at supabase.com.
2. SQL Editor → New query → paste all of `supabase/schema.sql` → Run (safe to re-run).
3. Authentication → Sign In / Providers → Email → turn **off** "Confirm email" while testing.
4. Authentication → URL Configuration → set **Site URL** to `https://parthcodes-bit.github.io/BeaconHer/`.
5. Project Settings → API: copy the **Project URL** and the **Publishable key**.

## 2. config.js
Replace `PASTE-YOUR-PROJECT-URL-HERE` with your Project URL (ends in `.supabase.co`).
The publishable key is already filled in. Never put a **secret** or **service_role** key in this file.
You can edit it directly on GitHub: open `config.js` → pencil icon → Commit changes.

## 3. GitHub Pages
Repo → Settings → Pages → Branch `main`, folder `/ (root)` → Save. Wait ~1 minute, open the site, press Ctrl+F5.

## 4. Test
Sign up → add a contact → look for "Saved to your account ✓" (bottom-left). SOS → "Send from my phone".

## 5. Automatic alerts (optional, later)
Follow `BACKEND_SETUP.md` (Telegram bot, secrets, deploy functions).

## Troubleshooting
- The app opens as a **guest** by default. If clicking "Sign in" says "Cloud setup is not finished", `config.js` still has the placeholder URL.
- "Not saved: database table missing": run `supabase/schema.sql`.
- Sign-up says check your email: turn off "Confirm email" (step 1.3).
- Logo/icons missing: the `assets` folder was not uploaded.

BeaconHer does not contact emergency services. In danger, call 112 (India) or your local number.
