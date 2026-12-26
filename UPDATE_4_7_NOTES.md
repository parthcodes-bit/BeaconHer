# BeaconHer 4.7 — PWA + trusted-contact push alerts

- Kept the latest police-network index.html supplied separately (stations, chowkis, outposts, booths and mapped checkpoints).
- Added automatic service-worker registration, app install prompt, and a lightweight offline shell.
- Added contact.html so a trusted contact can explicitly opt in to push alerts on their own device.
- Added server-side, expiring, token-hashed, expiring push invitations and contact push subscriptions.
- SOS can now send Web Push to opted-in contacts while retaining Telegram, optional SMS, and manual phone fallback.
- Existing user accounts and tables are preserved; run `supabase/contact_push_schema.sql` to add only the new contact-push tables.
- Notification sound cannot be forced by the website; recipient device/browser settings control it.
