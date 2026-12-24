# Phase 1 plan: accounts, database and security

Status: **1a–1d done** (1d built and checked locally; Google and GitHub need their apps set up, then a live test) (1c tested against the local copy: upgrade to UUIDs with two tabs open, sending, pulling edits and deletes, second device, settings both ways, offline and back, a second account on the same device). Next: 1d.

## Goal

**Changed December 23, 2026:** the landing now asks people to sign in or try the app as a demo user, and signing out
empties the device (see "Whose device is it" under Sync). Signing in saves tasks, notes and settings to
the database so they follow you to any device, and sets up the pieces every later phase needs: users, roles, access
rules and a sync engine.

## Principles

- **Local first.** The app keeps reading and writing the on-device stores it has now, so it stays instant and works
  offline. A sync engine copies changes to and from the database in the background.
- **Locked by default.** Row Level Security on every table; no table is reachable from the app until a migration
  grants it; users can only ever see their own rows.
- **Everything in the repo.** Tables, rules and functions are SQL migration files in `supabase/migrations`, applied
  with the Supabase CLI. TypeScript types are generated from the database.
- **Built on a branch** (`phase-1-accounts`), merged to `main` when each piece works, so `main` stays deployable.

## Database

| Table | Columns (main ones) | Notes |
|---|---|---|
| `profiles` | `id` (= the sign-in user), `display_name`, `avatar_url`, `role` (`user` / `admin` / `super_admin`), timestamps | Created automatically on sign-up. Users can edit their name and avatar, never their role. |
| `settings` | `user_id`, `prefs` (JSON: theme, colours, saved colour sets, tour seen…), `updated_at` | One row per user |
| `lists` | `id`, `user_id`, `name`, `position`, timestamps, `deleted_at` | Created now so phase 2's multiple lists need no data move. Everyone starts with one list, "Tasks". |
| `tasks` | `id`, `user_id`, `list_id`, `title`, `done`, `due_at`, `tag`, `priority`, `created_at`, `completed_at`, `updated_at`, `deleted_at` | Reminder scheduling details stay on each device |
| `notes` | `id`, `user_id`, `title`, `body`, `calc` (saved calculator tape), `reminder_at`, `pinned`, timestamps, `deleted_at` | |

- **Soft delete:** `deleted_at` instead of removing rows, so deletes sync to other devices and the 30-day recycle bin
  (phase 2) comes free. A scheduled job clears rows deleted more than 30 days ago.
- **IDs:** switch from the current short IDs to UUIDs; existing local items get new IDs once, on first sign-in.
- **Stays on the device for now:** the calculator's working tape, drafts, which tab is open, reminder notification IDs.
- **Encrypted fields:** none of today's data is sensitive enough to need it; the encryption setup arrives with the
  journal, dream journal and onboarding answers.

## Access rules (RLS)

- `tasks`, `notes`, `lists`, `settings`: a signed-in user can read, add, change and delete only rows where
  `user_id` is their own ID; new rows must carry their own ID.
- `profiles`: users read and update their own row; only the name and avatar columns can be changed by the app.
- `role` changes only through a database function that checks the caller is a super admin (used by the admin panel
  in phase 7).
- Signed-out visitors can't read or write anything.

## Sync

1. Every local change marks the item "dirty" with a timestamp.
2. When signed in and online, dirty items are sent to the database in batches (every few seconds, and when the app
   goes to the background).
3. The app then asks for anything changed since its last sync, which brings in edits from other devices.
4. If the same item changed on two devices, the most recent change wins.
5. Live updates between open devices (Supabase Realtime) come in phase 10 with shared lists.

**Whose device is it** (`claimFor` in `lib/sync.ts`): what's on a device belongs to one account, or to the demo.

- Signing out sends anything unsent, then empties the device in every open tab. If something can't be sent, it asks first.
- Signing in after writing in the demo asks once whether to add it. The demo's examples never go into an account.
- Another account's things are never shown or offered. If they include changes that were never saved, the choice is to
  sign out and keep them for their owner, or erase them.

The merge, the dirty tracking and "most recent wins" are pure functions with unit tests, like the existing
persistence tests.

