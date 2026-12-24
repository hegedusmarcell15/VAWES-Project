//! Sends messages from the app to the page. The page listens in src/desktop/appLink.js.

use serde::Serialize;
use tauri::{AppHandle, Manager};

use crate::window;

pub fn tell(app: &AppHandle, kind: &str, value: impl Serialize) {
    let Some(page) = app.get_webview_window(window::MAIN) else { return };
    let message = serde_json::json!({ "kind": kind, "value": value });
    let _ = page.eval(format!("window.dispatchEvent(new CustomEvent('vawes-app', {{ detail: {message} }}))"));
}
