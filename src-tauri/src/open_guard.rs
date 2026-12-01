//! Notes the main window is opening right now, kept in a small file in the
//! app config dir while the editor takes them in. A clean run leaves no file
//! (each note is cleared once it has painted, and the file goes on exit), so
//! one found at launch names the notes that were opening when the app went
//! down; the window leaves those out of the restored session instead of
//! crashing on them again. Written synchronously by a sync command, so the
//! writes land in order and before the editor starts on the note.

use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

const FILE: &str = "opening.json";

fn file(dir: &Path) -> PathBuf {
    dir.join(FILE)
}

/// Replace the set of notes being opened; an empty set removes the file.
pub fn write(dir: &Path, keys: &[String]) -> std::io::Result<()> {
    if keys.is_empty() {
        return clear(dir);
    }
    fs::create_dir_all(dir)?;
    let json = serde_json::to_string(keys).map_err(std::io::Error::other)?;
    fs::write(file(dir), json)
}

pub fn clear(dir: &Path) -> std::io::Result<()> {
    match fs::remove_file(file(dir)) {
        Err(e) if e.kind() != ErrorKind::NotFound => Err(e),
        _ => Ok(()),
    }
}

/// The notes left opening by the last run, removing the record. Unreadable
/// or garbled files count as none.
pub fn take(dir: &Path) -> Vec<String> {
    let found = fs::read_to_string(file(dir))
        .ok()
        .and_then(|raw| serde_json::from_str::<Vec<String>>(&raw).ok())
        .unwrap_or_default();
    let _ = clear(dir);
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_and_is_taken_once() {
        let dir = tempfile::tempdir().unwrap();
        write(dir.path(), &["a".into(), "b".into()]).unwrap();
        assert_eq!(take(dir.path()), vec!["a".to_string(), "b".to_string()]);
        assert!(take(dir.path()).is_empty());
    }

    #[test]
    fn empty_set_removes_the_file() {
        let dir = tempfile::tempdir().unwrap();
        write(dir.path(), &["a".into()]).unwrap();
        write(dir.path(), &[]).unwrap();
        assert!(!file(dir.path()).exists());
        // Clearing what is not there is fine.
        write(dir.path(), &[]).unwrap();
    }

    #[test]
    fn garbage_counts_as_none() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(file(dir.path()), "{not json").unwrap();
        assert!(take(dir.path()).is_empty());
        assert!(!file(dir.path()).exists());
    }
}
