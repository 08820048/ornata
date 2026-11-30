//! `ornata://` links: other apps (Raycast, Alfred, a browser) and agents send
//! the user to a place in the vault. They only ever navigate — nothing is
//! written or run — and are checked here before the window sees them:
//!
//! - `ornata://open?note=projects/app.md` — open a note; `&line=12` (one-based,
//!   like `file:line`) or `&heading=Goals` scrolls to that place
//! - `ornata://open?folder=projects` — show a folder in the library tab
//! - `ornata://search?q=roadmap` — the command palette with that search
//!
//! Paths are relative to the vault's notes folder, as everywhere else. A link
//! with anything unexpected is refused whole.

use std::path::Path;
use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::commands::AppState;
use crate::{notes, sections, vault, vault_guard};

const MAX_LEN: usize = 2048;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Link {
    /// `text`: plain text of the line or heading to scroll to.
    Note { rel: String, text: Option<String> },
    Folder { rel: String },
    Search { query: String },
    /// Shown to the user as a toast.
    Invalid { reason: String },
}

fn invalid(reason: impl Into<String>) -> Link {
    Link::Invalid { reason: reason.into() }
}

/// A Markdown line as the editor shows it: list, task, heading and quote
/// markers off, so `requestReveal` finds it in the page.
pub fn plain_line(line: &str) -> String {
    let mut t = line.trim();
    loop {
        let before = t;
        for marker in ["- [ ] ", "- [x] ", "- [X] ", "- [/] ", "- [-] ", "* [ ] ", "- ", "* ", "+ ", "> "] {
            t = t.strip_prefix(marker).unwrap_or(t).trim_start();
        }
        if let Some((n, rest)) = t.split_once(". ") {
            if !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()) {
                t = rest;
            }
        }
        t = t.trim_start_matches('#').trim_start();
        if t == before {
            break;
        }
    }
    t.to_string()
}

pub fn resolve(root: &Path, url: &str) -> Link {
    if url.len() > MAX_LEN {
        return invalid("the link is too long");
    }
    let Ok(parsed) = tauri::Url::parse(url) else { return invalid("not a link") };
    if parsed.scheme() != "ornata" {
        return invalid("not an ornata:// link");
    }
    let mut params: Vec<(String, String)> = Vec::new();
    for (key, value) in parsed.query_pairs() {
        if params.iter().any(|(k, _)| *k == key) {
            return invalid(format!("{key} is given twice"));
        }
        params.push((key.into_owned(), value.into_owned()));
    }
    let get = |key: &str| params.iter().find(|(k, _)| k == key).map(|(_, v)| v.as_str());
    let allowed: &[&str] = match parsed.host_str() {
        Some("open") => &["note", "line", "heading", "folder"],
        Some("search") => &["q"],
        _ => return invalid("unknown action (open or search)"),
    };
    if let Some((key, _)) = params.iter().find(|(k, _)| !allowed.contains(&k.as_str())) {
        return invalid(format!("unknown parameter {key}"));
    }
    if parsed.host_str() == Some("search") {
        let query = get("q").unwrap_or("").trim();
        return if query.is_empty() || query.chars().count() > 200 {
            invalid("q must be 1–200 characters")
        } else {
            Link::Search { query: query.to_string() }
        };
    }
    match (get("note"), get("folder")) {
        (Some(rel), None) => note(root, rel.trim_matches('/'), get("line"), get("heading")),
        (None, Some(rel)) => {
            let rel = rel.trim_matches('/');
            let real = vault::resolve_rel(root, rel).ok().filter(|p| p.is_dir()) ;
            if rel.is_empty() || (real.is_some() && vault_guard::rel_inside(root, rel)) {
                Link::Folder { rel: rel.to_string() }
            } else {
                invalid(format!("no folder {rel} in this vault"))
            }
        }
        _ => invalid("give one note or one folder"),
    }
}

fn note(root: &Path, rel: &str, line: Option<&str>, heading: Option<&str>) -> Link {
    let rel = if rel.to_ascii_lowercase().ends_with(".md") { rel.to_string() } else { format!("{rel}.md") };
    if !vault_guard::rel_inside(root, &rel) {
        return invalid(format!("no note {rel} in this vault"));
    }
    let Ok(text) = notes::read_note(root, &rel) else { return invalid(format!("no note {rel} in this vault")) };
    let target = match (line, heading) {
        (Some(_), Some(_)) => return invalid("give line or heading, not both"),
        (Some(n), None) => {
            let Ok(n) = n.parse::<usize>() else { return invalid("line must be a number") };
            let Some(found) = text.split('\n').nth(n.saturating_sub(1)) else { return invalid(format!("{rel} has no line {n}")) };
            Some(plain_line(found)).filter(|t| !t.is_empty())
        }
        (None, Some(h)) => match sections::find(&sections::outline(&text), h, None) {
            Ok(found) => Some(found.title),
            Err(_) => return invalid(format!("no heading {h} in {rel}")),
        },
        (None, None) => None,
    };
    Link::Note { rel, text: target }
}

/// `ornata://open?note=…` for `rel`, with a one-based `line` if given.
pub fn note_url(rel: &str, line: Option<usize>) -> String {
    let mut url = tauri::Url::parse("ornata://open").expect("static url");
    url.query_pairs_mut().append_pair("note", rel);
    if let Some(line) = line {
        url.query_pairs_mut().append_pair("line", &line.to_string());
    }
    url.to_string()
}

