//! "Listening to VAWES" on Discord. The page sends what is playing (src/desktop/presence.js).

use std::{
    sync::{
        mpsc::{self, RecvTimeoutError, Sender},
        Mutex,
    },
    thread,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use discord_rich_presence::{
    activity::{Activity, ActivityType, Assets, Button, Timestamps},
    DiscordIpc, DiscordIpcClient,
};
use serde::Deserialize;
use tauri::{AppHandle, Manager};

use crate::settings;

const DISCORD_APP: &str = "1580712094972780719";
const LOGO: &str = "https://vawes.app/favicon-512x512.png";
const TRY_AGAIN: Duration = Duration::from_secs(20);

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Song {
    title: String,
    artist: String,
    album: String,
    cover: Option<String>,
    song_url: Option<String>,
    artist_url: Option<String>,
    /// The page where a friend can listen along.
    join_url: Option<String>,
    duration_sec: f64,
    position_sec: f64,
    speed: f64,
    playing: bool,
    /// When the song would have started if it had played without a break (ms).
    #[serde(skip)]
    started_at: i64,
}

struct Discord {
    song: Option<Song>,
    to_discord: Sender<Option<Song>>,
}

pub fn start(app: &AppHandle) {
    let (to_discord, songs) = mpsc::channel::<Option<Song>>();
    app.manage(Mutex::new(Discord { song: None, to_discord }));

    // Talking to Discord may wait, so it has its own thread.
    thread::spawn(move || {
        let mut client: Option<DiscordIpcClient> = None;
        let mut wanted: Option<Song> = None;
        let mut sent = true;
        loop {
            // Waits for the next song. If Discord was not open, tries again a bit later.
            let next = if sent {
                songs.recv().map_err(|_| RecvTimeoutError::Disconnected)
            } else {
                songs.recv_timeout(TRY_AGAIN)
            };
            match next {
                Ok(song) => wanted = song,
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => return,
            }
            // Only the newest one matters.
            while let Ok(newer) = songs.try_recv() {
                wanted = newer;
            }
            // The first try fails when Discord was restarted; the second one connects again.
            sent = show(&mut client, wanted.as_ref()) || show(&mut client, wanted.as_ref());
        }
    });
}

/// The page says what plays now; None when nothing does.
pub fn report(app: &AppHandle, song: Option<Song>) {
    let song = song.map(|mut song| {
        song.started_at = now_ms() - (song.position_sec / song.speed.max(0.1) * 1000.0) as i64;
        song
    });
    app.state::<Mutex<Discord>>().lock().unwrap().song = song;
    refresh(app);
}

/// Sends the current song again, or clears it if the status is switched off.
pub fn refresh(app: &AppHandle) {
    let settings = settings::get(app);
    let state = app.state::<Mutex<Discord>>();
    let discord = state.lock().unwrap();
    let song = discord.song.clone().filter(|_| settings.discord_presence).map(|mut song| {
        song.join_url = song.join_url.filter(|_| settings.discord_join);
        song
    });
    let _ = discord.to_discord.send(song);
}

/// True when Discord has it. The connection is dropped after an error and made again next time.
fn show(client: &mut Option<DiscordIpcClient>, song: Option<&Song>) -> bool {
    if client.is_none() {
        if song.is_none() {
            return true; // Nothing is shown yet, so there is nothing to clear.
        }
        let mut new = DiscordIpcClient::new(DISCORD_APP);
        if new.connect().is_err() {
            return false;
        }
        *client = Some(new);
    }
    let Some(connected) = client.as_mut() else { return false };
    let result = match song {
        Some(song) => connected.set_activity(activity(song)),
        None => connected.clear_activity(),
    };
    if result.is_err() {
        *client = None;
    }
    result.is_ok()
}

fn activity(song: &Song) -> Activity<'_> {
    let artist = if song.playing { song.artist.clone() } else { format!("{} · Szüneteltetve", song.artist) };
    let mut assets = Assets::new().large_image(song.cover.clone().filter(|url| url.len() <= 256).unwrap_or_else(|| LOGO.into()));
    if !song.album.trim().is_empty() {
        assets = assets.large_text(fit(&song.album));
    }
    let mut activity = Activity::new()
        .activity_type(ActivityType::Listening)
        .details(fit(&song.title))
        .state(fit(&artist))
        .assets(assets);

    if song.playing {
        let mut times = Timestamps::new().start(song.started_at);
        if song.duration_sec > 0.0 {
            times = times.end(song.started_at + (song.duration_sec / song.speed.max(0.1) * 1000.0) as i64);
        }
        activity = activity.timestamps(times);
    }

    // Discord shows two buttons at most.
    let mut buttons = Vec::new();
    if let Some(url) = song.join_url.as_ref().filter(|_| song.playing) {
        buttons.push(Button::new("Hallgassuk együtt", url));
    }
    if let Some(url) = &song.song_url {
        buttons.push(Button::new("Meghallgatom a VAWES-en", url));
    }
    if let Some(url) = song.artist_url.as_ref().filter(|_| buttons.len() < 2) {
        buttons.push(Button::new("Előadó oldala", url));
    }
    if !buttons.is_empty() {
        activity = activity.buttons(buttons);
    }
    activity
}

/// Discord only takes texts of 2 to 128 characters.
fn fit(text: &str) -> String {
    let short: String = text.trim().chars().take(128).collect();
    if short.chars().count() < 2 { format!("{short:\u{2800}<2}") } else { short }
}

fn now_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|time| time.as_millis() as i64).unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn song(json: &str) -> Song {
        serde_json::from_str(json).unwrap()
    }

    const PLAYING: &str = r#"{"title":"X","artist":"Manuel","album":"","cover":null,
        "songUrl":"https://vawes.app/album/1","albumUrl":"https://vawes.app/album/1","artistUrl":null,
        "durationSec":191,"positionSec":12.5,"speed":1,"playing":true}"#;

    #[test]
    fn a_playing_song_has_a_progress_bar_and_its_links() {
        let mut song = song(PLAYING);
        song.started_at = 1_000;
        let sent = serde_json::to_value(activity(&song)).unwrap();
        assert_eq!(sent["type"], 2); // "Listening to"
        assert_eq!(sent["state"], "Manuel");
        assert_eq!(sent["timestamps"]["start"], 1_000);
        assert_eq!(sent["timestamps"]["end"], 192_000);
        assert_eq!(sent["assets"]["large_image"], LOGO);
        assert_eq!(sent["buttons"].as_array().unwrap().len(), 1);
        assert_eq!(sent["details"].as_str().unwrap().chars().count(), 2);
    }

    #[test]
    fn a_paused_song_has_no_progress_bar() {
        let sent = serde_json::to_value(activity(&song(&PLAYING.replace("true", "false")))).unwrap();
        assert_eq!(sent["state"], "Manuel · Szüneteltetve");
        assert!(sent.get("timestamps").is_none_or(|times| times.is_null()));
    }

    #[test]
    fn listening_along_is_the_first_of_two_buttons() {
        let mut song = song(PLAYING);
        song.join_url = Some("https://vawes.app/egyutt/7".into());
        song.artist_url = Some("https://vawes.app/eloado/1".into());
        let sent = serde_json::to_value(activity(&song)).unwrap();
        let buttons = sent["buttons"].as_array().unwrap();
        assert_eq!(buttons.len(), 2);
        assert_eq!(buttons[0]["url"], "https://vawes.app/egyutt/7");
    }

    #[test]
    fn long_texts_are_cut() {
        assert_eq!(fit(&"é".repeat(300)).chars().count(), 128);
    }
}
