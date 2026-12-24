//! The icon next to the clock.

use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, Wry,
};

use crate::{discord, page, settings, updates, window};

/// The Discord line of the menu, so it can follow the settings page.
struct DiscordLine(CheckMenuItem<Wry>);

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "VAWES megnyitása", true, None::<&str>)?;
    let status = CheckMenuItem::with_id(
        app,
        "discord",
        "Discord-állapot mutatása",
        true,
        settings::get(app).discord_presence,
        None::<&str>,
    )?;
    let update = MenuItem::with_id(app, "update", "Frissítés keresése", true, None::<&str>)?;
    let line = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Kilépés", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &status, &update, &line, &quit])?;
    app.manage(DiscordLine(status.clone()));

    let mut tray = TrayIconBuilder::new()
        .tooltip("VAWES")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id().as_ref() {
            "open" => window::show(app),
            "discord" => {
                let on = status.is_checked().unwrap_or(true);
                settings::change(app, |settings| settings.discord_presence = on);
                discord::refresh(app);
            }
            "update" => {
                updates::look_now(app);
                window::show(app);
                page::tell(app, "settings", "app");
            }
            "quit" => window::quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                window::show(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

/// The settings page changed something.
pub fn refresh(app: &AppHandle) {
    let _ = app.state::<DiscordLine>().0.set_checked(settings::get(app).discord_presence);
}
