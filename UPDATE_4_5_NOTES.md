# BeaconHer 4.5 — guest mode

- The app now opens directly in **guest mode** when nobody is signed in (no login wall). It also works before Supabase is configured.
- Guest data (contacts, schedule, profile, theme) stays in this browser only. SOS "Send from my phone" works for guests.
- Account-only features (backup/sync, Telegram auto alerts, live-location links, reminders, AI assistant) ask the user to sign in.
- Signing in is optional: top button "Sign in", or the banner. Creating a new account saves the guest data into it. Signing in to an existing account loads that account's data.
- Signing out of an account now saves first, then clears this browser's copy of that account's data (so the next person on the device does not see it), then returns to guest mode. If the save fails, the user is asked before anything is wiped.
