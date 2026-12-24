//! The small song card over a game. It never takes the keyboard or the mouse, so the game
//! keeps running as if nothing happened. The card itself is desktop/card.html.

use std::{sync::Mutex, thread, time::Duration};

use serde::{Deserialize, Serialize};
use tauri::{webview::PageLoadEvent, AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use windows::Win32::{
    Foundation::HWND,
    Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTOPRIMARY},
    UI::{
        HiDpi::GetDpiForWindow,
        WindowsAndMessaging::{SetWindowPos, HWND_TOPMOST, SWP_HIDEWINDOW, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW},
    },
};

use crate::{gaming, programs, window};

const NAME: &str = "card";
const WIDTH: i32 = 360;
const HEIGHT: i32 = 104;
const GAP: i32 = 20;
const SHOWN_FOR: Duration = Duration::from_millis(2900);

#[derive(Clone, Serialize, Deserialize)]
pub struct Card {
    title: String,
    text: String,
    cover: Option<String>,
    /// 0 to 1 when the volume was changed.
    volume: Option<f32>,
    /// A new song on its own is only worth a card inside a game.
    #[serde(default)]
    only_in_games: bool,
}

#[derive(Default)]
struct Cards {
    newest: Option<Card>,
    /// Grows with every card, so an older one doesn't hide a newer one.
    count: u64,
    ready: bool,
}

pub fn start(app: &AppHandle) {
    app.manage(Mutex::new(Cards::default()));
}

pub fn show(app: &AppHandle, card: Card) {
    let front = programs::in_front().map(|(exe, _)| exe).unwrap_or_default();
    // The app itself already shows the song.
    if front == "vawes-desktop.exe" || (card.only_in_games && !gaming::is_game(app, &front)) {
        return;
    }
    let ready = {
        let state = app.state::<Mutex<Cards>>();
        let mut cards = state.lock().unwrap();
        cards.newest = Some(card);
        cards.count += 1;
        cards.ready
    };
    let app = app.clone();
    // A window cannot be made while the page waits for its answer, so this gets its own thread.
    thread::spawn(move || {
        if ready {
            appear(&app);
        } else if app.get_webview_window(NAME).is_none() {
            if let Err(error) = create(&app) {
                eprintln!("The song card could not be made: {error}");
            }
        }
    });
}

fn create(app: &AppHandle) -> tauri::Result<()> {
    WebviewWindowBuilder::new(app, NAME, WebviewUrl::App("card.html".into()))
        .title("VAWES")
        .inner_size(WIDTH as f64, HEIGHT as f64)
        .additional_browser_args(window::BROWSER_ARGS)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .resizable(false)
        .skip_taskbar(true)
        .always_on_top(true)
        .focused(false)
        .focusable(false)
        .visible(false)
        .on_page_load(|card, event| {
            if event.event() == PageLoadEvent::Finished {
                let app = card.app_handle();
                app.state::<Mutex<Cards>>().lock().unwrap().ready = true;
                appear(app);
            }
        })
        .build()?
        .set_ignore_cursor_events(true)
}

fn appear(app: &AppHandle) {
    let Some(window) = app.get_webview_window(NAME) else { return };
    let (card, number) = {
        let state = app.state::<Mutex<Cards>>();
        let cards = state.lock().unwrap();
        (cards.newest.clone(), cards.count)
    };
    let Ok(card) = serde_json::to_string(&card) else { return };
    let _ = window.eval(format!("show({card})"));
    place(&window);

    let app = app.clone();
    thread::spawn(move || {
        thread::sleep(SHOWN_FOR);
        if app.state::<Mutex<Cards>>().lock().unwrap().count == number {
            if let Some(window) = handle(&window) {
                unsafe {
                    let _ = SetWindowPos(window, None, 0, 0, 0, 0, SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_HIDEWINDOW);
                }
            }
        }
    });
}

/// Top right on the screen that is being used.
fn place(window: &WebviewWindow) {
    let Some(card) = handle(window) else { return };
    let front = programs::in_front().map_or(card, |(_, front)| front);
    unsafe {
        let mut monitor = MONITORINFO { cbSize: size_of::<MONITORINFO>() as u32, ..Default::default() };
        if !GetMonitorInfoW(MonitorFromWindow(front, MONITOR_DEFAULTTOPRIMARY), &mut monitor).as_bool() {
            return;
        }
        let scaled = |size: i32| size * GetDpiForWindow(front).max(96) as i32 / 96;
        let (width, height) = (scaled(WIDTH), scaled(HEIGHT));
        let x = monitor.rcMonitor.right - width - scaled(GAP);
        let y = monitor.rcMonitor.top + scaled(GAP);
        let _ = SetWindowPos(card, Some(HWND_TOPMOST), x, y, width, height, SWP_NOACTIVATE | SWP_SHOWWINDOW);
    }
}

fn handle(window: &WebviewWindow) -> Option<HWND> {
    window.hwnd().ok().map(|handle| HWND(handle.0))
}
