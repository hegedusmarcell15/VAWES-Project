//! Looks for a new version, and installs it when the person asks for it.
//! The page shows the popup (src/desktop/UpdatePopup.jsx); this side does the work.

use std::{sync::Mutex, thread, time::Duration};

use serde::Serialize;
use tauri::{async_runtime, AppHandle, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::settings;

const LOOK_EVERY: Duration = Duration::from_secs(3 * 60 * 60);

#[derive(Clone, Copy, Default, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
enum Step {
    #[default]
    None,
    Available,
    Downloading,
    Installing,
    Error,
}

#[derive(Default)]
struct Updates {
    step: Step,
    found: Option<Update>,
    received: u64,
    total: Option<u64>,
    looking: bool,
    /// The last look could not reach the server.
    offline: bool,
}

/// What the page asks for.
#[derive(Serialize)]
pub struct Report<'a> {
    state: Step,
    current: String,
    version: Option<&'a str>,
    notes: Option<&'a str>,
    date: Option<String>,
    received: u64,
    total: Option<u64>,
    looking: bool,
    offline: bool,
}

fn change(app: &AppHandle, edit: impl FnOnce(&mut Updates)) {
    edit(&mut app.state::<Mutex<Updates>>().lock().unwrap());
}

pub fn start(app: &AppHandle) {
    app.manage(Mutex::new(Updates::default()));
    let app = app.clone();
    thread::spawn(move || {
        async_runtime::block_on(look(&app));
        // Only right after the start: later it could stop the music in the middle of a song.
        if settings::get(&app).auto_update {
            install(&app);
        }
        loop {
            thread::sleep(LOOK_EVERY);
            async_runtime::block_on(look(&app));
        }
    });
}

/// The person asked for it.
pub fn look_now(app: &AppHandle) {
    change(app, |updates| updates.looking = true);
    let app = app.clone();
    async_runtime::spawn(async move { look(&app).await });
}

async fn look(app: &AppHandle) {
    change(app, |updates| updates.looking = true);
    let result = match app.updater() {
        Ok(updater) => updater.check().await,
        Err(error) => Err(error),
    };
    change(app, |updates| {
        updates.looking = false;
        updates.offline = result.is_err();
        // No connection: the next look may find something.
        let Ok(found) = result else { return };
        if matches!(updates.step, Step::Downloading | Step::Installing) {
            return;
        }
        updates.step = if found.is_some() { Step::Available } else { Step::None };
        updates.found = found;
    });
}

pub fn with_report<T>(app: &AppHandle, use_it: impl FnOnce(&Report) -> T) -> T {
    let state = app.state::<Mutex<Updates>>();
    let updates = state.lock().unwrap();
    let found = updates.found.as_ref();
    let report = Report {
        state: updates.step,
        current: app.package_info().version.to_string(),
        version: found.map(|update| update.version.as_str()),
        notes: found.and_then(|update| update.body.as_deref()),
        date: found.and_then(|update| update.date).map(|date| date.date().to_string()),
        received: updates.received,
        total: updates.total,
        looking: updates.looking,
        offline: updates.offline,
    };
    use_it(&report)
}

pub fn install(app: &AppHandle) {
    let mut update = None;
    change(app, |updates| {
        if matches!(updates.step, Step::Available | Step::Error) {
            update = updates.found.clone();
        }
        if update.is_some() {
            updates.step = Step::Downloading;
            updates.received = 0;
            updates.total = None;
        }
    });
    let Some(update) = update else { return };

    let app = app.clone();
    async_runtime::spawn(async move {
        let progress = app.clone();
        let finished = app.clone();
        // The download is checked against our signing key before anything is started.
        let result = update
            .download_and_install(
                move |size, total| {
                    change(&progress, |updates| {
                        updates.received += size as u64;
                        updates.total = total;
                    })
                },
                move || change(&finished, |updates| updates.step = Step::Installing),
            )
            .await;
        // When it works, the installer closes this app and opens the new one.
        if let Err(error) = result {
            eprintln!("The update failed: {error}");
            change(&app, |updates| updates.step = Step::Error);
        }
    });
}
