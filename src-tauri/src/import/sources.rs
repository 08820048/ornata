//! Libraries of other notes apps found on this computer, for the import
//! dialog: Obsidian vaults (its own list of vaults), Logseq graphs (the graphs
//! it has opened) and iA Writer's iCloud folder. Only folders that still exist
//! are offered, and never the vault being imported into.

use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SourceKind {
    Obsidian,
    Logseq,
    IaWriter,
    /// Typora, or any folder of Markdown files.
    Markdown,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Source {
    pub kind: SourceKind,
    /// The library's own name (its folder's), shown in the dialog.
    pub name: String,
    pub path: String,
    pub notes: usize,
}

fn home() -> Option<PathBuf> {
    crate::cli::vault_path::home_dir()
}

/// Where an app keeps its settings (`~/Library/Application Support/<app>` on
/// macOS, `%APPDATA%\<app>` on Windows, `~/.config/<app>` elsewhere).
fn app_support(app: &str) -> Option<PathBuf> {
    if cfg!(windows) {
        return std::env::var_os("APPDATA").map(|d| PathBuf::from(d).join(app));
    }
    let home = home()?;
    Some(if cfg!(target_os = "macos") { home.join("Library/Application Support").join(app) } else { home.join(".config").join(app) })
}

/// Obsidian's `obsidian.json`: `{"vaults": {"<id>": {"path": "…"}}}`.
pub fn obsidian_vaults(config: &str) -> Vec<PathBuf> {
    let Ok(value) = serde_json::from_str::<serde_json::Value>(config) else { return Vec::new() };
    let Some(vaults) = value.get("vaults").and_then(|v| v.as_object()) else { return Vec::new() };
    vaults.values().filter_map(|v| v.get("path").and_then(|p| p.as_str())).map(PathBuf::from).collect()
}

/// Logseq names each graph it has opened `logseq_local_<path with / as ++>.transit`
/// in `~/.logseq/graphs`.
pub fn logseq_graph(file_name: &str) -> Option<PathBuf> {
    let encoded = file_name.strip_prefix("logseq_local_")?.strip_suffix(".transit")?;
    Some(PathBuf::from(encoded.replace("++", std::path::MAIN_SEPARATOR_STR)))
}

/// Notes a folder holds, counted the way the import will copy them.
pub fn count_notes(dir: &Path) -> usize {
    let mut count = 0;
    let mut stack = vec![dir.to_path_buf()];
    while let Some(dir) = stack.pop() {
        for entry in fs::read_dir(&dir).into_iter().flatten().flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            let Ok(kind) = entry.file_type() else { continue };
            if name.starts_with('.') || kind.is_symlink() {
                continue;
            }
            if kind.is_dir() {
                stack.push(entry.path());
            } else if super::is_note(&name) {
                count += 1;
            }
        }
    }
    count
}

fn offer(kind: SourceKind, path: PathBuf, vault: &Path, out: &mut Vec<Source>) {
    let real = dunce::canonicalize(&path).unwrap_or(path);
    let vault = dunce::canonicalize(vault).unwrap_or_else(|_| vault.to_path_buf());
    if !real.is_dir() || real.starts_with(&vault) || vault.starts_with(&real) || out.iter().any(|s| Path::new(&s.path) == real) {
        return;
    }
    let notes = count_notes(&real);
    if notes == 0 {
        return;
    }
    let name = real.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    let name = if kind == SourceKind::IaWriter { "iA Writer".to_string() } else { name };
    out.push(Source { kind, name, path: real.display().to_string(), notes });
}

/// Every library found on this computer, apps in a fixed order.
pub fn detect(vault: &Path) -> Vec<Source> {
    let mut out = Vec::new();
    if let Some(text) = app_support("obsidian").and_then(|d| fs::read_to_string(d.join("obsidian.json")).ok()) {
        for path in obsidian_vaults(&text) {
            offer(SourceKind::Obsidian, path, vault, &mut out);
        }
    }
    if let Some(graphs) = home().map(|h| h.join(".logseq/graphs")) {
        let mut found: Vec<PathBuf> = fs::read_dir(graphs)
            .into_iter()
            .flatten()
            .flatten()
            .filter_map(|e| logseq_graph(&e.file_name().to_string_lossy()))
            .collect();
        found.sort();
        for path in found {
            offer(SourceKind::Logseq, path, vault, &mut out);
        }
    }
    if cfg!(target_os = "macos") {
        if let Some(home) = home() {
            offer(SourceKind::IaWriter, home.join("Library/Mobile Documents/27N4MQEA55~pro~writer/Documents"), vault, &mut out);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn reads_obsidian_and_logseq_lists() {
        let json = r#"{"vaults":{"a1":{"path":"/Users/me/Notes","ts":1,"open":true},"b2":{"ts":2}}}"#;
        assert_eq!(obsidian_vaults(json), [PathBuf::from("/Users/me/Notes")]);
        assert!(obsidian_vaults("not json").is_empty());
        #[cfg(unix)]
        assert_eq!(logseq_graph("logseq_local_++Users++me++graph.transit"), Some(PathBuf::from("/Users/me/graph")));
        assert_eq!(logseq_graph("other.transit"), None);
    }

    #[test]
    fn offers_only_real_folders_with_notes_outside_the_vault() {
        let dir = tempdir().unwrap();
        let vault = dir.path().join("vault");
        let lib = dir.path().join("Lib");
        fs::create_dir_all(vault.join("notes")).unwrap();
        fs::create_dir_all(lib.join(".obsidian")).unwrap();
        fs::write(lib.join("a.md"), "x").unwrap();
        fs::write(lib.join(".obsidian/workspace.md"), "x").unwrap();
        let mut out = Vec::new();
        offer(SourceKind::Obsidian, lib.clone(), &vault, &mut out);
        offer(SourceKind::Obsidian, lib.clone(), &vault, &mut out);
        offer(SourceKind::Obsidian, dir.path().join("missing"), &vault, &mut out);
        offer(SourceKind::Obsidian, vault.join("notes"), &vault, &mut out);
        assert_eq!(out.len(), 1);
        assert_eq!((out[0].name.as_str(), out[0].notes), ("Lib", 1));
    }
}
