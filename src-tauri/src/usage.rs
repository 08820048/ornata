//! Anonymous usage counts: how often a feature, an agent tool or a command was
//! used each day, and nothing else — no note text, paths, titles or ids. Every
//! process (the app, `ornata mcp`, one `ornata` command) keeps its own tally in
//! `<config>/usage/<day>.<random>.json`, so they never write the same file; the
//! app sends finished days once a day (`usage_report.rs`). Off in Settings ›
//! General (`config.usageStats`) or with `DO_NOT_TRACK` set, nothing is kept.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub const DIR: &str = "usage";

/// What the app's own UI may count, by name (`record_usage` refuses others).
pub const FEATURES: &[&str] = &[
    "app_open",
    "view_graph",
    "view_library",
    "view_projects",
    "board_view",
    "split",
    "focus_mode",
    "palette",
    "find_replace",
    "note_history",
    "export_pdf",
    "export_html",
    "export_copy",
    "import",
    "paragraph_focus",
    "zoom",
    "search_panel",
    "issue_status",
    "issue_priority",
    "issue_move",
    "issue_add",
    "issue_capture",
    "issue_promote",
    "issue_brief",
    "tasks_project",
    "agent_activity",
];

/// `event` names: short, lower-case, no room for anything personal.
pub fn valid_event(event: &str) -> bool {
    let mut chars = event.chars();
    event.len() <= 48
        && chars.next().is_some_and(|c| c.is_ascii_lowercase())
        && chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || "_:.-".contains(c))
}

/// A self-reported name (an MCP client's) cut down to a label: lower-case
/// letters, digits and dashes, at most 32.
pub fn slug(name: &str) -> String {
    let mut out = String::new();
    for c in name.trim().chars().flat_map(char::to_lowercase) {
        if c.is_ascii_alphanumeric() {
            out.push(c);
        } else if !out.ends_with('-') && !out.is_empty() {
            out.push('-');
        }
    }
    let out: String = out.trim_end_matches('-').chars().take(32).collect();
    if out.is_empty() { "unknown".into() } else { out.trim_end_matches('-').to_string() }
}

/// Whether counting is on: `usageStats` in config.json (on unless switched
/// off) and no `DO_NOT_TRACK` in the environment.
pub fn enabled(config_dir: &Path) -> bool {
    if std::env::var_os("DO_NOT_TRACK").is_some_and(|v| !v.is_empty() && v != "0") {
        return false;
    }
    fs::read_to_string(config_dir.join("config.json"))
        .ok()
        .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
        .and_then(|config| config.get("usageStats").and_then(serde_json::Value::as_bool))
        .unwrap_or(true)
}

/// The UTC day, as the server counts days.
pub fn today() -> String {
    chrono::Utc::now().format("%Y-%m-%d").to_string()
}

/// One process's counts for one day.
pub struct Tally {
    dir: PathBuf,
    day: String,
    file: PathBuf,
    counts: BTreeMap<String, u64>,
}

impl Tally {
    pub fn new(config_dir: &Path, day: &str) -> Self {
        let dir = config_dir.join(DIR);
        let id = uuid::Uuid::new_v4().simple().to_string();
        let file = dir.join(format!("{day}.{}.json", &id[..12]));
        Self { dir, day: day.to_string(), file, counts: BTreeMap::new() }
    }

    /// Count `event` once and save the tally. A new day starts a new file.
    pub fn add(&mut self, config_dir: &Path, event: &str, day: &str) {
        if day != self.day {
            *self = Self::new(config_dir, day);
        }
        *self.counts.entry(event.to_string()).or_default() += 1;
        if fs::create_dir_all(&self.dir).is_ok() {
            if let Ok(text) = serde_json::to_string(&self.counts) {
                let _ = fs::write(&self.file, text);
            }
        }
    }
}

static TALLY: Mutex<Option<Tally>> = Mutex::new(None);

/// Count `event` for this process, if counting is on. Never fails.
pub fn record(event: &str) {
    if cfg!(test) {
        return; // tests must not count into the real config folder
    }
    let Some(dir) = crate::cli::vault_path::config_dir() else { return };
    if !valid_event(event) || !enabled(&dir) {
        return;
    }
    let day = today();
    let mut guard = TALLY.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    guard.get_or_insert_with(|| Tally::new(&dir, &day)).add(&dir, event, &day);
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn event_names_and_slugs_leave_no_room_for_text() {
        assert!(valid_event("tool:read_note") && valid_event("client:claude-code") && valid_event("app_open"));
        assert!(!valid_event("") && !valid_event("Tool") && !valid_event("tool:a b") && !valid_event(&"a".repeat(49)));
        assert_eq!(slug("Claude Code"), "claude-code");
        assert_eq!(slug("  cursor-vscode (1.2) "), "cursor-vscode-1-2");
        assert_eq!(slug("¿?"), "unknown");
        assert_eq!(slug(&"x".repeat(40)).len(), 32);
    }

    #[test]
    fn a_tally_saves_its_own_file_and_a_new_day_starts_another() {
        let dir = tempdir().unwrap();
        let mut tally = Tally::new(dir.path(), "2026-11-29");
        tally.add(dir.path(), "app_open", "2026-11-29");
        tally.add(dir.path(), "app_open", "2026-11-29");
        tally.add(dir.path(), "palette", "2026-11-30");
        let mut files: Vec<_> = fs::read_dir(dir.path().join(DIR)).unwrap().map(|e| e.unwrap().file_name().into_string().unwrap()).collect();
        files.sort();
        assert_eq!(files.len(), 2);
        assert!(files[0].starts_with("2026-11-29.") && files[1].starts_with("2026-11-30."));
        let first = fs::read_to_string(dir.path().join(DIR).join(&files[0])).unwrap();
        assert_eq!(first, r#"{"app_open":2}"#);
    }

    #[test]
    fn switched_off_in_the_config_means_off() {
        let dir = tempdir().unwrap();
        assert!(enabled(dir.path()) || std::env::var_os("DO_NOT_TRACK").is_some());
        fs::write(dir.path().join("config.json"), r#"{"usageStats":false}"#).unwrap();
        assert!(!enabled(dir.path()));
    }
}
