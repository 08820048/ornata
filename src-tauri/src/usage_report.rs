//! Sends the finished days of `usage.rs` counts to the download host once a
//! day, with the app's version, its system and a snapshot of its settings'
//! choices (enum values and on/off only). A day is sent when it is over, then
//! its files are removed; days that could not be sent are kept for two weeks.
//! Switched off, the files are removed unsent.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde_json::{json, Value};

use crate::config::AppConfig;
use crate::usage;

pub const ENDPOINT: &str = "https://download.ornata.app/usage";
const KEEP_DAYS: i64 = 14;
const FIRST_SEND: Duration = Duration::from_secs(60);
const RESEND: Duration = Duration::from_secs(6 * 60 * 60);

type Day = (BTreeMap<String, u64>, Vec<PathBuf>);

/// Every tally file, merged per day.
pub fn pending(config_dir: &Path) -> BTreeMap<String, Day> {
    let mut days: BTreeMap<String, Day> = BTreeMap::new();
    let Ok(entries) = fs::read_dir(config_dir.join(usage::DIR)) else { return days };
    for path in entries.flatten().map(|e| e.path()) {
        let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
        let Some(day) = name.get(..10).filter(|d| chrono::NaiveDate::parse_from_str(d, "%Y-%m-%d").is_ok()) else { continue };
        let counts: BTreeMap<String, u64> = fs::read_to_string(&path).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default();
        let entry = days.entry(day.to_string()).or_default();
        for (event, n) in counts {
            *entry.0.entry(event).or_default() += n;
        }
        entry.1.push(path);
    }
    days
}

/// `darwin-aarch64`, as the updater names systems.
pub fn target() -> String {
    let os = match std::env::consts::OS {
        "macos" => "darwin",
        other => other,
    };
    format!("{os}-{}", std::env::consts::ARCH)
}

fn label<T: serde::Serialize>(value: T) -> String {
    serde_json::to_value(value).ok().and_then(|v| v.as_str().map(str::to_string)).unwrap_or_default()
}

/// The settings' choices, never their free text (paths, commands, tokens).
pub fn settings(config: &AppConfig) -> BTreeMap<String, String> {
    let on = |b: bool| if b { "on" } else { "off" }.to_string();
    let access = config
        .vault_path
        .as_ref()
        .map(|root| label(config.cli_access.get(root).copied().unwrap_or_default()))
        .unwrap_or_else(|| "none".into());
    BTreeMap::from([
        ("theme".into(), label(config.theme)),
        ("lightPalette".into(), label(config.light_palette)),
        ("darkPalette".into(), label(config.dark_palette)),
        ("language".into(), label(config.language)),
        ("fontSize".into(), label(config.typography.font_size)),
        ("lineWidth".into(), label(config.typography.line_width)),
        ("lineHeight".into(), label(config.typography.line_height)),
        ("typewriter".into(), on(config.typewriter_scroll)),
        ("paragraphFocus".into(), on(config.paragraph_focus)),
        ("cursorAnimation".into(), on(config.cursor_animation)),
        ("outlineSound".into(), on(config.outline_sound)),
        ("imageUpload".into(), label(config.image_upload.mode)),
        ("pdfPaper".into(), label(config.pdf.paper)),
        ("agentAccess".into(), access),
        ("mcpServer".into(), on(config.mcp_server.enabled)),
        ("backup".into(), on(config.backup.folder.is_some())),
    ])
}

pub fn payload(day: &str, counts: &BTreeMap<String, u64>, settings: &BTreeMap<String, String>) -> Value {
    json!({ "day": day, "v": env!("CARGO_PKG_VERSION"), "t": target(), "counts": counts, "settings": settings })
}

fn too_old(day: &str, today: &str) -> bool {
    let parse = |d: &str| chrono::NaiveDate::parse_from_str(d, "%Y-%m-%d").ok();
    match (parse(day), parse(today)) {
        (Some(day), Some(today)) => (today - day).num_days() > KEEP_DAYS,
        _ => true,
    }
}

