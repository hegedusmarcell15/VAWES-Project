//! The app's own settings, kept in settings.json. Everything else is saved by the website.

use std::{fs, path::PathBuf, sync::Mutex};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    /// Show the song on Discord.
    pub discord_presence: bool,
    /// Show the "Listen along" button on Discord.
    pub discord_join: bool,
    /// Install a new version when the app starts, without asking.
    pub auto_update: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self { discord_presence: true, discord_join: true, auto_update: false }
    }
}

fn file(app: &AppHandle) -> Option<PathBuf> {
    Some(app.path().app_config_dir().ok()?.join("settings.json"))
}

pub fn load(app: &AppHandle) {
    let saved = file(app)
        .and_then(|path| fs::read_to_string(path).ok())
        .and_then(|text| serde_json::from_str::<Settings>(&text).ok())
        .unwrap_or_default();
    app.manage(Mutex::new(saved));
}

pub fn get(app: &AppHandle) -> Settings {
    app.state::<Mutex<Settings>>().lock().unwrap().clone()
}

pub fn change(app: &AppHandle, edit: impl FnOnce(&mut Settings)) {
    let state = app.state::<Mutex<Settings>>();
    let mut settings = state.lock().unwrap();
    edit(&mut settings);

    let Some(path) = file(app) else { return };
    if let Some(folder) = path.parent() {
        let _ = fs::create_dir_all(folder);
    }
    if let Ok(text) = serde_json::to_string_pretty(&*settings) {
        let _ = fs::write(path, text);
    }
}
