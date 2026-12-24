//! The main window.

use std::{thread, time::Duration};

use tauri::{
    plugin::TauriPlugin,
    webview::{Color, NewWindowResponse},
    AppHandle, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent, Wry,
};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_window_state::{AppHandleExt, StateFlags};

use crate::{mini, site};

pub const MAIN: &str = "main";

// autoplay: a song sent from another device may start without a click here.
// The other two keep the music and its timers exact while the window is hidden.
pub const BROWSER_ARGS: &str = "--autoplay-policy=no-user-gesture-required \
    --disable-features=msWebOOUI,msPdfOOUI \
    --disable-background-timer-throttling \
    --disable-renderer-backgrounding";

fn remembered() -> StateFlags {
    StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED
}

pub fn remember_size() -> TauriPlugin<Wry> {
    tauri_plugin_window_state::Builder::new().with_state_flags(remembered()).build()
}

pub fn open(app: &AppHandle) -> tauri::Result<()> {
    let on_link = app.clone();
    let on_new_window = app.clone();

    let window = WebviewWindowBuilder::new(app, MAIN, WebviewUrl::External("about:blank".parse().unwrap()))
        .title("VAWES")
        .inner_size(1280.0, 820.0)
        .min_inner_size(420.0, 560.0)
        .center()
        .background_color(Color(32, 42, 48, 255))
        .additional_browser_args(BROWSER_ARGS)
        .zoom_hotkeys_enabled(true)
        // Copying a link or a Wrapped picture must not ask for permission.
        .enable_clipboard_access()
        // Otherwise dragging songs inside the page would not work on Windows.
        .disable_drag_drop_handler()
        .on_navigation(move |url| {
            let ours = url.as_str() == "about:blank" || site::is_ours(url);
            if !ours {
                open_in_browser(&on_link, url);
            }
            ours
        })
        .on_new_window(move |url, _features| {
            // The mini player opens an empty window of its own; links go to the browser.
            if url.as_str() == "about:blank" {
                mini::opened(&on_new_window);
                return NewWindowResponse::Allow;
            }
            open_in_browser(&on_new_window, &url);
            NewWindowResponse::Deny
        })
        .build()?;

    // Closing the window keeps the music playing. "Kilépés" in the tray menu quits.
    let closing = window.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = closing.app_handle().save_window_state(remembered());
            let _ = closing.hide();
            page_visible(&closing, false);
        }
    });

    site::serve(&window)
}

pub fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        page_visible(&window, true);
    }
}

/// Tells the page if it can be seen, so it stops its animations while the window is closed.
fn page_visible(window: &WebviewWindow, visible: bool) {
    let _ = window.with_webview(move |webview| unsafe {
        let _ = webview.controller().SetIsVisible(visible);
    });
}

/// Quits. The page is left first, so it can still save how long the last song was played.
pub fn quit(app: &AppHandle) {
    let _ = app.save_window_state(remembered());
    if let Some(window) = app.get_webview_window(MAIN) {
        let _ = window.hide();
        let _ = window.navigate("about:blank".parse().unwrap());
    }
    let app = app.clone();
    thread::spawn(move || {
        thread::sleep(Duration::from_millis(600));
        app.exit(0);
    });
}

fn open_in_browser(app: &AppHandle, url: &Url) {
    if matches!(url.scheme(), "http" | "https" | "mailto") {
        let _ = app.opener().open_url(url.as_str(), None::<&str>);
    }
}
