// No black console window next to the app.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod card;
mod discord;
mod gaming;
mod links;
mod mini;
mod page;
mod programs;
mod quiet;
mod settings;
mod site;
mod tray;
mod updates;
mod window;

fn main() {
    tauri::Builder::default()
        // Must be the first plugin: a second start only brings the running app forward.
        .plugin(tauri_plugin_single_instance::init(|app, args, _folder| {
            window::show(app);
            if let Some(path) = links::page_from(args) {
                page::tell(app, "open", path);
            }
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(window::remember_size())
        .setup(|app| {
            let handle = app.handle();
            settings::load(handle);
            discord::start(handle);
            updates::start(handle);
            card::start(handle);
            gaming::start(handle);
            quiet::start(handle);
            tray::create(handle)?;
            window::open(handle)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("VAWES could not start");
}