/// Send every finished day through `post` (true = delivered) and remove what
/// was sent or is too old. Today keeps counting.
pub fn send_due(config_dir: &Path, settings: &BTreeMap<String, String>, today: &str, post: &dyn Fn(&Value) -> bool) {
    let on = usage::enabled(config_dir);
    for (day, (counts, files)) in pending(config_dir) {
        if on && day.as_str() >= today {
            continue;
        }
        if !on || too_old(&day, today) || counts.is_empty() || post(&payload(&day, &counts, settings)) {
            for file in files {
                let _ = fs::remove_file(file);
            }
        }
    }
}

fn post(body: &Value) -> bool {
    tauri::async_runtime::block_on(async {
        let Ok(client) = reqwest::Client::builder().timeout(Duration::from_secs(20)).build() else { return false };
        client
            .post(ENDPOINT)
            .header(reqwest::header::CONTENT_TYPE, "application/json")
            .body(body.to_string())
            .send().await.map(|r| r.status().is_success()).unwrap_or(false)
    })
}

/// Count this launch and send finished days now and then while the app runs.
pub fn start(app: tauri::AppHandle) {
    usage::record("app_open");
    std::thread::spawn(move || {
        std::thread::sleep(FIRST_SEND);
        loop {
            if let Some(dir) = crate::cli::vault_path::config_dir() {
                send_due(&dir, &settings(&crate::config::load(&app)), &usage::today(), &post);
            }
            std::thread::sleep(RESEND);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::usage::Tally;
    use std::cell::RefCell;
    use tempfile::tempdir;

    #[test]
    fn finished_days_are_merged_sent_and_removed_today_waits() {
        let dir = tempdir().unwrap();
        let (a, b) = (Tally::new(dir.path(), "x"), Tally::new(dir.path(), "x"));
        let (mut a, mut b) = (a, b);
        a.add(dir.path(), "app_open", "2026-11-28");
        b.add(dir.path(), "app_open", "2026-11-28");
        b.add(dir.path(), "tool:read_note", "2026-11-28");
        a.add(dir.path(), "palette", "2026-11-30");
        let sent = RefCell::new(Vec::new());
        let settings = settings(&AppConfig::default());
        send_due(dir.path(), &settings, "2026-11-30", &|body| {
            sent.borrow_mut().push(body.clone());
            true
        });
        let sent = sent.into_inner();
        assert_eq!(sent.len(), 1);
        assert_eq!(sent[0]["day"], "2026-11-28");
        assert_eq!(sent[0]["counts"], json!({ "app_open": 2, "tool:read_note": 1 }));
        assert_eq!(sent[0]["settings"]["theme"], "system");
        assert_eq!(sent[0]["settings"]["agentAccess"], "none");
        assert_eq!(pending(dir.path()).keys().collect::<Vec<_>>(), ["2026-11-30"]);
    }

    #[test]
    fn undelivered_days_wait_until_too_old_and_off_removes_everything() {
        let dir = tempdir().unwrap();
        let mut t = Tally::new(dir.path(), "x");
        t.add(dir.path(), "app_open", "2026-11-01");
        t.add(dir.path(), "app_open", "2026-11-20");
        let settings = BTreeMap::new();
        send_due(dir.path(), &settings, "2026-11-30", &|_| false);
        assert_eq!(pending(dir.path()).keys().collect::<Vec<_>>(), ["2026-11-20"], "older than two weeks is dropped");
        fs::write(dir.path().join("config.json"), r#"{"usageStats":false}"#).unwrap();
        send_due(dir.path(), &settings, "2026-11-30", &|_| panic!("nothing is sent when off"));
        assert!(pending(dir.path()).is_empty());
    }

    #[test]
    fn settings_carry_choices_only() {
        let mut config = AppConfig::default();
        config.image_upload.command = "picgo upload --secret".into();
        config.mcp_server.token = "abc".into();
        let text = serde_json::to_string(&settings(&config)).unwrap();
        assert!(!text.contains("picgo") && !text.contains("abc"));
        assert!(settings(&config).values().all(|v| !v.is_empty()), "{text}");
    }
}
