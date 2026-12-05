# BulkUp — Lean Bulk Tracker

An installable, offline-first PWA built from the *Lean Bulk Guide*. Vanilla JS with no build step, and all data stays on your device (localStorage).

## Features

- **Home dashboard:** calorie, protein and weekly-workout rings, the next workout with a Start button, a weekly streak and a weight sparkline.
- **iPhone app feel:** installs to the Home Screen with a splash screen for each iPhone size, large titles, a frosted tab bar and no zoom or bounce.
- **Targets:** calories and macros from Mifflin–St Jeor × activity, a 5/10/15% surplus, and 1.6–2.2 g/kg protein.
- **Food log:** 30 Nepali-friendly foods (dal bhat, momo, bhatmas, chiura…), portion stepper and custom foods.
- **Train (Gym):** the 4-day upper/lower program with set logging, double-progression tips ("add 2.5 kg"), a rest timer and history.
- **Train (Home, no equipment):** Home A and Home B use push-up, sit-up/crunch and plank variations, each with start and end photos and step-by-step instructions. A hold timer covers the planks, and a "level up" prompt moves you to a harder variation once you hit the top of the range.
- **Weight:** daily weigh-ins, a 7-day average chart and a weekly check-in that suggests +150 / −100 kcal when you're off target 2 weeks running.
- **Backup:** export and import your data as JSON.

## Run locally (Windows)

```powershell
# 1. Extract the zip (PowerShell)
Expand-Archive -Path .\bulk-tracker.zip -DestinationPath .
cd bulk-tracker

# 2. Serve it (any static server works)
npx serve .
# then open http://localhost:3000
```

No Node? Use `python -m http.server 8080` and open http://localhost:8080.

Opening `index.html` by double-clicking won't work, because ES modules and the service worker need a server.

## Install on your phone

A PWA needs HTTPS to install. The easiest way is GitHub Pages:

```powershell
cd bulk-tracker
git init
git add .
git commit -m "BulkUp PWA"
git branch -M main
git remote add origin https://github.com/SalonChand/bulk-tracker.git
git push -u origin main
# Then: GitHub repo → Settings → Pages → Branch: main / root → Save
```

Open `https://salonchand.github.io/bulk-tracker/`:

- **iPhone (Safari):** tap Share → Add to Home Screen.
- **Android (Chrome):** tap ⋮ → Install app.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | App shell and tab bar |
| `styles.css` | Dark, mobile-first styles |
| `app.js` | All logic: targets, food, training, weight, storage |
| `data.js` | Food database, the gym program and the home program (edit here to change exercises or foods) |
| `home-exercises.js`, `img/` | Home exercise photos and instructions |
| `sw.js` | Offline cache; bump `CACHE` when you change files |
| `manifest.webmanifest`, `icons/`, `splash/` | Install metadata, icons and iPhone splash screens |

Food values are approximate. This is not medical advice.

## Credits

The home exercise photos and instructions come from [free-exercise-db](https://github.com/yuhonas/free-exercise-db), which is public domain (Unlicense).
