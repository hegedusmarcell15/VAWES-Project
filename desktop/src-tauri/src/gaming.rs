//! Game mode: shortcuts that work in every program, and noticing when a chosen game opens.
//! The page keeps the choices (src/desktop/gaming.js) and does the actual playing.

use std::{
    collections::{HashMap, HashSet},
    sync::{atomic::Ordering, Mutex},
    thread,
    time::Duration,
};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

use crate::{page, programs, quiet};

const LOOK_EVERY: Duration = Duration::from_secs(3);

/// What the page wants. An empty list means that part is switched off.
#[derive(Deserialize)]
pub struct Wishes {
    /// What to do -> the keys, like "next" -> "Control+Alt+ArrowRight".
    shortcuts: HashMap<String, String>,
    quiet: bool,
    games: HashSet<String>,
}

#[derive(Serialize)]
pub struct Reply {
    /// Shortcuts another program already uses.
    taken: Vec<String>,
    running: HashSet<String>,
}

#[derive(Default)]
struct Gaming {
    games: HashSet<String>,
    running: HashSet<String>,
}

pub fn start(app: &AppHandle) {
    app.manage(Mutex::new(Gaming::default()));
    let app = app.clone();
    thread::spawn(move || {
        // A game that restarts itself is gone for a moment, so it counts as closed after two looks.
        let mut missing = HashSet::new();
        loop {
            thread::sleep(LOOK_EVERY);
            let state = app.state::<Mutex<Gaming>>();
            let wanted = state.lock().unwrap().games.clone();
            if wanted.is_empty() {
                continue;
            }
            let now = open_games(&wanted);
            let mut gaming = state.lock().unwrap();
            if gaming.games != wanted {
                continue; // Changed while looking.
            }
            let next = after_look(&gaming.running, &now, &mut missing);
            if next != gaming.running {
                gaming.running = next.clone();
                drop(gaming);
                page::tell(&app, "games", next);
            }
        }
    });
}

fn open_games(wanted: &HashSet<String>) -> HashSet<String> {
    programs::running().into_values().filter(|name| wanted.contains(name)).collect()
}

fn after_look(before: &HashSet<String>, now: &HashSet<String>, missing: &mut HashSet<String>) -> HashSet<String> {
    let gone: HashSet<String> = before.difference(now).cloned().collect();
    let kept = gone.difference(missing).cloned();
    let next = now.iter().cloned().chain(kept).collect();
    *missing = gone;
    next
}

pub fn apply(app: &AppHandle, wishes: Wishes) -> Reply {
    quiet::WANTED.store(wishes.quiet, Ordering::Relaxed);

    let games: HashSet<String> = wishes.games.iter().map(|game| game.to_lowercase()).collect();
    let running = open_games(&games);
    {
        let state = app.state::<Mutex<Gaming>>();
        let mut gaming = state.lock().unwrap();
        gaming.games = games;
        gaming.running = running.clone();
    }

    let keys = app.global_shortcut();
    let _ = keys.unregister_all();
    let mut taken = Vec::new();
    for (action, shortcut) in wishes.shortcuts {
        let name = action.clone();
        let result = keys.on_shortcut(shortcut.as_str(), move |app, _, event| {
            if event.state == ShortcutState::Pressed {
                page::tell(app, "shortcut", &name);
            }
        });
        if result.is_err() {
            taken.push(action);
        }
    }
    Reply { taken, running }
}

/// True for the chosen games and the well-known ones.
pub fn is_game(app: &AppHandle, exe: &str) -> bool {
    programs::is_known_game(exe) || app.state::<Mutex<Gaming>>().lock().unwrap().games.contains(exe)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn set(names: &[&str]) -> HashSet<String> {
        names.iter().map(|name| name.to_string()).collect()
    }

    #[test]
    fn a_game_counts_as_closed_only_after_two_looks() {
        let mut missing = HashSet::new();
        let open = after_look(&set(&[]), &set(&["cs2.exe"]), &mut missing);
        assert_eq!(open, set(&["cs2.exe"]));
        let restarting = after_look(&open, &set(&[]), &mut missing);
        assert_eq!(restarting, open);
        assert_eq!(after_look(&restarting, &set(&[]), &mut missing), set(&[]));
    }

    #[test]
    fn a_quick_restart_is_not_noticed() {
        let mut missing = HashSet::new();
        let open = set(&["cs2.exe"]);
        assert_eq!(after_look(&open, &set(&[]), &mut missing), open);
        assert_eq!(after_look(&open, &open, &mut missing), open);
        assert_eq!(after_look(&open, &set(&[]), &mut missing), open);
    }
}