/// Links that arrived before the window could take them (a cold start from a
/// link), kept raw: the vault may not be open yet, so they are checked when
/// the window takes them.
#[derive(Default)]
pub struct PendingLinks(Mutex<Vec<String>>);

/// Wire the `ornata://` scheme: links from the OS (and, on Windows, from a
/// second launch through the single-instance plugin) are queued and the
/// window is told.
pub fn setup(app: &tauri::App) {
    use tauri_plugin_deep_link::DeepLinkExt;
    let handle = app.handle().clone();
    app.deep_link().on_open_url(move |event| {
        receive(&handle, event.urls().iter().map(|u| u.to_string()).collect());
    });
    if let Ok(Some(urls)) = app.deep_link().get_current() {
        receive(app.handle(), urls.iter().map(|u| u.to_string()).collect());
    }
    // Installed builds are registered by the installer; this is for `tauri dev`.
    #[cfg(all(debug_assertions, any(windows, target_os = "linux")))]
    let _ = app.deep_link().register_all();
}

fn receive(app: &AppHandle, urls: Vec<String>) {
    let urls: Vec<String> = urls.into_iter().filter(|u| u.starts_with("ornata:")).collect();
    if urls.is_empty() {
        return;
    }
    if let Ok(mut pending) = app.state::<PendingLinks>().0.lock() {
        pending.extend(urls);
    }
    let _ = app.emit("ornata-open-link", ());
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// Every link waiting, checked against the open vault.
#[tauri::command]
pub fn take_open_links(state: State<'_, AppState>, pending: State<'_, PendingLinks>) -> Vec<Link> {
    let urls = pending.0.lock().map(|mut p| std::mem::take(&mut *p)).unwrap_or_default();
    let root = state.root().ok();
    urls.iter()
        .map(|url| match &root {
            Some(root) => resolve(root, url),
            None => invalid("open a vault first"),
        })
        .collect()
}

/// Show `url` to the user through the OS, which hands it to Ornata (starting
/// it if needed). The agents' `open_in_app` and `ornata open`.
pub fn launch(url: &str) -> std::io::Result<()> {
    if cfg!(test) {
        return Ok(());
    }
    #[cfg(target_os = "macos")]
    let status = std::process::Command::new("open").arg(url).status();
    // `start` is a cmd builtin that would split the URL at `&`.
    #[cfg(windows)]
    let status = std::process::Command::new("rundll32").args(["url.dll,FileProtocolHandler", url]).status();
    #[cfg(not(any(target_os = "macos", windows)))]
    let status = std::process::Command::new("xdg-open").arg(url).status();
    status.and_then(|s| if s.success() { Ok(()) } else { Err(std::io::Error::other("could not open the link")) })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vault::ensure_layout;
    use tempfile::tempdir;

    fn vault() -> tempfile::TempDir {
        let dir = tempdir().unwrap();
        ensure_layout(dir.path()).unwrap();
        std::fs::create_dir_all(dir.path().join("notes/projects")).unwrap();
        std::fs::write(dir.path().join("notes/projects/App plan.md"), "# Plan\n\n## Goals\n- [ ] ship it\n").unwrap();
        dir
    }

    #[test]
    fn opens_a_note_at_a_line_or_heading() {
        let v = vault();
        let at = |url: &str| resolve(v.path(), url);
        let rel = "projects/App plan.md".to_string();
        assert_eq!(at("ornata://open?note=projects/App%20plan.md"), Link::Note { rel: rel.clone(), text: None });
        assert_eq!(at("ornata://open?note=projects/App+plan&line=4"), Link::Note { rel: rel.clone(), text: Some("ship it".into()) });
        assert_eq!(at("ornata://open?note=projects/App%20plan.md&heading=goals"), Link::Note { rel, text: Some("Goals".into()) });
        assert_eq!(at("ornata://open?folder=projects"), Link::Folder { rel: "projects".into() });
        assert_eq!(at("ornata://search?q=road%20map"), Link::Search { query: "road map".into() });
        let built = note_url("projects/App plan.md", Some(4));
        assert!(matches!(at(&built), Link::Note { text: Some(_), .. }), "{built}");
    }

    #[test]
    fn anything_unexpected_is_refused_whole() {
        let v = vault();
        for url in [
            "https://x.y",
            "ornata://run?cmd=ls",
            "ornata://open?note=../../etc/passwd",
            "ornata://open?note=missing.md",
            "ornata://open?note=projects/App%20plan.md&write=1",
            "ornata://open?note=a.md&note=b.md",
            "ornata://open?note=projects/App%20plan.md&line=99",
            "ornata://open?note=projects/App%20plan.md&line=x",
            "ornata://open?folder=nope",
            "ornata://open",
            "ornata://search?q=",
        ] {
            assert!(matches!(resolve(v.path(), url), Link::Invalid { .. }), "{url}");
        }
        assert!(matches!(resolve(v.path(), &format!("ornata://search?q={}", "a".repeat(3000))), Link::Invalid { .. }));
    }

    #[test]
    fn a_line_is_matched_as_the_editor_shows_it() {
        assert_eq!(plain_line("  - [ ] ship #tag"), "ship #tag");
        assert_eq!(plain_line("## Goals"), "Goals");
        assert_eq!(plain_line("> - quoted item"), "quoted item");
        assert_eq!(plain_line("12. twelfth"), "twelfth");
    }
}
