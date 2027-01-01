<div align="center">

<img src="assets/icon.png" width="96" alt="Plan &amp; Figure app icon: a black ampersand on a lime calculator key">

# Plan & Figure

**Tasks, a calculator with a running tape, and notes with reminders, in one app.**

[Live app](https://planandfigure.com) · [Feature walkthrough](#feature-walkthrough)

![React Native](https://img.shields.io/badge/React_Native-0.88-61DAFB?logo=react&logoColor=black)
![Expo](https://img.shields.io/badge/Expo-SDK_58-000020?logo=expo&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Zustand](https://img.shields.io/badge/State-Zustand-443E38)
![Reanimated](https://img.shields.io/badge/Motion-Reanimated_4-7B63FF)
![Tests](https://img.shields.io/badge/tests-318_passing-1E7A5E)

</div>

<p align="center">
  <img src="docs/screenshots/tasks-light.png" width="200" alt="Tasks in light mode: a planner page with a leather ribbon, three open tasks and one done, and a new task being typed with its date already read as Tomorrow 5:00 pm">
  <img src="docs/screenshots/calc-dark.png" width="200" alt="Calculator in dark mode on drafting paper: a tape of past sums, 120 × 3 with its answer shown while typing, a Calc, Currency and Units switch, and Save, Tip, % off, Undo and Copy buttons">
  <img src="docs/screenshots/notes-light.png" width="200" alt="Notes in light mode on drafting paper: a pinned note called Café invoice with its saved calculation and a note written underneath">
  <img src="docs/screenshots/tour-calc-dark.png" width="200" alt="The guided tour on the calculator: a ring around the Tip button and a card explaining what it does">
</p>

## Overview

Plan & Figure (formerly Daypad) is a small productivity app for the things you jot down during a day: what to do, a quick sum, and a note to remember it by. A task typed as "Call mom tomorrow 5pm #family !" gets its due time, tag and priority automatically. A calculation can be saved to a note with one tap, as just the answer or the whole tape, and you can write underneath it. Notes can carry a reminder.

It runs on iOS, Android and the web from one TypeScript codebase. It works offline, follows the device's light or dark setting, and has a **"?" button** on every screen that walks through what's on it, a line or two at a time.

This repository started in 2023 as a single-screen React Native tutorial to-do list. Version 2 is a full rebuild: new architecture, state layer, design system, features and tests. The original commits are kept in the history.

## Feature walkthrough

### Home

- **"What would you like to do?"** The first page after the landing: Tasks, Calendar, Calc, Notes and Docs, plus shortcuts to plan a trip, write a list or split a bill. On a computer your shelf and your week sit on either side; on a phone they open from two buttons. The logo brings you back from anywhere.
- **Docs.** Your saved template sheets, such as trip plans and budgets, in one place.

### Tasks

- **Smart quick add.** Dates (`today`, `tonight`, `tomorrow`), 12 and 24 hour times (`5pm`, `14:30`), `#tags` and `!` for high priority are parsed as you type, and a preview chip shows what was understood before you add the task. A time already past today rolls to tomorrow.
- **Check, edit, prioritise.** Tap the box to complete a task, double-click the words (or tap them on a phone) to edit them inline, and tap the coloured dot to cycle priority. On a computer, click an empty part of the pad to start a task there.
- **One task, or several.** Commas stay in one task, with a "Break into 3 tasks" button. Separate lines and sentences become separate tasks, with "Keep as one" and Undo.
- **Links open.** Web links in a task are clickable in the list, and get an "Open" button while you edit.
- **Swipe to delete, with Undo.** A spring-driven pan gesture. The deleted task returns to the same position.
- **Plan for me.** Pick a finish date and get a suggested day for every undated task on a list, in order and around what's already on the calendar. Correct the time guesses, move tasks, then add them all at once, with one Undo.
- **Move a day, change a time.** Drag a task to another day in the month, week or agenda view. It keeps its time, with Undo. Click the time on a task to change its day and time.
- **Weather and Google Calendar.** A 16-day forecast on each day, and your Google events beside your tasks in the month, week and agenda views. Events are read-only, stay on the device, and turn into a task with one tap. Tasks can also go to a separate Plan & Figure calendar in your Google account. Connect from the calendar's toolbar or the top of Your week.
- **Filters and progress.** All, Today (due today or overdue) and Done, with live counts, a headline that updates ("3 of 5 done", "All done") and an animated gradient progress bar.
- **Smart sorting.** Open tasks first, then by priority, then by due time. Finished tasks sink to the bottom. Overdue tasks are labelled in red.

### Calculator

- **Running tape.** Every "=" adds a line to the tape. Open it to use an earlier answer in the sum you're typing.
- **The answer as you type.** `120 × 3` already says `= 360` before you press "=".
- **Tip and split.** Pick a tip and the number of people, then keep the answer on the tape or turn it into a Split a bill doc.
- **Discount and sales tax.** Type a price, take a percent off and add tax to see what you pay and what you save. Tax starts at the US average; type your own rate or use your location, and it's remembered.
- **Correct maths.** Operator precedence (`2 + 3 × 4 = 14`), floating point noise removed (`0.1 + 0.2 = 0.3`), desk-calculator percent (`200 + 10 % = 220`), divide by zero handled, thousands grouped.
- **Undo, step by step.** Undo rewinds one key press at a time (60 steps), even after "=". Long-press ⌫ clears.
- **Save to a note.** "Save result" saves the last line and "Save tape to a note", in the tape, saves every step. Either one opens a new note with the cursor ready under the calculation.
- **Pop-out calculator.** On a computer, keep the calculator in its own small window with the same sum and tape, next to a spreadsheet or a bill. It works like the note window: on top of other apps in Chrome and Edge.
- **Voice typing.** Tap the microphone and speak a task or a note. It uses the browser's own speech recognition (Chrome, Edge and Safari) and hides where there isn't one.
- **Export.** Any list or note, or all of them, as a PDF notepad sheet (boxes to tick, spare lines to type on, a link back to the app), a version written for AI assistants, or plain text. Made on the device. PDFs come phone-sized with large text, or as a full page to print.
- **Email reminders.** "Email me" on a task with a due date sends a branded email when it's due, or an hour or a day before. A Postgres schedule claims each reminder once and a Supabase Edge Function sends it, with retries and daily limits.
- **Currency converter.** Switch to Currency, pick two of 52 currencies and type an amount or a sum (`120 × 3`). Rates come from [Frankfurter](https://frankfurter.dev), show their date, and are saved for offline use. Save a conversion to a note or carry it into the calculator.
- **Unit converter.** Switch to Units for length, weight, volume, temperature, area and speed: 45 units, from cups to nautical miles. It remembers the last two you used for each, works offline, and takes sums (`3 × 26.2` miles).
- **Keyboard support on the web.** Numbers, `+ − * /`, Enter, Backspace, Esc, Cmd or Ctrl + Z, and pasting a number such as `$1,250.00`.

### Notes and reminders

- **Write under a calculation.** Saved calculations render as a formatted, copyable block with your text below.
- **Formatting.** Bold, italic, cross out, three text sizes, six text colors, four highlighters, alignment, and UPPER or lower case for the selected words. Each theme has its own readable shades. The text itself is still saved plain, so search and previews work as before. Web only for now.
- **Full screen.** Tasks and notes can fill the whole window. In a list, tap any empty line to write and press Enter for the next one. Esc goes back.
- **Pop-out window.** On a computer, open a note in its own small window and keep typing while you work somewhere else. In Chrome and Edge it stays on top of other apps; other browsers open a normal small window. It saves to the same note and closes with the app.
- **Room to write.** On phones a note fills the screen, on ruled paper, and stays above the keyboard.
- **Reminders.** In 1 hour, Tonight 8 pm or Tomorrow 9 am. On phones they are scheduled local notifications. On the web the app shows a banner and a browser notification while the tab is open.
- **Sounds.** Small effects for adding, finishing, moving and deleting tasks and for calculator keys, and a choice of three reminder alerts (Chime, Bell, Marimba). Made with Web Audio, so there are no sound files. Turn either off in Site Themes. Web only; phone apps use the phone's own notification sound. A sound check plays the alert until it's switched off, with a meter reading what the app sends to the speakers. A reminder that comes due while the browser is blocking sound rings as soon as it can.
- **Mission Control.** A sheet of frosted glass stuck to one side of the screen: what's next, switches for sounds and dark mode, and the sound check. Drag it, or move it with the arrow keys, and it sticks to the nearer side. Hide it in Site Themes.
- **Templates.** Start a note as a trip budget, basic expenses, home expenses, a split bill or a trip itinerary. Labeled boxes, totals as you type (sums in whole cents, so a split bill always adds up), and the same note as readable text for search, exports and older versions of the app.
- **Trips and sharing.** An itinerary holds who's going, places to stay on a small map, a note from the host, costs and photos. Invite people to a private copy of a trip or a bill: they react and comment with no account, each through a link of their own, and emails and booking codes are left out.
- **Folders.** Keep notes under Finance, Travel or Personal. Templates start in the one that fits, and a new note goes in the folder that's open.
- **Trip itineraries.** Say who's going (just you, a companion or a group), add each person's flight, train or other travel, and give the same travel to several people at once. Every plan can have a cost and a link. One photo sits at the top, one on each day, and the rest go to a gallery; they move with arrows or by dragging. "Split trip costs" fills in a new bill with the people and costs you choose. Emails and booking codes stay out of exports.
- **Split a bill.** Type the total, then tap 50/50, 60/40, 70/30 or Just tip, and swap who pays which part. Sales tax starts at the US average; "Use my location" fills in the exact city rate in California and the state average elsewhere in the US, through a small Vercel function (`api/tax-rate.mjs`). Pick how to pay (Venmo, PayPal, Apple Pay, Zelle, Apple Cash, cash or an IOU); Venmo and PayPal usernames become links.
- **Locked notes.** Lock a note with a password and it's encrypted on your device (AES-256-GCM, the key wrapped with PBKDF2) before it's saved or synced, so the database never holds readable text. One password covers every locked note, with a one-time recovery code in case it's forgotten. Notes lock again on Lock now, the screen saver, signing out, or 5 minutes away. Titles stay readable. Web only for now.
- **Pin, search, delete with Undo.** Pinned notes stay on top. Search is case and accent insensitive and also searches inside saved calculations. An empty new note, or a template nobody typed in, is discarded when you close it.

### Across the app

- **Light and dark mode.** A sun and moon toggle that morphs between icons, with a circular reveal animation. Starts from the device setting and remembers your choice.
- **The "?" guided tour.** A highlight ring springs to each control while a card says what it's for in a line or two. Each page has its own steps, and leaves out any that point at something it isn't showing. On a first visit it waits until no doc or sheet is open. On the web it works with the arrow keys, Enter and Esc.
- **Motion.** Springs for presses, toggles and the tab indicator. Layout animations when rows enter, leave and reorder. Screens slide in the direction of the tab you chose. A slowly drifting mesh gradient. Everything respects the system "reduce motion" setting.
- **Offline and private.** All data stays on the device. Nothing is sent anywhere.

## Design

The app began with the Playful look, which borrows from editorial interfaces: graph paper, thick black outlines with offset shadows, pill buttons and sticker-like colour, with a blurred multicolour mesh gradient for depth. The approved mockup is in [`design/mockup-v1.png`](design/mockup-v1.png).

| Token | Light | Dark | Use |
|---|---|---|---|
| Paper / Night | `#FAF8F3` | `#0E0D14` | Background with a 28 px grid |
| Ink | `#111111` | `#F4F1EA` | Text and outlines |
| Violet | `#4B2BFF` | `#8A75FF` | Accent text, gradients |
| Coral | `#FF5E57` | `#FF5E57` | Primary actions |
| Pink | `#FFB3D1` | `#FFB3D1` | Operator keys |
| Lime | `#D8F55B` | `#D8F55B` | Saved and active states, reminders |

There are two themes, picked in the Site Themes panel, on the landing page or in the app. **Ledger** is the default: a planner on a stone desk, with ivory paper, a charcoal shelf, thin icons and cognac leather as the accent, set in **Creato Display** (SIL Open Font License, in `assets/fonts`). Its landing page keeps its own black, white and lime with IBM Plex Sans. **Playful** has bold lines, a grid and drifting color. Both work in light and dark, and both can take your own colors. In Ledger, Calc, Notes and Docs lie on drafting paper. A **Minimal** switch takes the backgrounds, textures and page decoration out of either theme. Ledger is worked out from the same styles in `src/theme/ledger.ts`, so a new screen gets both looks.

Type is **Bricolage Grotesque** for headings and interface, and **JetBrains Mono** for numbers, labels and the tape. Colours, spacing, radii, type and motion live in one token file ([`src/theme/tokens.ts`](src/theme/tokens.ts)) and components never hardcode a hex value.

## Built with

| Area | Technology |
|---|---|
| App | React Native 0.88, Expo SDK 58, React 19, TypeScript (strict) |
| State | Zustand stores with `persist` middleware on AsyncStorage (localStorage on the web) |
| Motion | Reanimated 4 (springs, layout animations, UI-thread worklets) |
| Gestures | React Native Gesture Handler |
| Platform | expo-notifications, expo-haptics, expo-clipboard, expo-linear-gradient, expo-font |
| Quality | ESLint (eslint-config-expo), `tsc --noEmit`, Node's built-in test runner |
| Hosting | Vercel (static web export) |
| Visit counts | Vercel Web Analytics (web only, page address without its query) |

## Architecture

```text
App.tsx                 fonts, store hydration, shell, tab transitions, overlays
src/
  lib/
    calc.ts             calculator engine: a pure reducer with precedence, undo and tape
    currency.ts         conversion, rounding and rate checks
    units.ts            unit sizes, conversion and search
    parseTask.ts        natural language quick add and due date formatting
    reminders.ts        native notifications (reminders.web.ts for browsers)
    useNow.ts           ticking clock for overdue and "today" states
  store/                Zustand stores: tasks, notes, calc, rates, ui (tab, theme, tour, toast)
  screens/              TasksScreen, CalcScreen, NotesScreen
  components/           TaskItem, NoteEditor, TabBar, Header, HelpTour, Toast,
                        ThemeReveal, Backdrop, Bouncy, ReminderWatcher, tour.ts
  theme/                design tokens and useTheme()
tests/                  unit tests for the calculator engine and the task parser
design/                 approved mockup and app icon source
```

**Decisions worth noting**

- **Logic is pure and tested apart from the UI.** The calculator is a reducer (`state, action → state`) and the parser is a pure function with an injectable clock, so both run under Node's test runner with no React Native mocks.
- **One store per concern.** Tasks, notes, the calculator and UI state are separate Zustand stores. Components subscribe with selectors and `useShallow`, so a key press on the calculator doesn't re-render the task list. Each store persists only what should survive a restart (the undo stack and toasts don't).
- **Platform files instead of runtime checks.** `reminders.ts` and `reminders.web.ts` share one interface, and Metro picks the right file per platform.
- **State-driven tabs instead of a router.** Three peer tools with no deep links don't need URL routing, and keeping the active tab in the store lets the tour, toasts and "Save to note" switch tabs directly.
- **The tour measures the real UI.** Components register their views with `useTourTarget('key')`, and the overlay measures them on screen, so highlights stay accurate at any screen size and in both themes.

## Getting started

Requires Node 20.19 or newer.

```bash
npm install
npm run web        # open in the browser
npm run ios        # iOS simulator (development build)
npm run android    # Android emulator (development build)
```

| Script | What it does |
|---|---|
| `npm start` | Start the Expo dev server |
| `npm test` | Run the unit tests (calculator engine and task parser) |
| `npm run lint` | ESLint with the Expo config |
| `npm run typecheck` | TypeScript in strict mode |
| `npm run web:build` | Export the static web build to `dist/` |

Reminders on iOS and Android use native notification modules, so test them in a development build (`npx expo run:ios`) rather than Expo Go.

## Accessibility

- Every control has a role and a label. Checkboxes, tabs, filters and toggles expose their checked, selected or pressed state.
- Tap targets are at least 44 points, and text meets WCAG AA contrast in both themes.
- Live regions announce the calculator result, the quick add preview and toasts.
- Tasks offer Edit and Delete as accessibility actions, so swiping is never the only way.
- Motion follows the system "reduce motion" setting, including the theme reveal.

## Testing

318 unit tests cover sounds, tips and splits, discounts and sales tax, sending tasks to Google Calendar, photos in notes, time suggestions, the Ledger theme, the weather and Google Calendar, Plan for me (time guesses and the day planner), note formatting, note templates, locked notes, list and note exports, the calculator (precedence, rounding, percent, undo, divide by zero), currency and unit conversion, natural language dates, times, weekdays, tags and priority, list splitting, sync (paging, conflicts, account switching), export and ordering, plus database tests for the access rules, account deletion and email reminders. The app is also tested end to end in the browser on phone and desktop sizes, in light and dark mode, and with the keyboard.

<div align="center">

Designed and built by **Ayla Basha** · [LinkedIn](https://www.linkedin.com/in/aylabasha/)

</div>
