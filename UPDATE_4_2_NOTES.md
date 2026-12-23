# BeaconHer 4.2 — real backend

- SOS now sends SMS (Twilio adapter) to contacts who agreed, with a live-location link; alerts and per-contact delivery status are logged.
- Contacts have a consent checkbox; contacts without consent are never messaged (old contacts need "Confirm consent").
- Live-location links (`track.html`) for SOS and manual sharing; expire automatically; stop on sign-out.
- Schedule reminders via Web Push + service worker (`sw.js`), sent by a cron function even when the app is closed.
- AI safety assistant via the `safety-chat` function (Claude API, rate-limited).
- Fixed absolute script paths (`/config.js`) that broke GitHub Pages project sites.
- Setup steps: `BACKEND_SETUP.md`.
