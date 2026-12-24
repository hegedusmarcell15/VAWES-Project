# VAWES desktop app

A Windows app that shows the VAWES website in its own window. The website is built into the app,
so the app gets the same features as the website, plus:

- music keeps playing after the window is closed (icon next to the clock),
- "Listening to VAWES" on Discord,
- updates from inside the app,
- a small mini player that stays on top,
- game mode: shortcuts that work in every program, and a song card over the game,
- quieter music while people talk on Discord or TeamSpeak,
- a playlist that starts by itself for each game,
- links that open the app: `vawes://egyutt/<user id>`.

Game mode only looks at the names of running programs. It never reads or changes a game.

## What is where

| File | What it does |
|---|---|
| `src-tauri/src/window.rs` | The window, closing it and quitting |
| `src-tauri/src/site.rs` | Gives the page its files, and answers `/__vawes/...` |
| `src-tauri/src/updates.rs` | Finds and installs new versions |
| `src-tauri/src/discord.rs` | The Discord status |
| `src-tauri/src/mini.rs` | The mini player window |
| `src-tauri/src/gaming.rs` | Game mode: the shortcuts, and noticing which game is open |
| `src-tauri/src/programs.rs` | The list of running programs |
| `src-tauri/src/quiet.rs` | Notices when somebody talks |
| `src-tauri/src/card.rs`, `card.html` | The song card over the game |
| `src-tauri/src/links.rs` | The `vawes://` links |
| `src-tauri/src/page.rs` | Sends news from the app to the page |
| `src-tauri/src/settings.rs` | The settings the app itself remembers |
| `src-tauri/src/tray.rs` | The icon next to the clock |
| `../src/desktop/` | The parts of the website that only the app shows |

## The signing key

Installed apps only accept an update that was signed with our key. It is in
`C:\Users\<you>\.tauri\vawes-desktop.key` and is **not** in this repository.

**Keep a copy somewhere safe, and never upload it.** If it is lost, everybody has to install the next
version by hand.

## Making a new version

You need Node, Rust and the Visual Studio C++ build tools. In PowerShell, from this folder:

1. Change `version` in `package.json`.
2. Write what is new in `update-notes.json` (with the same version).
3. Build it:

   ```powershell
   npm install --prefix ..
   npm install
   $env:TAURI_SIGNING_PRIVATE_KEY = Get-Content "$env:USERPROFILE\.tauri\vawes-desktop.key" -Raw
   $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = ""
   npm run build
   npm run release
   ```

4. The installer and `latest.json` are now in `release/`. Try the installer first.
5. If the new version needs something new on the website, publish the website first. (The Discord button
   in 2.2.0 opens `vawes.app/egyutt/...`.)
6. To publish, copy both to `backend/desktop-updates/` on the server: **the installer first,
   `latest.json` last**, because apps start downloading as soon as they see the new `latest.json`.

## Version 2.0.3 and older

Those were signed with an older key that is lost. They show the update, but cannot install it:
those people have to download and run the new installer once.
