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
const LISTEN_EVERY: Duration = Duration::from_millis(30);
const LOOK_FOR_PROGRAMS_EVERY: Duration = Duration::from_secs(2);
/// Quieter than this is background noise.
const VOICE: f32 = 0.01;
/// People take short breaths while they talk.
const PAUSE: Duration = Duration::from_millis(1300);

pub fn start(app: &AppHandle) {
    let app = app.clone();
    thread::spawn(move || {
        let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
        let mut speakers = Vec::new();
        let mut looked: Option<Instant> = None;
        let mut meter = Meter::default();
        let mut speech = Speech::default();
        loop {
            let wanted = WANTED.load(Ordering::Relaxed);
            if wanted && looked.is_none_or(|time| time.elapsed() > LOOK_FOR_PROGRAMS_EVERY) {
                speakers = unsafe { find_speakers() }.unwrap_or_default();
                looked = Some(Instant::now());
            }
            let mut voice = false;
            for speaker in speakers.iter().filter(|_| wanted) {
                let (program, others) = speaker.listen();
                voice |= meter.hears_voice(program, others);
            }
            if let Some(talking) = speech.hear(voice, Instant::now()) {
                page::tell(&app, "talking", talking);
            }
            // Nothing to listen to: hardly any work until there is.
            let resting = !speech.talking && (!wanted || speakers.is_empty());
            thread::sleep(if resting { Duration::from_millis(700) } else { LISTEN_EVERY });
        }
    });
}

/// Windows should say how loud the voice program itself is. With some sound cards it says how loud
/// everything together is, so the music would count as talking. This finds out which one it is.
#[derive(Default)]
struct Meter {
    /// Above zero: only the voices.
    only_voices: i32,
}

impl Meter {
    fn hears_voice(&mut self, program: f32, others: f32) -> bool {
        if others > 0.02 {
            if program < others * 0.4 {
                // The music is missing from it.
                self.only_voices = (self.only_voices + 1).min(5);
            } else if (program - others).abs() < 0.0001 {
                // It is the music.
                self.only_voices = (self.only_voices - 1).max(-5);
            }
        }
        let rest = if self.only_voices > 0 { 0.0 } else { others * 1.03 };
        program > rest + VOICE
    }
}

#[derive(Default)]
struct Speech {
    talking: bool,
    /// Grows with every sound and shrinks with every silence, so one short click is not talking.
    sureness: u32,
    last_heard: Option<Instant>,
}

impl Speech {
    /// Says when talking starts or stops.
    fn hear(&mut self, voice: bool, now: Instant) -> Option<bool> {
        self.sureness = if voice { (self.sureness + 2).min(6) } else { self.sureness.saturating_sub(1) };
        if voice && self.sureness >= 3 {
            self.last_heard = Some(now);
        }
        let next = if self.talking {
            self.last_heard.is_some_and(|time| now.duration_since(time) < PAUSE)
        } else {
            self.sureness >= 5
        };
        (next != self.talking).then(|| {
            self.talking = next;
            next
        })
    }
}

/// One speaker or headset where a voice program is playing.
struct Speaker {
    voices: Vec<IAudioMeterInformation>,
    others: Vec<IAudioMeterInformation>,
}

impl Speaker {
    /// How loud the voice program is, and everything else together.
    fn listen(&self) -> (f32, f32) {
        let peak = |meter: &IAudioMeterInformation| unsafe { meter.GetPeakValue() }.unwrap_or(0.0);
        let program = || self.voices.iter().map(peak).fold(0.0, f32::max);
        let others = || self.others.iter().map(peak).sum::<f32>();
        // The numbers can change between two looks, so look twice and take the careful answer.
        let (before, middle, after) = (others(), program(), others());
        (middle.min(program()), before.max(after))
    }
}

/// Every speaker and headset where a voice program is playing.
unsafe fn find_speakers() -> windows::core::Result<Vec<Speaker>> {
    let programs: Vec<u32> = programs::running()
        .into_iter()
        .filter(|(_, name)| VOICE_PROGRAMS.contains(&name.as_str()))
        .map(|(process, _)| process)
        .collect();
    let mut found = Vec::new();
    if programs.is_empty() {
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
        let mut speaker = Speaker { voices: Vec::new(), others: Vec::new() };
        for at in 0..sessions.GetCount().unwrap_or(0) {
            let Ok(session) = sessions.GetSession(at).and_then(|session| session.cast::<IAudioSessionControl2>()) else {
                continue;
            };
            let Ok(meter) = session.cast::<IAudioMeterInformation>() else { continue };
            if session.GetProcessId().is_ok_and(|process| programs.contains(&process)) {
                speaker.voices.push(meter);
            } else {
                speaker.others.push(meter);
            }
        }
        if !speaker.voices.is_empty() {
            found.push(speaker);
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
        assert_eq!(speech.hear(true, at(0)), None);
        assert_eq!(speech.hear(true, at(30)), None);
        assert_eq!(speech.hear(true, at(60)), Some(true));
        assert_eq!(speech.hear(false, at(600)), None);
        assert_eq!(speech.hear(true, at(900)), None);
        assert_eq!(speech.hear(false, at(2100)), None);
        assert_eq!(speech.hear(false, at(2300)), Some(false));
    }

    #[test]
    fn a_click_is_not_talking() {
        let now = Instant::now();
        let mut speech = Speech::default();
        for voice in [true, false, false, true, false, false, true] {
            assert_eq!(speech.hear(voice, now), None);
        }
    }

    #[test]
    fn music_inside_the_meter_is_not_a_voice() {
        // Real numbers from a computer where Discord's meter shows everything together.
        let mut meter = Meter::default();
        for music in [0.10684, 0.13177, 0.14569, 0.02694, 0.00202, 0.15999] {
            assert!(!meter.hears_voice(music, music));
        }
        assert!(meter.hears_voice(0.39136, 0.12291));
        assert!(meter.hears_voice(0.6448, 0.02522));
        assert!(!meter.hears_voice(0.12944, 0.12944));
    }

    #[test]
    fn a_quiet_voice_counts_when_the_meter_is_only_the_voice() {
        let mut meter = Meter::default();
        assert!(!meter.hears_voice(0.0, 0.5));
        assert!(meter.hears_voice(0.1, 0.6));
        assert!(!meter.hears_voice(0.004, 0.6));
    }

    /// Needs a real call: cargo test real_call -- --ignored --nocapture
    #[test]
    #[ignore]
    fn real_call() {
        let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
        let (mut meter, mut speech, start) = (Meter::default(), Speech::default(), Instant::now());
        let speakers = unsafe { find_speakers() }.unwrap();
        println!("speakers with a voice program: {}", speakers.len());
        while start.elapsed() < Duration::from_secs(45) {
            for speaker in &speakers {
                let (program, others) = speaker.listen();
                let voice = meter.hears_voice(program, others);
                if let Some(talking) = speech.hear(voice, Instant::now()) {
                    println!("{:5.1} s talking: {talking} ({program:.3} / {others:.3})", start.elapsed().as_secs_f32());
                }
            }
            thread::sleep(LISTEN_EVERY);
        }
    }
}
