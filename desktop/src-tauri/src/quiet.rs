//! Auto quiet: notices when somebody talks in a voice program, so the page can lower the music.
//!
//! It only reads how loud Discord (or TeamSpeak) is right now, the same number Windows shows in
//! its volume mixer. Nothing is recorded, and your own voice is not part of it.

use std::{
    sync::atomic::{AtomicBool, Ordering},
    thread,
    time::{Duration, Instant},
};

use tauri::AppHandle;
use windows::{
    core::Interface,
    Win32::{
        Media::Audio::{
            eRender, Endpoints::IAudioMeterInformation, IAudioSessionControl2, IAudioSessionManager2, IMMDeviceEnumerator,
            MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
        },
        System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED},
    },
};

use crate::{page, programs};

pub static WANTED: AtomicBool = AtomicBool::new(false);

const VOICE_PROGRAMS: &[&str] = &[
    "discord.exe", "discordptb.exe", "discordcanary.exe", "ts3client_win64.exe", "teamspeak.exe", "mumble.exe",
];
const LISTEN_EVERY: Duration = Duration::from_millis(60);
const LOOK_FOR_PROGRAMS_EVERY: Duration = Duration::from_secs(2);
/// Quieter than this is background noise.
const VOICE: f32 = 0.015;
/// People take short breaths while they talk.
const PAUSE: Duration = Duration::from_millis(1300);

pub fn start(app: &AppHandle) {
    let app = app.clone();
    thread::spawn(move || {
        let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
        let mut meters = Vec::new();
        let mut looked: Option<Instant> = None;
        let mut speech = Speech::default();
        loop {
            let wanted = WANTED.load(Ordering::Relaxed);
            if wanted && looked.is_none_or(|time| time.elapsed() > LOOK_FOR_PROGRAMS_EVERY) {
                meters = unsafe { voice_meters() }.unwrap_or_default();
                looked = Some(Instant::now());
            }
            let loudest = meters
                .iter()
                .filter(|_| wanted)
                .filter_map(|meter| unsafe { meter.GetPeakValue() }.ok())
                .fold(0.0, f32::max);
            if let Some(talking) = speech.hear(loudest, Instant::now()) {
                page::tell(&app, "talking", talking);
            }
            // Nothing to listen to: hardly any work until there is.
            let resting = !speech.talking && (!wanted || meters.is_empty());
            thread::sleep(if resting { Duration::from_millis(700) } else { LISTEN_EVERY });
        }
    });
}

#[derive(Default)]
struct Speech {
    talking: bool,
    loud_in_a_row: u32,
    last_loud: Option<Instant>,
}

impl Speech {
    /// Says when talking starts or stops. One short click is not talking.
    fn hear(&mut self, loudness: f32, now: Instant) -> Option<bool> {
        if loudness > VOICE {
            self.loud_in_a_row += 1;
            self.last_loud = Some(now);
        } else {
            self.loud_in_a_row = 0;
        }
        let next = if self.talking {
            self.last_loud.is_some_and(|time| now.duration_since(time) < PAUSE)
        } else {
            self.loud_in_a_row >= 2
        };
        (next != self.talking).then(|| {
            self.talking = next;
            next
        })
    }
}

/// The loudness meters of the voice programs, on every speaker and headset.
unsafe fn voice_meters() -> windows::core::Result<Vec<IAudioMeterInformation>> {
    let voices: Vec<u32> = programs::running()
        .into_iter()
        .filter(|(_, name)| VOICE_PROGRAMS.contains(&name.as_str()))
        .map(|(process, _)| process)
        .collect();
    let mut found = Vec::new();
    if voices.is_empty() {
        return Ok(found);
    }
    let enumerator: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
    let devices = enumerator.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)?;
    for at in 0..devices.GetCount()? {
        // A headset can be unplugged at any moment: then only that one is skipped.
        let Ok(manager) = devices.Item(at).and_then(|device| device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None)) else {
            continue;
        };
        let Ok(sessions) = manager.GetSessionEnumerator() else { continue };
        for at in 0..sessions.GetCount().unwrap_or(0) {
            let Ok(session) = sessions.GetSession(at).and_then(|session| session.cast::<IAudioSessionControl2>()) else {
                continue;
            };
            if session.GetProcessId().is_ok_and(|process| voices.contains(&process)) {
                found.extend(session.cast::<IAudioMeterInformation>().ok());
            }
        }
    }
    Ok(found)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn talking_starts_fast_and_survives_a_breath() {
        let start = Instant::now();
        let at = |ms| start + Duration::from_millis(ms);
        let mut speech = Speech::default();
        assert_eq!(speech.hear(0.2, at(0)), None);
        assert_eq!(speech.hear(0.2, at(60)), Some(true));
        assert_eq!(speech.hear(0.0, at(600)), None);
        assert_eq!(speech.hear(0.2, at(900)), None);
        assert_eq!(speech.hear(0.0, at(2100)), None);
        assert_eq!(speech.hear(0.0, at(2300)), Some(false));
    }

    #[test]
    fn a_click_or_noise_is_not_talking() {
        let now = Instant::now();
        let mut speech = Speech::default();
        assert_eq!(speech.hear(0.5, now), None);
        assert_eq!(speech.hear(0.0, now), None);
        assert_eq!(speech.hear(0.01, now), None);
        assert_eq!(speech.hear(0.01, now), None);
    }
}
