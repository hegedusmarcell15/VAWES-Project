//! Shows the website that is built into the app.
//!
//! The page has the real address, https://vawes.app, but its files come from inside the app.
//! That way signing in, cookies and links work exactly like on the website, and the server
//! needs no special rule for the app. Only the page itself is answered here: music, covers
//! and everything else on api.vawes.app go to the server as usual.

use serde::{de::DeserializeOwned, Serialize};
use tauri::{AppHandle, Manager, Url, WebviewWindow};
use webview2_com::{
    Microsoft::Web::WebView2::Win32::{
        ICoreWebView2, ICoreWebView2Environment, ICoreWebView2WebResourceRequest,
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
    },
    take_pwstr, WebResourceRequestedEventHandler,
};
use windows::{
    core::{HSTRING, PWSTR},
    Win32::{System::Com::IStream, UI::Shell::SHCreateMemStream},
};

use crate::{card, discord, gaming, links, programs, settings, tray, updates};

const HOST: &str = "vawes.app";
const HOME: &str = "https://vawes.app";
const LARGEST_BODY: usize = 64 * 1024;

struct Answer {
    status: i32,
    kind: String,
    body: Vec<u8>,
}

impl Answer {
    fn empty(status: i32) -> Self {
        Self { status, kind: "text/plain".into(), body: Vec::new() }
    }

    fn json(value: &impl Serialize) -> Self {
        Self { status: 200, kind: "application/json".into(), body: serde_json::to_vec(value).unwrap_or_default() }
    }

    fn reason(&self) -> &'static str {
        match self.status {
            200 => "OK",
            202 => "Accepted",
            204 => "No Content",
            400 => "Bad Request",
            405 => "Method Not Allowed",
            _ => "Not Found",
        }
    }
}

pub fn is_ours(url: &Url) -> bool {
    url.scheme() == "https" && url.host_str() == Some(HOST)
}

pub fn serve(window: &WebviewWindow) -> tauri::Result<()> {
    let app = window.app_handle().clone();
    window.with_webview(move |webview| unsafe {
        let environment = webview.environment();
        let started = webview.controller().CoreWebView2().and_then(|page| {
            answer_requests(&page, environment, app)?;
            let start = links::page_from(std::env::args()).unwrap_or_else(|| "/".into());
            page.Navigate(&HSTRING::from(format!("{HOME}{start}")))
        });
        if let Err(error) = started {
            eprintln!("The page could not be opened: {error}");
        }
    })
}

unsafe fn answer_requests(
    page: &ICoreWebView2,
    environment: ICoreWebView2Environment,
    app: AppHandle,
) -> windows::core::Result<()> {
    page.AddWebResourceRequestedFilter(&HSTRING::from("https://vawes.app/*"), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL)?;
    let mut token = 0;
    page.add_WebResourceRequested(
        &WebResourceRequestedEventHandler::create(Box::new(move |_page, event| {
            let Some(event) = event else { return Ok(()) };
            let request = event.Request()?;
            let Ok(url) = Url::parse(&read_text(|text| request.Uri(text))?) else { return Ok(()) };
            if !is_ours(&url) {
                return Ok(());
            }
            let method = read_text(|text| request.Method(text))?;
            let answer = answer(&app, &method, &url, &request);
            let headers = format!("Content-Type: {}\r\nCache-Control: no-store", answer.kind);
            let response = environment.CreateWebResourceResponse(
                SHCreateMemStream(Some(&answer.body)).as_ref(),
                answer.status,
                &HSTRING::from(answer.reason()),
                &HSTRING::from(headers),
            )?;
            event.SetResponse(&response)
        })),
        &mut token,
    )
}

fn answer(app: &AppHandle, method: &str, url: &Url, request: &ICoreWebView2WebResourceRequest) -> Answer {
    match (method, url.path()) {
        ("GET", "/__vawes/update") => updates::with_report(app, |report| Answer::json(report)),
        ("POST", "/__vawes/update/check") => {
            updates::look_now(app);
            Answer::empty(202)
        }
        ("POST", "/__vawes/update/install") => {
            updates::install(app);
            Answer::empty(202)
        }
        ("POST", "/__vawes/presence") => with_body(request, |song| {
            discord::report(app, song);
            Answer::empty(204)
        }),
        ("POST", "/__vawes/gaming") => with_body(request, |wishes| Answer::json(&gaming::apply(app, wishes))),
        ("GET", "/__vawes/programs") => Answer::json(&programs::list()),
        ("POST", "/__vawes/card") => with_body(request, |song| {
            card::show(app, song);
            Answer::empty(204)
        }),
        ("GET", "/__vawes/settings") => Answer::json(&settings::get(app)),
        ("POST", "/__vawes/settings") => with_body(request, |new: settings::Settings| {
            settings::change(app, |settings| *settings = new);
            discord::refresh(app);
            tray::refresh(app);
            Answer::empty(204)
        }),
        (_, path) if path.starts_with("/__vawes/") => Answer::empty(404),
        ("GET", path) => file(app, path),
        _ => Answer::empty(405),
    }
}

/// A file of the website. Pages like /konyvtar are not files: they all open index.html.
fn file(app: &AppHandle, path: &str) -> Answer {
    let files = app.asset_resolver();
    // get() answers with index.html for a missing file too, so first see if it is really there.
    let exists = files.iter().any(|(name, _)| name.trim_start_matches('/') == path.trim_start_matches('/'));
    let found = if exists {
        files.get(path.to_string())
    } else if path.starts_with("/assets/") {
        None
    } else {
        files.get("/index.html".into())
    };
    match found {
        Some(asset) => Answer { status: 200, kind: asset.mime_type, body: asset.bytes },
        None => Answer::empty(404),
    }
}

fn read_text(read: impl FnOnce(*mut PWSTR) -> windows::core::Result<()>) -> windows::core::Result<String> {
    let mut text = PWSTR::null();
    read(&mut text)?;
    Ok(take_pwstr(text))
}

fn with_body<T: DeserializeOwned>(request: &ICoreWebView2WebResourceRequest, work: impl FnOnce(T) -> Answer) -> Answer {
    match serde_json::from_slice(&body_of(request)) {
        Ok(value) => work(value),
        Err(_) => Answer::empty(400),
    }
}

fn body_of(request: &ICoreWebView2WebResourceRequest) -> Vec<u8> {
    let Ok(stream): Result<IStream, _> = (unsafe { request.Content() }) else { return Vec::new() };
    let mut body = Vec::new();
    let mut part = [0u8; 4096];
    while body.len() < LARGEST_BODY {
        let mut size = 0u32;
        let result = unsafe { stream.Read(part.as_mut_ptr().cast(), part.len() as u32, Some(&mut size)) };
        if result.is_err() || size == 0 {
            break;
        }
        body.extend_from_slice(&part[..size as usize]);
    }
    body
}
