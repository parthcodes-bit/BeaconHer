# SafeNet 4.1 update notes

## Included in this update
- Refreshed glossy/glass-style visual treatment for cards, buttons, navigation and the SOS screen.
- SOS hold duration increased to 3 seconds, with an explicit confirmation step and clear demo-mode messaging.
- Schedule entries can now be edited or removed; schedule data continues to use the existing local-storage/cloud-sync mechanism.
- Contact and reminder copy now explains the cloud-sync and notification limitations more accurately.

## Important: SOS delivery is NOT live yet
This package does not send SMS, push notifications, phone calls, or emergency dispatch. The SOS screen intentionally says so. A real delivery implementation still needs:
1. An SMS provider account and verified sender/recipient setup.
2. Server-side secrets and a secured server function (never put provider secrets in `config.js` or browser JavaScript).
3. Web Push VAPID keys, a service worker, registered device subscriptions, and notification permission from each contact.
4. A server-side trusted-contact lookup, authentication checks, rate limits, duplicate protection, alert logs, and delivery-result handling.
5. End-to-end tests with consenting contacts and clear opt-in/opt-out controls.

Do not rely on this prototype for emergency response. In an immediate emergency, contact local emergency services or a trusted person directly.

## Restore your Supabase configuration
The uploaded ZIP contained the placeholder values in `config.js` (`YOUR-PROJECT-REF` and `YOUR_SUPABASE_ANON_PUBLIC_KEY`). Before running this package, restore your own Supabase Project URL and publishable/anon public key in `config.js`. Never use a `service_role` or secret key in the browser.

## Schedule behavior
Schedule items are saved in the browser and synchronized through the existing `auth.js` user-data sync when signed in and correctly configured. This release does not yet provide guaranteed background reminders when the browser is closed or the device is offline.
