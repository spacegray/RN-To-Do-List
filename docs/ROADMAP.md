# Plan & Figure roadmap

Last updated: December 23, 2026 (sorted the "Site changes" list into five batches). Planning only: nothing below is built unless marked **Done** or **Built**.
Every phase gets a mockup and a plan before it's built.

**Ease:** 🟢 easy · 🟡 medium · 🔴 hard (outside approvals, missing APIs, or a lot of work)
**Tier:** Free · Plus (see [Tiers](#tiers-and-stripe))

---

## Big decisions

| Decision | Choice | Why |
|---|---|---|
| Backend and database | **Supabase** (Postgres) | Sign-in, Row Level Security, encrypted secret storage (Vault), server functions, scheduled jobs, live updates and file storage in one free tier. SQL migrations and access rules are what employers ask about. |
| Hosting | Vercel (web), Expo's EAS build service (phone apps, later) | Already in use; connect Vercel to GitHub for automatic deploys and preview links |
| AI | Claude API through a Supabase server function | The key never reaches the browser; limits and costs are tracked per user |
| Payments | Stripe (test mode for the portfolio) | Checkout + customer portal + webhooks |
| Language | TypeScript everywhere, Zod for checking data | |

Other databases considered: Neon + Drizzle + Clerk (more pieces to wire), Firebase (no SQL), Convex (less common on job listings).

---

## Phases

### Site changes (asked for Dec 23, 2026)

Thirteen ideas from the "Site changes" list, in suggested order: the small things met every day first, then the bigger
features that lean on them. Anything that changes the look gets a mockup first.

**Batch 1: writing and editing tasks** 🟢

| Feature | Ease | Today, and what changes |
|---|---|---|
| Keyboard stays closed in full screen until a line or task is tapped | 🟢 | **Built** (Dec 2026). Check on an iPhone |
| Edit a task's words: double-click on a computer, one tap on a phone | 🟢 | **Built** (Dec 2026). A single click on a wide screen still opens the details pane. On phones, a task with a link also gets a pencil |
| Click an empty list on a computer to start a task | 🟢 | **Built** (Dec 2026). The space under the tasks works too. Enter starts the next one, Esc discards |
| Commas stay one task, with a "Break into 3 tasks" button | 🟢 | **Built** (Dec 2026), on every list and in the calendar. The button shows while typing and again after adding. Separate lines, sentences and semicolons keep splitting |
| Clickable links in tasks, in the list and while editing | 🟡 | **Built** (Dec 2026). A tap on the link opens it, a tap on the other words edits. An "Open" button shows under the text while editing. Only `http`, `https` and `www.` links |

**Batch 2: look and play** (one mockup for all three)

| Feature | Ease | Notes |
|---|---|---|
| Balloon cluster at the top drifts away from the mouse | 🟢 | **Built** (Dec 2026). Each balloon floats on its own and comes back. They stay still for people who ask for less motion |
| Screen saver button: the landing background, moving, with only a way back in | 🟢 | **Built** (Dec 2026). It hides the screen but does not lock it. Reminder banners wait until you are back |
| Notepad and calculator icons with the "&" logo at the top left | 🟢 | **Built** (Dec 2026). Three keys in a row: notepad, "&", calculator. Also on the screen saver's button. Tablet and desktop; phones keep the "&" alone |

**Batch 3: password on notes** 🔴

| Feature | Ease | Notes |
|---|---|---|
| Password protection for chosen notes | 🔴 | **Built** (Dec 2026), live. One password for all locked notes, plus a one-time recovery code. Titles stay readable. Original plan: encrypt the note on the device so neither the server nor a synced device can read it without the password. A forgotten password means the note is gone, so that has to be plain when setting it. Locked notes leave search, previews, exports and reminder text. Same work as "Private journal mode" (phase 8): build it once |
| Folders for notes: Finance, Travel, Personal | 🟢 | **Built** (Dec 2026), live. Templates start in a matching folder. Later: people's own folder names |
| Note templates: trip budget, basic expenses, home expenses, split a bill, trip itinerary | 🟡 | **Built** (Dec 2026), live. Dollars only for now. |

**Batch 4: Plan for me** 🟡

| Feature | Ease | Notes |
|---|---|---|
| Give a list one due date and get a suggested day for each task | 🟡 | **Built** (Dec 2026), live. Needs no AI: time guesses from simple rules that people can correct, spread over days around tasks already due. Shown as a draft to approve, move or undo; nothing changes until then. It picks days, not hours. Gets better with Google Calendar events (phase 4) and AI time estimates (phase 6) |

**Batch 5: bigger projects**

| Feature | Ease | Notes |
|---|---|---|
| Connect Claude, GPT or Gemini | 🟡 | Already planned in [phase 6](#phase-6-ai), with an API key or OpenRouter. Needs encrypted key storage first |
| Outlook and Teams calendar | 🟡 | Already planned in [phase 4](#phase-4-calendar), after Google Calendar |
| Slack | 🟡 | New. Start with "save a Slack message as a task". Needs its own Slack app and sign-in |
| Documents tab in the bottom bar, to keep and edit documents | 🟡 | **Built Dec 27, 2026:** a fourth tab for saved template sheets, with the stack of templates when it's empty and its own walkthrough. Notes now shows only notes. Still to do: longer writing as a document, and uploads such as PDF or Word, which need private storage, size limits and a way to delete them with the account |
| My desk: a themed office with your own photos and keepsakes | 🔴 | Themes: mid-century modern, futuristic, posh, home, studio, 80s high-rise. Theme art lives in Cloudinary. People's own photos need private storage, size limits and a way to delete them with the account. Start with a mockup of one theme |

### Themes, photos, trips and receipts (asked for Dec 24, 2026)

In suggested order. One mockup covers the first four batches.

| Batch | Feature | Ease | Notes |
|---|---|---|---|
| A | **Site Themes**: one small panel, the same on the landing page and in the app, with a labelled Theme button in the header | 🟢 | **Built** (Dec 2026). Ledger (the default) or Playful, light or dark, and colors, in about half the height. It took the place of a separate "Customize your experience" step. Ledger's own landing page: **live** (Dec 29, 2026; redrawn in black, white and lime Dec 31) |
| A | Custom presets fold away in the color panel | 🟢 | **Built** (Dec 2026), closed to begin with. The row still shows the saved mixes as small dots and how many there are |
| B | Photos in notes and docs, in Cloudinary | 🔴 | **Live** (Dec 2026) for notes and template sheets on the web ([setup steps](PHASE-1.md#turning-on-photos)). Up to 10 a note, 40 a day and 200 a person. Masked to fit the page (taped print, rounded, full width); a tap enlarges. Private photos need Cloudinary's **authenticated** type with signed links, signed on our server after checking whose photo it is. Shrunk and stripped of location before upload; size limits; deleted with the note and the account. Locked notes: no photos until they can be encrypted too. **Decided:** its own Cloudinary account, away from client work: a free account has one product environment, and everything in it shares the same keys and 25 monthly credits |
| C | Paste trip links and get cards in the itinerary | 🟡 | Paste one or many. Reads a page's public preview (title, picture, description) on our server where the site allows it, blocking internal addresses. Sorted into activities, food and stays, then onto days, for the person to correct |
| C | Tripadvisor links | 🟡 | Their terms ban automated reading of their pages, and the API (Terra: 1,000 free lookups once, then about 1.5 cents each) doesn't allow storing what it returns. So: take the name from the link, keep the link, and let the person add their own notes and photos |
| D | Receipts: photo → store, date, total, tax and items | 🟡 | Reads on the device first (free, less accurate), AI later. People confirm before anything is saved. Attaches to an expense sheet or a bill split as proof, even when nothing could be read. Needs batch B |
| D | Business write-offs on the go | 🟡 | Quick buttons: mileage, parking and tolls, client meals, supplies, phone and internet share, subscriptions, home office, licences and fees. Each with date, amount, purpose and receipt. Mileage uses the IRS rate for the date (2026: 72.5 cents to June 30, 76 cents from July 1); check it every January and July. Records only, not tax advice |
| D | Export write-offs | 🟢 | CSV by category for tax software and spreadsheets, a PDF with receipts, and the AI-friendly text version |
| D | Daily travel allowances (US per diem) | 🟢 | For write-offs and business trips: the official GSA rates for lodging and meals by city or ZIP. Found on [Free Public APIs](https://www.freepublicapis.com/tags/travel); check its terms and limits, or read the GSA's own data, before building |
| E | `llms.txt`: a short plain-text guide for AI assistants | 🟢 | A file at `planandfigure.com/llms.txt` saying what Plan & Figure is and does, with links to the public pages (home, privacy, terms, help when there is one). Public facts only, nothing about anyone's account. Not every assistant reads it, so it adds to normal search listings and doesn't replace them |
| E | Public holidays in the calendar | 🟢 | A small label on the day, by country, with an on/off switch. "Plan for me" could skip them. From [Free Public APIs](https://www.freepublicapis.com/tags/travel): the Public Holiday API covers over 100 countries. Check its terms and limits first |
| E | Install Plan & Figure from the website | 🟢 | **Built:** a web app manifest and a "Download the app" button on the landing page and in the tools. Chrome and Edge open their install window; other browsers show the steps. Opening it with no connection still needs a service worker. Store versions are in [phase 12](#phase-12-phone-apps) |
| E | Help me write: **Expand** and **Polish** | 🟡 | In notes, documents and a task's details. Select some words, see the suggestion beside the original, then keep it or not. Needs the AI connection in [phase 6](#phase-6-ai). Locked notes are never sent |
| Later | An assistant connected to your mail and calendar, to stay ahead of tasks | 🔴 | Reads new mail and offers a short list of suggestions, each with the email it came from. Examples: a manager asks for a report by Friday (add the task, due Friday); a partner asks what you think about a trip (reply, or add to the itinerary); an article someone sent (save to read); a card payment is coming up (set a reminder, or mark it paid); a plane ticket (start the trip). Every suggestion can be added, dismissed, or tuned with **Don't suggest this kind** and **Find more like this**, and those choices can be seen and undone in settings. Suggests only: nothing is sent or added without a yes. Never opens payment links or pays. Reading Gmail needs Google's restricted-scope review, with a paid security assessment. **Start with:** forward an email to a private Plan & Figure address, which needs neither |

### Now: small fixes

| Feature | Ease | Notes |
|---|---|---|
| Colors pill on the landing page, palette button in the app toolbar | 🟢 | **Done** |
| Colour panel themes the whole app: headings, subtext, outlines, calculator keys, progress bar | 🟡 | Mocked up. Colours adjusted until readable; priority and danger colours stay fixed; Classic look until someone picks colours; lighter shades in dark mode |
| Time next to the date ("FRI, NOV 27 · 9:41 AM") | 🟢 | Mocked up |

### Next: lists, the shelf and voice (pulled forward from phases 2 and 3)

**Built on the `lists-shelf` branch (Nov 30, 2026):** multiple lists, moving and bulk-deleting tasks, the shelf in all
three looks, save / take out / use again, and the tablet and desktop layouts, all syncing. Voice to text is next.

> **Revisit: list limit.** The planned free-plan cap of 5 active lists is switched off (`MAX_ACTIVE` in
> `src/lib/lists.ts` is `null`). There's no paid plan to upgrade to yet, and lists cost almost nothing to store.
> Decide again when building subscription tiers (phase 7.5) or the settings page (phase 2): keep it off, bring it
> back for Free, or set a high safety cap (around 50). Better reasons to pay are sync, AI, sharing and storage.

The database already has a `lists` table (name, position, soft delete) and every task already belongs to a list, so
this is mostly app work. One small migration adds `color`, `emoji`, `kind` (work, school, personal) and `archived_at`.

| Feature | Ease | Notes |
|---|---|---|
| Multiple to-do lists: create, rename, recolour, delete, duplicate | 🟢 | Each list gets a name, colour and optional emoji. Delete goes to the recycle bin with Undo. No limit for now (see the note below) |
| Move tasks between lists; select and select all | 🟢 | Long-press or checkbox mode; "Move to…" and "Delete" for the selection |
| The shelf: where saved lists live | 🟡 | One place for active and saved (archived) lists. Three looks, same data: **List** (default, plain and accessible), **Bookshelf** (each list is a spine in its colour, with a progress band), **File cabinet** (drawers by work, school, personal). Saved lists would never count towards a limit |
| Save (archive) and restore a list; "Use again" | 🟢 | "Use again" copies a saved list with everything unchecked, so packing or grocery lists become reusable templates |
| Wide screens show more | 🟡 | Phone: one column, as now. Tablet (768 px+): shelf + list side by side. Desktop (1200 px+): shelf, list, and a details pane for the selected task (notes, due date, priority, tag, created and done times) |
| Voice to text | 🟢 | **Built** (Dec 2026): microphone on the add-task field, the calendar's day panel and notes. Chrome, Edge and Safari; the button hides in Firefox and in phone apps until phase 12 |

### Phase 0: groundwork

| Feature | Ease | Tools |
|---|---|---|
| Checks on every push (types, lint, tests) | 🟢 | GitHub Actions |
| Automatic deploys and preview links | 🟢 | Vercel's GitHub connection |
| Error tracking and analytics | 🟢 | Sentry, PostHog (free; never records what people type) |
| App ready for other languages (English and Spanish first) | 🟢 | i18next, expo-localization |
| Security headers, including a Content Security Policy | 🟢 | Vercel config |
| Vulnerable-package and leaked-key alerts | 🟢 | Dependabot, GitHub secret scanning |
| Short design notes and a `SECURITY.md` | 🟢 | |

### Phase 1: accounts, database and security

| Feature | Ease | Notes |
|---|---|---|
| Connect Supabase | 🟢 | In progress |
| Sign in with Google, GitHub, Microsoft, email link | 🟢 | Supabase Auth |
| Sign in with Apple | 🟡 | Needs the $99/year Apple Developer account |
| Move local tasks and notes into the account on first sign-in | 🟡 | |
| Roles: user, admin, super admin | 🟡 | Checked by the database, not just hidden in the interface |
| Row Level Security on every table, blocking by default | 🟡 | |
| Two-factor login, required for admins | 🟢 | |
| Encrypt sensitive fields (journal, dreams, onboarding needs, users' AI keys) | 🟡 | Supabase Vault |
| Bot protection on sign-up | 🟢 | Cloudflare Turnstile (free) |
| Privacy policy, terms, 13+ age rule | 🟢 | **Done** (`/privacy`, `/terms`). Google sign-in needs the first two |
| Export my data, delete my account | 🟢 | **Done:** Markdown, CSV or JSON download; delete with a 7-day grace period and a nightly erase job. Apple requires deletion for App Store apps |
| Nightly database backup | 🟢 | GitHub Action, since the free plan has no backups |

### Phase 2: onboarding, settings and core lists

| Feature | Ease | Notes |
|---|---|---|
| Onboarding: goals (get organized, track dreams, split bills, fun calculator) | 🟢 | Sets the first screen and featured tools |
| Use for work, school, personal (any mix) | 🟡 | Work: priorities, Outlook/Teams calendar, meeting notes, paste an email to make tasks. School: lists per class, assignment due dates, exam countdowns, study timer, scientific calculator. Personal: grocery/packing/gift lists, journal, bill splitter, celebrations |
| Look and feel: low stimulation, balanced, high energy, minimal/zen | 🟢 | |
| "No frills" switch | 🟢 | Turns off every character animation and joke (see [Phase 3.5](#phase-35-frills-characters-and-jokes)); low stimulation and minimal/zen turn it on by default |
| Reminder style: gentle, standard, in your face | 🟢 | Quiet hours always apply |
| Task-help slider (1–5) | 🟢 | From "stay out of my way" to break-downs and one-task focus mode |
| Optional "what helps you" presets (ADHD, dyslexia, autism, Type A, neurotypical) | 🟡 | Ask about needs before diagnoses; private, encrypted, never in analytics |
| Settings page for all of the above | 🟢 | Everything changeable later |
| Multiple task lists, moving tasks, the shelf | — | Moved to [Next](#next-lists-the-shelf-and-voice-pulled-forward-from-phases-2-and-3) |
| Smart order (overdue, due soon, priority), with pinning and reset | 🟢 / 🟡 | **Built:** Smart / Mine toggle, drag to reorder (mouse and touch), drag onto a shelf list to move |
| Folders for notes | 🟢 | |
| Location on tasks and notes, with "Open in Maps" | 🟢 | Mapbox or OpenStreetMap search **Mocked up Dec 23, 2026** with travel times: pick drive, walk or bike on an event with a place, see when to leave, and add "Leave by" to Tasks. Mapbox is the pick. Free each month (checked Dec 23, 2026): 100,000 directions, 100,000 address lookups, 50,000 map views. Needs a Mapbox account, a key limited to our addresses, map credits on screen and a privacy page section |
| Recycle bin (30 days) | 🟢 | |
| Recurring tasks and subtasks | 🟡 | |
| Search and a ⌘K command palette | 🟡 | |
| Google Classroom import | 🔴 | Each school must approve it |

### Phase 3: quick wins

| Feature | Ease | Notes |
|---|---|---|
| Date, time and weather widget | 🟢 | Open-Meteo (free, no key) **Mocked up Dec 23, 2026** in the week and trip views. Free for non-commercial use only, under 10,000 calls a day; ads or a paid plan would need Open-Meteo's paid plan. Credit Open-Meteo on screen **Weather built Dec 2026** in the month, week and agenda views |
| Voice input button | — | Moved to [Next](#next-lists-the-shelf-and-voice-pulled-forward-from-phases-2-and-3) |
| Celebration when a real list is finished | 🟢 | At least 3 tasks, list at least about an hour old, done over time; follows the stimulation setting |
| Quotes (motivational and satirical), daily horoscope | 🟢 | Curated set + ZenQuotes; horoscope generated once a day per sign |
| Send tasks to any calendar as a file | 🟢 | `.ics`, Google and Outlook "add event" links |
| Visual focus timer | 🟢 | |
| Read aloud | 🟢 | Built-in browser and phone voices |
| Moon mode: moon phase, plus warnings when a planet is in retrograde ("Mercury retrograde starts Tuesday. Double-check that email.") | 🟢 | `astronomy-engine` library (free, works offline) works out phases and retrogrades; no API needed. Off by default, for fun; pairs with the horoscope |

### Phase 3.5: frills (characters and jokes)

Optional animations that ride on features that already exist or are planned. The app keeps its name; the
characters are the personality. Everything here is original art (no real superheroes, logos or celebrity GIFs),
built with **Rive** (free plan, web and phones; reacts to app events) or Lottie as a simpler fallback.

**When frills stay off:** the "No frills" switch is on, the device asks for reduced motion, battery saver is on, or
the device is too slow (the app checks frame rate and falls back to a plain check mark). Nothing breaks either way.

| Frill | Rides on | What it does | Ease |
|---|---|---|---|
| **Chop Chop** (ninja) | Paste a paragraph → tasks (phase 6), task break-downs | Listens to your pasted email or rant, then karate-chops it into tasks | 🟡 |
| **Nagatha** (diva coach) | Reminders, "in your face" level (phase 5) | Dramatic nags: "Darling. The invoice. It's been three days." | 🟡 |
| **Zen** (calm monk) | Low-stimulation mode, finished tasks | A slow nod and a quiet check mark; the only character low-stim users see unless they pick another | 🟢 |
| **Captain Strikethrough** | Finished list (celebration, phase 3) | Swoops in and slashes the list with a giant red marker-sword | 🟡 |
| **The Hype Squad** | Finished list, streaks | Points at the screen: "You're awesome." | 🟡 |
| **The Grindstone** | Focus mode and timer (phase 3), big-task break-downs (phase 6) | One task on screen while your hero sharpens their blade; or drop a big scary project on the stone and it comes off as small, sharp tasks | 🟡 |
| **Put a bird on it** button | Any task, list or note | Slaps a bird on it, wobbles, and marks it extra awesome (a little sparkle and a ★ in the list); tap again to remove. Bird drawn in-house, a few variations | 🟢 |

- Users pick their sidekick in onboarding (phase 2), and can turn each character on or off in Settings.
- Characters follow the stimulation setting: high energy gets the full show, balanced gets short versions, low stimulation gets Zen or nothing.
- Avoid "superhero" in names and marketing (Marvel and DC may still hold a "Super Heroes" trademark).
- "Put a bird on it" is a well-known comedy catchphrase; short phrases can't be copyrighted, but keep the bird art our own.

### Phase 4: calendar

| Feature | Ease | Notes |
|---|---|---|
| Calendar view of tasks with due dates | 🟢 | **Built:** month and week views, mini month on the shelf, week agenda panel, add a task on a picked day |
| See Google Calendar events next to tasks (read-only) | 🟡 | **Mocked up Dec 1, 2026.** Opt-in "Connect calendar" button, separate from Google sign-in. Reads the next few weeks of events in the browser (Google Identity Services token client, `calendar.events.readonly`); events stay on the device and are never stored in Supabase. Shown as outlined blocks in the month and week views and the week agenda; clicking one offers "Make it a task". Read-only; a Reconnect button when Google's one-hour access runs out. Needs: Calendar API enabled in Google Cloud, the scope added to the consent screen, test users listed. Sensitive scope: Google's review (demo video, privacy policy section) before it's open to everyone. Privacy policy and terms get a Google Calendar section Mocked up again Dec 23, 2026 with weather and travel times **Built Dec 2026**, main calendar only, hidden until the Google setup in docs/PHASE-1.md is done. Later: choose other calendars (needs one more permission), and let Plan for me work around events |
| Suggested lists from upcoming events | 🟢 | Built-in rules, nothing sent to an AI service: trip → "Packing list", dinner or party → "Groceries", birthday → "Gift ideas", appointment → a "Bring insurance card" task the day before. Card with Add list / Not now; dismissed suggestions don't come back. AI suggestions later (phase 6) |
| Import a calendar file | 🟢 | **Asked for Dec 2026.** Upload an `.ics` file from any calendar; pick which events become tasks |
| Subscribe to a calendar link | 🟡 | **Asked for Dec 2026.** Paste a private `.ics` link (Google, Outlook and iCloud all offer one) and it refreshes on a schedule. Works without Google's review, so it could ship before the Google connection. The link is a secret: store it encrypted, fetch it on the server, and block internal addresses |
| Make tasks from an event | 🟡 | **Asked for Dec 2026.** "Plan this" on an event suggests the tasks it takes. Built-in checklists first (trip, party, move, interview, doctor); AI for everything else (phase 6). Nothing is added until the person picks what to keep |
| Two-way Google Calendar sync | 🟡 | Up to 100 test users before Google's verification review (Plus). Builds on the read-only connection above. **Sending tasks is built** (Dec 24, 2026), not live: they go to a calendar the app makes for itself. Bringing changes back from Google, and sending while the app is closed, are not built |
| Outlook and Teams calendar | 🟡 | Microsoft Graph (Plus) |
| iCloud calendar | 🔴 | No web API; use a subscription link, or the device calendar in the phone app |

### Phase 5: reminders and notifications

| Feature | Ease | Notes |
|---|---|---|
| Web push notifications | 🟡 | **Asked for Dec 2026.** Needs a service worker, permission asked at the right moment (never on first load), and a stored subscription per device; reuses the email reminders' scheduler. iPhone only after "Add to Home Screen" |
| Own sender for sign-in emails | 🟢 | **In progress.** Supabase's built-in sender is for testing (a few emails an hour, and only to the project's team). Trying Gmail SMTP from a dedicated account first; if Google keeps refusing it, a domain plus Resend. See `docs/PHASE-1.md` |
| Email reminders | 🟢 | **Built** (Dec 2026), switched on: "Email me" on a task, when it's due, an hour or a day before. Branded email with the task and a button that opens it. Resend's free plan is 100 a day, shared with sign-in codes, so reminders stop at 10 a day per person and 60 in total |
| Reminder levels and quiet hours, time zones | 🟡 | Scheduled server jobs |

### Phase 6: AI

| Tier | What | Ease |
|---|---|---|
| Free, no AI service | List-type detection by keywords, templates, the existing task parser | 🟢 |
| Free, on-device | Browser built-in AI in desktop Chrome (support still changing); Apple's on-device AI in the iPhone app | 🟡 |
| Free, small daily allowance (you fund it) | Paragraph or pasted email → tasks; short task break-downs | 🟡 |
| Connected account or Plus | Chat helper, smart packing lists with weather, budget shopping picks, dream interpretation, long summaries, screenshot → tasks | 🟡 |

**Asked for Dec 2026.** Both need their own mockup and plan first.

| Feature | Ease | Notes |
|---|---|---|
| Break it down (inspired by Goblin Tools) | 🟡 | A button on any task suggests the steps, with a "how small?" slider. **Explain** opens a guide: what you need (tools, parts, time), the steps, and tips. Example: "Build IKEA bed" → tools, build order, "get a second person for the frame". Answers link to the sources they used, the maker's own manual comes first, and safety-critical jobs (electrics, gas, medicine) say to use a professional. Our own design and wording, not a copy. Needs subtasks (phase 2) |
| Trip packing list | 🟡 | "Pack for Costa Rica" reads the trip from the calendar (San José on Feb 20, Manuel Antonio Feb 22 to 27) and suggests what and how much, from the length, the places' weather and the plans. No activities on the calendar: clothes for the weather, with spare changes. Choose **Standard**, **Light packer** (wash and re-wear) or **I'll try my luck** (bare minimum, with a wink). Open-Meteo covers a forecast up to about 16 days out and typical weather before that. The quantity rules work without AI; AI adds activity-specific items |

- Users connect their own AI through **OpenRouter sign-in** (one click) or by **pasting an API key** (OpenAI, Anthropic, Google AI Studio). Paid ChatGPT, Claude or Gemini subscriptions can't be used by other apps.
- Default model: Claude Opus 5.5. Claude Haiku 5.5 is an option for simple, high-volume jobs to cut costs.
- Not possible: pulling Google or DuckDuckGo AI summaries (no API, against their terms); Reddit and TripAdvisor data (paid or approval-only).

### Phase 7: admin panel

| Feature | Ease |
|---|---|
| Users: search, view, disable, change roles, export or delete data | 🟡 |
| Announcements: scheduled, aimed at user groups; feeds a "What's new" page | 🟢 |
| Feature switches and remote settings (no redeploy) | 🟡 |
| Email and push campaigns with opt-out | 🟡 |
| Analytics: active users, return rate, feature use, drop-off | 🟢 (PostHog) |
| AI usage and cost per user, adjustable limits | 🟡 |
| Audit log of admin actions | 🟢 |
| Feedback and support inbox | 🟢 |
| Maintenance mode, A/B tests | 🟢 |

### Phase 7.5: tiers and Stripe

See [Tiers and Stripe](#tiers-and-stripe). Adds a subscribers view to the admin panel. 🟡

### Phase 8: writing (notes, journal, dream journal)

| Feature | Ease | Notes |
|---|---|---|
| Formatting toolbar (bold, italic, cross out, size, colour, highlight, alignment, case) | 🔴 | **Done on the web** with Tiptap; old notes needed no conversion. Still to do: the iOS and Android apps |
| Note styles: sticky note, legal pad, dark, wall (marker or spray paint), whiteboard, concrete (chalk), comic thought bubble | 🟢 | Google Fonts (Permanent Marker, Caveat, Rock Salt, Bangers), CC0 textures |
| Journal with stationery presets (dot grid, graph, linen, kraft, vintage letter, botanical, minimalist, Y2K, travel, night sky) | 🟢 / 🟡 | Mood tag, daily prompt, streaks, full-screen writing, private lock |
| Dream journal: symbol guide and recurring-theme charts, no AI needed | 🟢 | Write the symbol guide ourselves (dream dictionaries are copyrighted) |
| Dream interpretation with AI | 🟡 | Plus; only sent when the user taps "Interpret" |
| Private journal mode (encrypted on the device) | 🔴 | Not even the server can read it; AI can't either; a lost passcode loses the entries |
| GIPHY in notes | 🟢 | Free key, "Powered by GIPHY", G/PG filter; paused in low-stimulation mode |
| Photos and screenshots in notes | 🟡 | File picker, paste, drag and drop; camera and library on phones; shrunk before upload; Supabase Storage (Plus storage limit) |
| Free image library | 🟢 | Unsplash or Pexels, with photographer credit |
| Dream journal as its own app | — | Not now; kept separate in the code so it can split off later |
| App name | Dec 2026 | Renamed from Daypad to **Plan & Figure**, at planandfigure.com, with the "&" calculator key as the logo. Earlier research: Smart Planner, Capeable, Chop Chop, Nag & Brag, Grindstone and others; the campy ideas became characters (phase 3.5) |

### Phase 9: calculator suite

| Feature | Ease |
|---|---|
| Paper tape you can send to a note, and tap to use an answer again | **Done** |
| Plain-English math ("15% of 82", "3 days from Friday") | 🟡 |
| Tip and split in the calculator, which can become a Split a bill doc | **Done** |
| Discount and sales tax: the final price, what you save, a remembered tax rate | **Done** |
| The answer as you type; paste a number | **Done** |
| Currency conversion (Frankfurter, free) | **Done** |
| Unit conversion | **Done** |
| Days between dates; loan and mortgage | 🟢 |
| Scientific mode (mathjs, never `eval`) | 🟡 |

### Phase 10: sharing, export, translation, pop-out

| Feature | Ease | Notes |
|---|---|---|
| Travelers, travel details, costs, links and photo places in itineraries; split trip costs into a bill | 🟢 | **Live** (Dec 2026). One photo at the top, one per day, the rest in a gallery. Emails and booking codes stay out of exports |
| Invite people to view a copy of an itinerary or a bill, with comments and reactions | 🟡 | **Live** (Dec 2026). A private link for each person to a copy from when it was last sent; comments and reactions on the whole trip, a day, a plan or a place to stay; "Stop sharing" any time. Signed-in senders, 15 emails a day each. |
| Places to stay with a map and booking link details, a note from the host, upcoming trips and recent docs on the shelf | 🟢 | **Live** (Dec 2026). Maps from OpenStreetMap; its free service is for light use, so move to a paid map if traffic grows |
| Two or more people editing the same doc | 🔴 | After invites. Edits go box by box, so two people in different boxes don't overwrite each other. The owner gets a protected copy when sharing starts, then regular saved versions with who changed what, and can restore any of them. Supabase Realtime |
| Shared lists with live updates | 🟡 | Plus; Supabase Realtime |
| Share sheet (Messages, Mail, AirDrop), text and email links | 🟢 | |
| Print, PDF | 🟢 | PDF **built** on the web (Dec 2026): tickable boxes for tasks, formatted notes. Phone apps still need Expo print |
| Image (PNG, JPG) | 🟢 | |
| TXT, Markdown, CSV | 🟢 | **Built** (Dec 2026): plain text and a version for AI assistants from any list or note; CSV in "Download my data" |
| Word (DOCX), which also opens in Pages | 🟡 | `docx` library (Plus) |
| Pages format directly | 🔴 | No tool writes Pages files; Word covers it |
| Google Drive | 🟡 | Narrowest Drive permission; can convert to a Google Doc (Plus) |
| Calendar file for Apple, Google, Outlook, Android | 🟢 | |
| Translate a note or list | 🟢 | Chrome's built-in translator; DeepL free plan elsewhere |
| Pop-out window that stays on top (Chrome, Edge) | 🟡 | Notes: **live** (Dec 29, 2026), with Document Picture-in-Picture and a normal small window elsewhere. Plain notes only: locked notes and templates stay in the app. The calculator: **live** (Dec 30, 2026), in the same window, one at a time |
| Always-on-top desktop app | 🔴 | Tauri or Electron, later |

### Phase 11: shopping

| Feature | Ease | Notes |
|---|---|---|
| Send a grocery list to Instacart | 🟡 | Apply for an Instacart developer key |
| Amazon cart | 🔴 | Only with exact Amazon product IDs |
| Budget-based item picks | 🔴 | Hand off to Goodfind |

### Phase 12: phone apps

| Feature | Ease | Notes |
|---|---|---|
| Test versions: TestFlight and Google Play internal testing | 🟡 | **Asked for Dec 2026.** Expo already builds native apps, so there's no wrapper to add: EAS Build, then TestFlight and Play's internal track. Needs an Apple Developer account ($99 a year) and a Google Play account ($25 once; new personal accounts must run a closed test before going public). Also needs phone sign-in links, "Sign in with Apple", and phone versions of the note formatting and microphone |
| iOS and Android in the stores | 🟡 | After testing: store pages, screenshots, privacy forms, review |
| Phone push notifications, device calendar, on-device voice | 🟡 | |
| Home-screen widgets | 🔴 | **Asked for Dec 2026.** Today's tasks with check-off, and quick add. Written natively per platform, so it comes after the test builds. On the web, the pop-out window (phase 10) is the closest thing |
| Location reminders ("when I get to the store") | 🔴 | |

---

## Tiers and Stripe

> **Revisit:** list limit is off for now; see the note under [Next](#next-lists-the-shelf-and-voice-pulled-forward-from-phases-2-and-3).

| Plan & Figure Free | Plan & Figure Plus (about $3–4 a month or $30 a year) |
|---|---|
| Tasks, unlimited lists, the shelf, notes, folders, journal | Shared lists |
| Dream journal with the symbol guide and theme charts | Dream interpretation with AI |
| Calendar view, calendar file export, reminders | Two-way Google and Outlook sync |
| Voice input, read aloud, focus timer | |
| All accessibility features and onboarding preferences (always free) | |
| Free and on-device AI, a small daily allowance | AI included (no key needed); smart packing; screenshot → tasks |
| Export to TXT, PDF, image, calendar; download all your data (always free) | Word (DOCX) and Google Drive export |
| GIPHY | Photo uploads with more storage, stationery and texture packs |
| | Shopping integrations |

**How Stripe fits:** Checkout for paying, the customer portal for changing or cancelling, and a webhook that tells a
Supabase server function to update the user's plan. Test mode for the portfolio (test cards, no real charges).
About 2.9% + 30¢ per payment once live. Phone apps generally must use Apple and Google in-app purchases for digital
subscriptions; RevenueCat handles that (free for small apps).

---

## Security checklist

1. Sign-in: Google, GitHub, Microsoft, email; two-factor for everyone, required for admins
2. Row Level Security on every table; admin rights checked in the database; admin actions logged
3. HTTPS and Supabase disk encryption, plus encrypted sensitive fields (Vault)
4. Optional private journal encrypted on the device
5. Zod checks on all input; formatted notes cleaned before display (XSS); Content Security Policy
6. Rate limits on sign-in and AI; Cloudflare Turnstile on sign-up
7. Collect less: no typed text in analytics, personal details stripped from error reports
8. No secret keys in app code; GitHub secret scanning; Dependabot
9. Nightly backups
10. Data export, account deletion, retention rules
11. `SECURITY.md` and an OWASP Top 10 checklist

---

## Costs

| Item | Cost |
|---|---|
| Supabase, Vercel, PostHog, Sentry, Resend, Open-Meteo, GIPHY, Unsplash | Free tiers |
| Domain (optional) | About $12/year |
| Apple Developer account | $99/year (Apple sign-in, iPhone app) |
| Claude API | Pay per use; set a monthly cap |
| Stripe | Free to set up; fees per payment once live |

Free-tier catches: Vercel's free plan is non-commercial; Supabase pauses free projects after a week without activity and has no backups.

## Trip itinerary: links, currencies and ideas

- **Details from links** (built, not live): reads the address, meeting point, adult price and photo from booking and activity pages, and fills in only what's empty. Goes live with the site and the `share` function. Sites that refuse automated reading are left alone.
- **Costs in any currency** (built, not live): a currency for each cost, a Convert panel, and a trip total in dollars that keeps the rate and its date.
- **Plan for me on an itinerary** (picker built with sample ideas, shown only in test versions): needs a source of real places and ratings, such as Google Places, and Claude to choose between them. Both are paid services, called from a server function with a daily limit for each person. Google limits how long its place details can be kept, so that has to be settled before picks are saved.
