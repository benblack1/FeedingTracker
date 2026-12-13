# Nuzzle — Simple Breastfeeding Tracker

A calm, 1-tap breastfeeding tracker designed for sleep-deprived, one-handed nursing sessions — works offline, installs right onto your iPhone Home Screen, and keeps all data privately on your phone.

**Live App:** [https://benblack1.github.io/FeedingTracker/](https://benblack1.github.io/FeedingTracker/)

## Install on iPhone (Takes 10 Seconds)

1. Open [https://benblack1.github.io/FeedingTracker/](https://benblack1.github.io/FeedingTracker/) in **Safari** on her iPhone.
2. Tap the **Share** button (square with upward arrow).
3. Tap **Add to Home Screen** → **Add**.

Nuzzle launches full-screen with its own Pure Milk Drop icon (matching iOS Tinted, Dark, and Default themes), keeps data locally in IndexedDB, and works offline even with no signal.

## Features

- **1-Tap Core Loop:** 1 tap on **L** or **R** to start, 1 tap on the other side to switch while preserving per-side minutes, and 1 tap on **End Feeding** (with an 8-second **Undo** toast).
- **Optional 1-Tap Mode:** Toggle **Tracking mode** to **1-Tap** under `⋯` Settings for simpler tracking — 1 tap logs the starting side and timestamp with no timer to stop, and automatically suggests the opposite side next time.
- **Smart Next-Side Cue:** Recommends which side to start with next (defaults to alternating the starting side per lactation consultant guidelines) and shows the last feeding right at the top.
- **Subtle Recovery:**
  - *Forgot to hit end?* After 45 minutes, a gentle banner lets you pick `10m / 15m / 20m / 25m` or an exact end time.
  - *Started late?* Tap the `Started ...` pill to nudge the start time earlier.
  - *Forgot to record or need a fix?* Tap `+ Log past` or tap any row in **Recent Feedings** to adjust minutes (`-5 / -1 / +1 / +5`), swap sides, or delete.
- **3 AM OLED Night Mode:** True black `#000000` theme with warm low-glare tones (follows iPhone appearance automatically, plus a 1-tap Sun/Moon toggle).
- **Resilient On-Device Storage:** Uses IndexedDB + a synchronous `localStorage` active-timer mirror, wall-clock timestamp math (immune to screen lock/sleep), persistent storage requests, and optional JSON backup export/restore under `⋯`.

## Local Development

```bash
npm install
npm run dev
```

### Tests & Production Build

```bash
npm test
npm run build
```

### Regenerating Icons & iOS Splash Screens

```bash
npm run generate-pwa-assets
```
