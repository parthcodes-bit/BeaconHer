# BeaconHer 4.3 — free alerts

- **Send from my phone:** SOS can open pre-filled SMS / WhatsApp for every contact (no server, no cost, works signed-out).
- **Telegram bot:** contacts connect via an invite link (tap Start = consent); SOS then messages them automatically with a location pin. `/stop` disconnects.
- SMS provider is optional; the app no longer requires it.
- Contacts now have stable ids. Contacts list shows "Connect Telegram" / "Telegram connected".
- Verified: SQL executed on real Postgres with Supabase-style roles (RLS and column grants tested), all Edge Functions type-check, simulated front-end flows pass.