## Sign-in

| Method | When | Setup you'll do |
|---|---|---|
| Email link (no password) | Step 1b | None, already on |
| Google | Step 1d | Create an OAuth client in Google Cloud and paste its ID and secret into Supabase (I'll guide you) |
| GitHub | Step 1d | Create an OAuth app in GitHub settings, same idea |
| Microsoft, Apple | Later | Microsoft needs an Azure app; Apple needs the $99/year developer account |

Sign-in redirects back to `daypad.vercel.app` (and `localhost` while developing). Two-factor login is turned on
in phase 7, when the admin panel exists.

## Screens

- **Account button** in the toolbar (a person icon, or your avatar once signed in).
- **Sign-in sheet:** Continue with Google, Continue with GitHub, or email me a link; "Keep using without an account".
- **Account sheet:** name and avatar, sync status ("Synced just now" / "Offline, will sync later"), Export my data
  (JSON download), Sign out, Delete account (asks twice, deletes everything).
- **Privacy policy and terms pages**, linked from the sign-in sheet and the footer (Google requires both).

## Security extras in this phase

- Bot protection on sign-up with Cloudflare Turnstile (Supabase supports it directly).
- Account deletion runs in a Supabase server function (Edge Function), the only place the secret key is used; it
  never ships in the app.
- Nightly database backup with a GitHub Action, stored privately.
- `SECURITY.md` describing the rules above.

## Build order (each step: build, test, commit)

| Step | What | Ease |
|---|---|---|
| 1a | **Done.** Supabase CLI, migrations for the five tables, access rules, triggers (new user → profile, settings and a "Tasks" list; `updated_at` stamps), generated types, 17 database tests | 🟡 |
| 1b | **Done.** Email link and code sign-in, account button and sheets, name change, sign out | 🟢 |
| 1c | **Done.** Sync engine and first-sign-in merge, with unit tests | 🟡 / 🔴 |
| 1d | **Built.** Google and GitHub sign-in (buttons appear once each is switched on in Supabase) | 🟢 (plus your setup in Google and GitHub) |
| 1e | Privacy and terms pages, Turnstile, export data, delete account | 🟡 |
| 1f | Add the Supabase values to Vercel, deploy, nightly backups, `SECURITY.md` | 🟢 |

## What you'll need to do

- Done: Supabase CLI logged in and linked; Docker (OrbStack) installed for the local copy.
- Later steps: create the Google and GitHub OAuth apps, a free Cloudflare Turnstile key, and add two values to Vercel.
  I'll give exact steps at each one.

## Step 1b in detail: email sign-in and account screens

**Sign-in by email link or code.** The user enters an email; Supabase sends one email containing both a sign-in link
and a 6-digit code.
- The link signs you in when opened in the same browser.
- The code works anywhere: read the email on your phone, type the code on your laptop. It's also how the phone apps
  will sign in later, without needing deep links.
- No passwords to store, reset or leak.

**Pieces**

| Piece | What |
|---|---|
| `src/store/auth.ts` | Holds the session, user and profile; follows Supabase's sign-in and sign-out events; does nothing when Supabase isn't configured |
| Account button | Fourth toolbar button: a person icon signed out, your initials (or photo) signed in |
| Sign-in sheet | Email field, "Email me a sign-in link", "Keep using without an account"; Google and GitHub buttons arrive in 1d |
| Code sheet | "Check your email": 6-digit code boxes, Resend (after 60 seconds), Use a different email |
| Account sheet | Initials, name (editable) and email; Sign out. Export and Delete account arrive in 1e |
| Messages | Wrong or expired code, too many tries, offline, sent again |

**Development uses the local copy.** While developing, the app points at the local Supabase in Docker
(`.env.development.local`, not committed): sign-in emails land in a local inbox (Mailpit at `127.0.0.1:54324`) with no
sending limits. Production builds keep using the real project.

**Your setup (one time, in the Supabase dashboard):**
- Authentication → URL Configuration: Site URL `https://daypad.vercel.app`, plus redirect URL `http://localhost:8090`.
- Authentication → Emails → "Magic Link" template: add the code (`{{ .Token }}`) to the email. I'll give you the text.

**Not live yet.** Signing in won't save anything until the sync engine (1c), so 1b is merged to `main` but not
deployed until 1c works.

**Limits to know:** Supabase's built-in email sender only delivers to your own team's addresses and a few emails an
hour. Before real users can sign up, step 1f connects a proper sender (Resend, free for 3,000 emails a month).

**After your first sign-in:** one SQL line in the dashboard makes your account the super admin.

## Step 1c in detail: sync

**What syncs:** tasks, notes, and settings (theme, colours, saved colour sets, tour seen). **Stays on each device:**
reminder notification IDs and "already fired" flags, the calculator's working tape, drafts, open tab, filters.

### Local changes first

| Change | Why |
|---|---|
| IDs become UUIDs, once, on load (tasks and notes stores move to version 2) | The database uses UUIDs; every device must agree on an item's ID |
| Every task and note gets a `changedAt` stamp, set by each change that should sync (add, edit, done, priority, pin, reminder time, undo delete) | "Newest change wins" needs it. Notes keep `updatedAt` for sorting by last edit |
| A small `daypad.sync` store (saved on the device) | Which account this device last synced with, the last time it pulled, the default list's ID, and what it has already sent |

### The engine (`src/lib/sync.ts`, pure functions, unit-tested)

- **Find what to send:** compare the local items with what was last sent. New or changed items (newer `changedAt`)
  are upserted; items that were sent before but are gone locally are sent as deleted (`deleted_at`).
- **Apply what arrives:** a pulled row replaces the local item only if it's newer; a pulled delete removes it only if
  the local copy isn't newer. Pulled items keep this device's reminder details, and future reminders are scheduled.
- **Convert rows:** local times are milliseconds, the database uses timestamps; tasks get the account's "Tasks" list.

### When it runs (`src/store/sync.ts`)

- Right after sign-in, a few seconds after any change, when the app comes back to the foreground or back online, and
  every 30 seconds while open.
- **Send:** changed items in batches of 100. **Pull:** rows changed since the last pull (with a few seconds of overlap,
  since applying a row twice is harmless), 500 at a time.
- Failures retry with growing waits (5 s, 15 s, 1 min…). Nothing is lost while offline: unsent changes are simply
  still "newer than what was sent".

### First sign-in on a device

- **Account is empty:** everything on the device is sent up. Toast: "Moved 4 tasks and 2 notes into your account."
- **Account already has things** (signing in on a second device): both are combined, nothing overwritten. The sample
  tasks and notes Daypad starts with are dropped if untouched, so they don't pile up across devices.
- **This device last synced with a different account:** ask first. "This device has tasks from another account.
  Add them to this account, or start fresh?" Start fresh keeps a one-step undo until the app closes.

### Status you can see

| Where | What |
|---|---|
| Dot on the avatar | Green: synced · Amber: syncing or changes waiting · Grey: offline · Red: couldn't sync |
| Account sheet | "Synced just now" / "Syncing…" / "Offline. Changes will sync when you're back." / "Couldn't sync. Try again" button |

### Tests

- Unit tests for the engine: what gets sent, newest-wins in both directions, deletes and undo, sample-task cleanup,
  row conversion, ID migration.
- End to end in the browser against the local copy: sign in, add and edit tasks, check the database; clear the
  browser's storage to act as a second device, sign in, and see everything arrive; edit on both and confirm the
  newest edit wins; go offline, make changes, come back.

**After 1c:** the app is safe to deploy (your own email can sign in with the standard Supabase emails); step 1f adds the
Vercel settings and the proper email sender for everyone else.

### 1c notes from testing

- Two open tabs share one browser's storage, so the one-time ID upgrade must give the same IDs in both: new IDs are
  worked out from the old ones (`stableUuid`), never random.
- Sync waits until every saved store has loaded; starting earlier sent the starter tasks instead of the saved ones.
- Sync messages wait for the landing page to close, or they'd be hidden behind it.
- With the connection gone, the Supabase library retries for about 15 seconds before the status changes to "Offline".
- Not tested yet: "Add them to my account" (same path as a first sign-in, which is tested), and phone notifications for
  reminders that arrive from another device (needs a phone build).

## Step 1d in detail: Google and GitHub sign-in

**How it works (web).** "Continue with Google" or "Continue with GitHub" sends you to that site to approve, then back to
Daypad signed in. Supabase handles the exchange (the same one-time `?code=` as email links, so nothing new to secure).
Sync, the status dot and the account sheet work exactly as with email.

**What the app changes**

| Piece | What |
|---|---|
| Sign-in sheet | "Continue with Google" and "Continue with GitHub" buttons above the email field, with an "or" divider. Google's button follows Google's branding rules (their "G" logo, "Continue with Google") |
| Photo | Your Google or GitHub photo shows in the toolbar and account sheet, falling back to initials |
| Errors | Cancelled or failed sign-ins come back with a plain message in the sheet ("Google sign-in was cancelled"), and the address bar is cleaned up |
| Phones | The buttons are web-only for now; phone apps need deep links (phase 12) |

**Same email, different ways in.** Signing in with Google using the same verified email as your email-code account
lands in the same account (Supabase links verified matching emails). GitHub accounts with a private or unverified
email may become a separate account; the account sheet will show which way you signed in.

**Your setup**

*Google (Google Cloud console, about 10 minutes)*
1. Create a project named Daypad.
2. Google Auth Platform → Branding: app name **Daypad**, your support email. Audience: **External**, kept in
   **Testing** for now, with your two emails added as test users. Publishing comes after the privacy and terms pages (1e).
3. Clients → Create client → **Web application**:
   - Authorized JavaScript origins: `https://daypad.vercel.app`, `http://localhost:8090`
   - Authorized redirect URI: `https://vyuacpvdltolbeqzemiu.supabase.co/auth/v1/callback`
4. Copy the Client ID and Client secret into Supabase → Authentication → Sign In / Providers → **Google**, and enable it.

*GitHub (GitHub settings, about 3 minutes)*
1. Settings → Developer settings → OAuth Apps → **New OAuth App**:
   - Name **Daypad**, Homepage `https://daypad.vercel.app`
   - Authorization callback URL `https://vyuacpvdltolbeqzemiu.supabase.co/auth/v1/callback`
2. Generate a client secret; copy the Client ID and secret into Supabase → Sign In / Providers → **GitHub**, and enable it.

The client secrets go only into the Supabase dashboard. Never into the app, the repo or chat.

**Testing.** The local copy can't run Google or GitHub sign-in without a second set of OAuth apps, so the buttons are
built and checked locally (layout, error messages), then you try both on the live site after deploying, with your own
accounts.

### Google sign-in verification log

| Date | What | Notes |
|---|---|---|
| 2026-12-01 | Google's own sign-in button replaces the redirect flow on the web | Consent screen names `daypad.vercel.app` instead of the Supabase project address |
| 2026-12-01 | Supabase callback removed from the Google client and from Authorized domains | Only `daypad.vercel.app` remains, so it can be verified |
| 2026-12-01 | Branding filled in: name, logo, support email (`daypad-support@googlegroups.com`), home, privacy, terms | Logo: `assets/brand/google-logo-120.png` |
| 2026-12-01 | **Ownership of `https://daypad.vercel.app/` verified in Google Search Console** (URL-prefix property, HTML tag method) | Tag lives in `public/index.html`; keep it there. Screenshot saved locally in `docs/private/` (not in git) |
| Next | Wait 24 hours, then Branding → "I have fixed the issues" → Proceed | App is still in Testing; publish from Audience when ready |

### Sign-in email sender log

Supabase's built-in sender is only for testing: a few emails an hour, and it only delivers to the Supabase project's
team. Changing the email design also needs a custom sender (SMTP). The design is ready in
`supabase/templates/sign_in.html` (paste it into Magic Link and Confirm signup, subject "Sign in to Daypad").

| Date | What | Notes |
|---|---|---|
| 2026-12-01 | Created a dedicated Gmail account for sending (`daypadapp@gmail.com`), 2-Step Verification on, app password made | Personal email stays out of the emails |
| 2026-12-01 | Supabase → Authentication → Emails → SMTP: host `smtp.gmail.com`, port 465 (587 also tried), username `daypadapp@gmail.com`, sender name `Daypad` | Every send failed: Auth log says `535 5.7.8 Username and Password not accepted`. Likely Google holding back a brand-new account, or browser autofill in the username/password boxes |
| 2026-12-01 | Custom SMTP switched off; sends still returned 500 afterwards | Check the Auth log for the reason (for example the built-in sender refusing an address outside the team, or a template error). Google sign-in works meanwhile |
| 2026-12-01 | App now says "Daypad's server had a problem. Try again in a few minutes." for 5xx errors, instead of blaming the connection | supabase-js reports 500 as a retryable fetch error; `authErrorText` checks the status first |
| Next | After a day: new app password, type the username by hand (Esc on autofill), paste the password, Save, wait for "Reloading api with new configuration" in the logs, test | If it's still `535`, switch to a domain plus Resend (3,000 free emails a month, sender like `signin@<domain>`) |

## Moving to planandfigure.com (Dec 2026)

Daypad was renamed Plan & Figure. The code now uses `https://planandfigure.com` (`src/lib/legal.ts`, page metadata,
legal pages, sign-in email). Before deploying it, the outside services need the new address; the steps above that
name `daypad.vercel.app` are kept as they were done.

- [x] Vercel: `planandfigure.com` is on the `daypad` project, and `www` redirects to it.
- [ ] Vercel: redirect `daypad.vercel.app` to `planandfigure.com` (after sign-in works on the new domain).
- [x] Cloudflare DNS: the records Vercel lists for the domain.
- [x] Cloudflare Email Routing: `support@planandfigure.com` forwards to the support inbox (receiving only).
- [x] Sign-in email sender: Resend on `planandfigure.com`, connected in Supabase → Authentication → Emails → SMTP.
- [x] Supabase → Authentication → URL Configuration: Site URL `https://planandfigure.com`; keep `https://daypad.vercel.app` and `http://localhost:8090` as redirect URLs.
- [x] Supabase: migration `20261222120000_note_format.sql` applied to the live database (Dec 23, 2026).
- [x] Supabase: new sign-in email and subjects live, and codes set to 6 digits to match the app (it was 8). Don't push the whole `supabase/config.jsonc`: its Site URL is localhost.
- [x] Google Cloud → OAuth client: `https://planandfigure.com` is an Authorized JavaScript origin, and sign-in works there. The app is In production.
- [x] **Launched Dec 23, 2026** from `rebrand/plan-and-figure`.
- [ ] Google Cloud → Branding, then submit for verification: consent screen name **Plan & Figure**, homepage and privacy/terms links on the new domain, authorized domain `planandfigure.com`, and the new logo (`assets/brand/google-logo-120.png`).
- [ ] Google Search Console: add and verify `https://planandfigure.com/`.
- [ ] LinkedIn Post Inspector: refresh the new link preview.

## Turning on email reminders

Built and tested locally on the `mobile-toolbars` branch. Until these steps are done, "Email me" stays hidden for signed-in people.

- [x] (Done Dec 23, 2026) Apply the migration `20261223120000_email_reminders.sql` to the live database. Do this last, after the Resend key and the Vault secrets: "Email me" appears for signed-in people as soon as the table exists.
- [x] (Done Dec 23, 2026) Deploy the `send-reminders` function (no JWT check: it has its own secret). `REMINDERS_SECRET` is set. It answers 503 until `RESEND_API_KEY` is added.
- [x] (Done Dec 23, 2026) Function secrets: `REMINDERS_SECRET` (random) and `RESEND_API_KEY` (a sending-only Resend key for `planandfigure.com`, typed into the Supabase dashboard by its owner).
- [x] (Done Dec 23, 2026) Vault secrets: `reminders_url` (`https://vyuacpvdltolbeqzemiu.supabase.co/functions/v1/send-reminders`) and `reminders_secret` (the same random value).
- [x] Send one to yourself: a task due in a few minutes, "Email me" set to when it's due. **Tested Dec 23, 2026:** the email arrived one second after the due time.

### Locked notes and templates: before they go live

- [x] (Done Dec 23, 2026) Apply the migrations `20261223170000_locked_notes.sql` and `20261223180000_note_templates.sql` to the live database first. Without them, syncing notes fails for everyone who is signed in.
- [x] (Done Dec 23, 2026) Apply `20261223200000_note_folders.sql` to the live database before deploying folders, for the same reason. The email reminders one was left out again.
- [ ] Twice a year (January and July): refresh the state averages in `src/lib/salesTax.ts` from the Tax Foundation. California rates are looked up live.
- [x] (Applied later on Dec 23, 2026) `20261223120000_email_reminders.sql` was left out on purpose at first. It is now older than the newest applied migration, so when email reminders are switched on, push it with `--include-all` (dry run first).

## Turning on Google Calendar

The code is built. Who sees it is set by `EXPO_PUBLIC_GOOGLE_CALENDAR`: empty hides it, `on` shows it to everyone, `pending` shows it to everyone with a note about Google's "unverified app" warning, and `review` shows it only in a browser that has opened `https://planandfigure.com/?calendar=review` (`?calendar=off` hides it again). Until Google approves the app, 100 people in total can connect; if that gets close, go back to `review`. The weather needs no setup.

- [x] (Done Dec 24, 2026) Google Cloud → APIs & Services → Library: enable the **Google Calendar API** in the same project as sign-in.
- [x] (Done Dec 24, 2026) Google Auth Platform → Data Access → Add or remove scopes: add `https://www.googleapis.com/auth/calendar.events.readonly` and `https://www.googleapis.com/auth/calendar.app.created` (sending tasks), then **Update** and **Save**. Both were still listed after a reload.
- [x] (Dec 24, 2026) Connect a real calendar from the app on this computer. Its address, `http://localhost:8092`, and `http://localhost` are both listed on the web client. **Events showed up.**
- [x] (Done Dec 24, 2026) Send tasks to a real Google account from the app on this computer. **The Plan & Figure calendar and its tasks showed up.**
- [x] (Done Dec 24, 2026) Vercel → Environment Variables (Production): `EXPO_PUBLIC_GOOGLE_CALENDAR` = `review`, then deploy.
- [x] (Done Dec 24, 2026) Change it to `pending` and deploy: the owner chose to show it to everyone while Google reviews it.
- [x] (Done Dec 24, 2026) Back to `review` and deployed: Google's Data Access page says not to offer unverified scopes to the public, and to record the video on a hidden route.
- [ ] Search Console: verify `planandfigure.com` as a Domain property on the account that owns the Google Cloud project. Wait 24 hours, then Branding → View issues → I have fixed the issues. Google needs the branding verified and published before it accepts the scopes request.
- [ ] After Google approves both scopes: change it to `on`, then deploy.
- [ ] Connect a real calendar on the live site. Preview links can't: Google only answers the addresses listed on the client.
- [ ] Submit both scopes for Google's review: a reason for each, a short video, and the privacy page. Until it passes, people see an "unverified app" warning when they connect, and Google limits how many can.

## Turning on photos

Built and tested on this computer with a stand-in for Cloudinary. In this order:

- [x] (Done Dec 24, 2026) Supabase → Edge Functions → Secrets, typed in by the owner: `CLOUDINARY_CLOUD` (the cloud name), `CLOUDINARY_KEY` and `CLOUDINARY_SECRET`, from the Plan & Figure Cloudinary account (Settings → API Keys). Never the client-work account.
- [x] (Done Dec 24, 2026) Deploy the `photos` function (no JWT check: it checks who is asking itself).
- [x] (Done Dec 24, 2026) Apply `20261224120000_note_photos.sql` to the live database **before** deploying the app. Without the `photos` column, syncing notes fails for everyone who is signed in. The nightly clear-up reuses the reminder sender's Vault secrets.
- [ ] Private preview: add, enlarge, caption and remove a real photo, on a computer and an iPhone.
- [ ] Deploy the app. Set the privacy page's date to that day.
