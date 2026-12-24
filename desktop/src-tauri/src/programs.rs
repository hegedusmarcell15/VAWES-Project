//! Which programs are open. Only their names are read: no program is ever opened or touched,
//! so this is safe next to games with anti-cheat.

use std::collections::{HashMap, HashSet};

use serde::Serialize;
use windows::{
    core::BOOL,
    Win32::{
        Foundation::{CloseHandle, HWND, LPARAM},
        Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED},
        System::Diagnostics::ToolHelp::{
            CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
        },
        UI::WindowsAndMessaging::{
            EnumWindows, GetForegroundWindow, GetWindow, GetWindowTextLengthW, GetWindowThreadProcessId, IsWindowVisible, GW_OWNER,
        },
    },
};

/// Popular games: the name of the program and the name people know.
const GAMES: &[(&str, &str)] = &[
    ("league of legends.exe", "League of Legends"),
    ("valorant-win64-shipping.exe", "VALORANT"),
    ("cs2.exe", "Counter-Strike 2"),
    ("fortniteclient-win64-shipping.exe", "Fortnite"),
    ("minecraft.windows.exe", "Minecraft"),
    ("javaw.exe", "Minecraft (Java)"),
    ("robloxplayerbeta.exe", "Roblox"),
    ("gta5.exe", "GTA V"),
    ("gta5_enhanced.exe", "GTA V Enhanced"),
    ("rocketleague.exe", "Rocket League"),
    ("r5apex_dx12.exe", "Apex Legends"),
    ("overwatch.exe", "Overwatch"),
    ("rainbowsix.exe", "Rainbow Six Siege"),
    ("dota2.exe", "Dota 2"),
    ("tslgame.exe", "PUBG"),
    ("cod.exe", "Call of Duty"),
    ("fc26.exe", "EA SPORTS FC 26"),
    ("fc25.exe", "EA SPORTS FC 25"),
    ("rdr2.exe", "Red Dead Redemption 2"),
    ("eldenring.exe", "ELDEN RING"),
    ("cyberpunk2077.exe", "Cyberpunk 2077"),
    ("witcher3.exe", "The Witcher 3"),
    ("escapefromtarkov.exe", "Escape from Tarkov"),
    ("rustclient.exe", "Rust"),
    ("deadbydaylight-win64-shipping.exe", "Dead by Daylight"),
    ("marvel-win64-shipping.exe", "Marvel Rivals"),
    ("helldivers2.exe", "HELLDIVERS 2"),
    ("genshinimpact.exe", "Genshin Impact"),
    ("forzahorizon5.exe", "Forza Horizon 5"),
    ("beamng.drive.x64.exe", "BeamNG.drive"),
    ("eurotrucks2.exe", "Euro Truck Simulator 2"),
    ("terraria.exe", "Terraria"),
    ("stardew valley.exe", "Stardew Valley"),
    ("phasmophobia.exe", "Phasmophobia"),
    ("among us.exe", "Among Us"),
    ("worldoftanks.exe", "World of Tanks"),
    ("wow.exe", "World of Warcraft"),
    ("osu!.exe", "osu!"),
];

/// Never a game: VAWES itself, Windows' own programs, browsers and launchers.
const NOT_GAMES: &[&str] = &[
    "vawes-desktop.exe", "explorer.exe", "applicationframehost.exe", "textinputhost.exe", "systemsettings.exe",
    "shellexperiencehost.exe", "searchhost.exe", "startmenuexperiencehost.exe", "lockapp.exe", "taskmgr.exe",
    "chrome.exe", "msedge.exe", "firefox.exe", "opera.exe", "brave.exe", "vivaldi.exe", "discord.exe", "steamwebhelper.exe",
];

#[derive(Serialize)]
pub struct Program {
    exe: String,
    name: String,
}

#[derive(Serialize)]
pub struct Programs {
    /// Has a window right now.
    open: Vec<Program>,
    games: Vec<Program>,
}

