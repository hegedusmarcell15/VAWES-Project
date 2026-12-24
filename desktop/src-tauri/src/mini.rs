//! The mini player window.
//!
//! The page opens it with documentPictureInPicture. In a browser that gives a small window that
//! stays on top, but inside an app it is a large, normal one. So this finds it right after it
//! opens, makes it small, puts it in the corner and keeps it on top.

use std::{thread, time::Duration};

use tauri::{AppHandle, Manager};
use windows::{
    core::{w, BOOL},
    Win32::{
        Foundation::{HWND, LPARAM, RECT},
        Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST},
        UI::{
            HiDpi::GetDpiForWindow,
            WindowsAndMessaging::{
                EnumWindows, FindWindowExW, GetClassNameW, GetClientRect, GetWindowRect, GetWindowThreadProcessId, IsWindowVisible,
                SetWindowPos, HWND_TOPMOST, SWP_NOACTIVATE,
            },
        },
    },
};

use crate::window;

/// The size of the mini player itself, the same as in MiniPlayer.jsx.
const WIDTH: i32 = 380;
const HEIGHT: i32 = 150;
const GAP: i32 = 24;

/// Call when the page asks for the window: it appears a moment later.
pub fn opened(app: &AppHandle) {
    let Some(main) = app.get_webview_window(window::MAIN) else { return };
    let _ = main.with_webview(|webview| {
        let mut browser = 0u32;
        let known = unsafe {
            webview.controller().CoreWebView2().and_then(|page| page.BrowserProcessId(&mut browser))
        };
        if known.is_err() {
            return;
        }
        let before = windows_of(browser);
        thread::spawn(move || {
            for _ in 0..60 {
                thread::sleep(Duration::from_millis(30));
                if let Some(new) = windows_of(browser).into_iter().find(|window| !before.contains(window)) {
                    make_small(HWND(new as *mut _));
                    return;
                }
            }
        });
    });
}

/// The visible browser windows of a process. Kept as numbers, because a HWND cannot go to a thread.
fn windows_of(process: u32) -> Vec<isize> {
    struct Search {
        process: u32,
        found: Vec<isize>,
    }

    unsafe extern "system" fn look(window: HWND, search: LPARAM) -> BOOL {
        let search = unsafe { &mut *(search.0 as *mut Search) };
        let mut owner = 0;
        unsafe { GetWindowThreadProcessId(window, Some(&mut owner)) };
        if owner == search.process && unsafe { IsWindowVisible(window) }.as_bool() {
            let mut name = [0u16; 64];
            let length = unsafe { GetClassNameW(window, &mut name) } as usize;
            if String::from_utf16_lossy(&name[..length]).starts_with("Chrome_WidgetWin") {
                search.found.push(window.0 as isize);
            }
        }
        true.into()
    }

    let mut search = Search { process, found: Vec::new() };
    let _ = unsafe { EnumWindows(Some(look), LPARAM(&mut search as *mut Search as isize)) };
    search.found
}

/// The part that shows the page, without the title and the address strip above it.
fn content_of(window: HWND) -> HWND {
    for _ in 0..20 {
        if let Ok(content) = unsafe { FindWindowExW(Some(window), None, w!("Chrome_RenderWidgetHostHWND"), None) } {
            return content;
        }
        thread::sleep(Duration::from_millis(30));
    }
    window
}

fn make_small(window: HWND) {
    unsafe {
        let mut monitor = MONITORINFO { cbSize: size_of::<MONITORINFO>() as u32, ..Default::default() };
        let mut outer = RECT::default();
        let mut inner = RECT::default();
        if !GetMonitorInfoW(MonitorFromWindow(window, MONITOR_DEFAULTTONEAREST), &mut monitor).as_bool()
            || GetWindowRect(window, &mut outer).is_err()
            || GetClientRect(content_of(window), &mut inner).is_err()
        {
            return;
        }
        let scaled = |size: i32| size * GetDpiForWindow(window) as i32 / 96;
        let width = scaled(WIDTH) + (outer.right - outer.left) - inner.right;
        let height = scaled(HEIGHT) + (outer.bottom - outer.top) - inner.bottom;
        let screen = monitor.rcWork; // Without the taskbar.
        let x = screen.right - width - scaled(GAP);
        let y = screen.bottom - height - scaled(GAP);
        let _ = SetWindowPos(window, Some(HWND_TOPMOST), x, y, width, height, SWP_NOACTIVATE);
    }
}
