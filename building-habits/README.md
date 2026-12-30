# Building Habits

A habit tracker for 2027 with a personal and a professional side. It runs in the browser, works offline, and can go on your phone's home screen.

**[Open the app](https://rodrigodmartinez.github.io/building-habits/)**

![The Day page: the focus for the half-year, a quote, the tasks that are due and the three things that make today a good day](images/day.png)

## What it does

- **Weekly goals and must-dos.** Some things you do a number of times a week, on any day. Others have their day. Each must-do can have a lighter version for bad days, so one missed day doesn't become two.
- **"Today is a good day if…"** Up to three things a day. Finish them and the rest is optional.
- **Bad habits.** Count them, and the weekly limit goes down as you manage to stay within it.
- **Tasks.** With subtasks, deadlines, reminders inside the app, and tasks that come back every week or month.
- **Coins and a shop.** Good habits earn silver, gold and platinum. You decide what the treats are and what they cost.
- **A focus for each side.** One main result for each half of the year, with a milestone every month.
- **A weekly report.** What you finished, what got in the way, and one thing to change.
- **A quote every weekday.** 261 of them, from Seneca to science fiction. Each one stays hidden until its day.

The Guide inside the app explains why each piece is there. It also has a demo with made-up goals, so you can look around first.

![The Day, Tasks and Week pages on a phone](images/phone.png)

## Start using it

1. Open the link above and read the Guide.
2. On a phone, add it to the home screen. iPhone: Safari, Share, Add to Home Screen. Android: Chrome, three dots, Add to Home screen.
3. To use it on more than one device, open Settings and connect your own Dropbox on each one. On an iPhone, connect from the home screen app.

## Your data

- It stays in your browser and, if you connect it, in your own Dropbox. There is no server, and the person who sent you the link can't see it.
- In Dropbox, the app only reaches its own folder. It keeps two files there, `personal.json` and `professional.json`. dropbox.com can bring back an earlier version of either.
- A device set to "Professional only" never opens the personal file.
- To cut off a device, disconnect it in Settings. To cut off all of them, remove the app from your Dropbox account.
- Without Dropbox, export a file from Settings now and then as a backup. Clearing the browser's data erases what is in the app.

## Publishing your own copy

1. Push this folder to a public GitHub repository.
2. In the repository, open Settings, Pages. Choose "Deploy from a branch", branch `main`, folder `/docs`, and save.
3. Open the address GitHub gives you. The app's Settings page shows the redirect address you need in the next step.
4. In the Dropbox App Console, create an app with Scoped access and App folder. In Permissions, turn on `files.content.read` and `files.content.write`, and submit. In Settings, add the redirect address exactly as shown, including the last slash.
5. Copy the **App key** into `docs/config.js`. Never publish the App secret. The app doesn't use it.
6. To let other people connect their Dropbox, press "Enable additional users" in the Dropbox app's Settings tab.

Each push updates the site, and each device picks up the new version the next time it opens with a connection.

Two warnings. Never put an exported data file in the repository, because it is public. And pages under the same github.io name share browser storage, so only publish pages you trust there.

## Working on the code

It is plain JavaScript with no dependencies. You need Node to build it, and Python with Playwright to run the checks.

| Folder or file | What it holds |
| --- | --- |
| `docs/` | The finished site. GitHub Pages publishes this folder and nothing else. |
| `docs/config.js` | The Dropbox app key. A build creates it once and never changes it again. |
| `src/` | The source. |
| `tests/` | The checks. `sh tests/run.sh` builds the app and runs them all. |
| `tools/quotes.mjs` | Writes the quotes out in plain text, or puts an edited list back. They are scrambled in `src/quotes.js` so nobody reads ahead by accident. |
| `build.mjs` | `node build.mjs` turns `src/` into `docs/`, and into one file, `out/Building-Habits-2027.html`, that opens without a site. |

Font: Archivo, SIL Open Font License 1.1. The license is in `src/archivo-LICENSE.txt`.