pub fn is_known_game(exe: &str) -> bool {
    GAMES.iter().any(|(game, _)| *game == exe)
}

/// The names of all running programs, in small letters, by process.
pub fn running() -> HashMap<u32, String> {
    let mut found = HashMap::new();
    unsafe {
        let Ok(list) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return found };
        let mut entry = PROCESSENTRY32W { dwSize: size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        let mut more = Process32FirstW(list, &mut entry).is_ok();
        while more {
            let length = entry.szExeFile.iter().position(|letter| *letter == 0).unwrap_or(entry.szExeFile.len());
            found.insert(entry.th32ProcessID, String::from_utf16_lossy(&entry.szExeFile[..length]).to_lowercase());
            more = Process32NextW(list, &mut entry).is_ok();
        }
        let _ = CloseHandle(list);
    }
    found
}

/// The program in front of everything else, and its window.
pub fn in_front() -> Option<(String, HWND)> {
    let window = unsafe { GetForegroundWindow() };
    if window.is_invalid() {
        return None;
    }
    Some((running().remove(&owner(window))?, window))
}

/// What the person can choose from.
pub fn list() -> Programs {
    let names = running();
    let mut seen = HashSet::new();
    let mut open: Vec<Program> = open_windows()
        .into_iter()
        .filter_map(|process| {
            let exe = names.get(&process)?.clone();
            if NOT_GAMES.contains(&exe.as_str()) || !seen.insert(exe.clone()) {
                return None;
            }
            let known = GAMES.iter().find(|(game, _)| *game == exe).map(|(_, name)| name.to_string());
            Some(Program { name: known.unwrap_or_else(|| readable(&exe)), exe })
        })
        .collect();
    open.sort_by_key(|program| (!is_known_game(&program.exe), program.name.to_lowercase()));
    let games = GAMES.iter().map(|(exe, name)| Program { exe: exe.to_string(), name: name.to_string() }).collect();
    Programs { open, games }
}

/// "my game.exe" becomes "My game".
fn readable(exe: &str) -> String {
    let name = exe.trim_end_matches(".exe");
    let mut letters = name.chars();
    letters.next().map(|first| first.to_uppercase().chain(letters).collect()).unwrap_or_default()
}

fn owner(window: HWND) -> u32 {
    let mut process = 0;
    unsafe { GetWindowThreadProcessId(window, Some(&mut process)) };
    process
}

/// The programs that have a window a person can see.
fn open_windows() -> Vec<u32> {
    unsafe extern "system" fn look(window: HWND, found: LPARAM) -> BOOL {
        unsafe {
            let found = &mut *(found.0 as *mut Vec<u32>);
            // Windows keeps some hidden windows "visible" but cloaked.
            let mut cloaked = 0u32;
            let _ = DwmGetWindowAttribute(window, DWMWA_CLOAKED, (&mut cloaked as *mut u32).cast(), 4);
            let is_main = GetWindow(window, GW_OWNER).is_err();
            if IsWindowVisible(window).as_bool() && cloaked == 0 && is_main {
                // Without a title it is some helper window.
                if GetWindowTextLengthW(window) > 0 {
                    found.push(owner(window));
                }
            }
        }
        true.into()
    }

    let mut found = Vec::new();
    let _ = unsafe { EnumWindows(Some(look), LPARAM(&mut found as *mut _ as isize)) };
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn this_program_is_in_the_list_of_running_programs() {
        let name = running().remove(&std::process::id()).unwrap();
        assert!(name.starts_with("vawes_desktop"));
        assert_eq!(name, name.to_lowercase());
    }

    #[test]
    fn unknown_programs_get_a_readable_name() {
        assert_eq!(readable("my game.exe"), "My game");
    }

    #[test]
    fn game_names_are_written_in_small_letters() {
        assert!(GAMES.iter().all(|(exe, _)| *exe == exe.to_lowercase()));
    }
}
