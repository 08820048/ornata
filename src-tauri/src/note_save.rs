//! The editor's autosave. It writes what the editor holds — unless the file
//! changed on disk since the editor last read or wrote it (`base`): an agent
//! wrote to the note while you had unsaved typing, say. Then the two are
//! merged by lines (`merge3.rs`) and the editor is given the result, or, when
//! they overlap, your text is kept; either way the version on disk is
//! snapshot into the note's history first, so nothing is lost silently.

use std::fs;
use std::path::Path;

use serde::Serialize;

use crate::error::AppResult;
use crate::vault::resolve_rel;
use crate::{agent_log, merge3, notes};

/// How far back an agent's write still names who changed the note.
const WRITER_WINDOW_MS: i64 = 30 * 60 * 1000;

#[derive(Debug, Serialize, PartialEq)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum SaveOutcome {
    /// Written as given.
    Saved,
    /// The file had changed; both sides were merged into `text`, which is
    /// now on disk and should replace the editor's text.
    Merged { text: String, by: Option<String> },
    /// The file had changed in the same place; the editor's text was written
    /// and the other version is in the history.
    Kept { by: Option<String> },
}

pub fn save(root: &Path, rel: &str, content: &str, base: Option<&str>) -> AppResult<SaveOutcome> {
    let disk = fs::read_to_string(resolve_rel(root, rel)?).ok();
    let changed = match (base, disk.as_deref()) {
        (Some(base), Some(disk)) => disk != base && disk != content,
        _ => false,
    };
    if !changed {
        notes::write_note(root, rel, content)?;
        return Ok(SaveOutcome::Saved);
    }
    let (base, disk) = (base.unwrap_or_default(), disk.unwrap_or_default());
    let by = agent_log::last_writer(root, rel, WRITER_WINDOW_MS);
    match merge3::merge(base, content, &disk) {
        Some(text) => {
            notes::write_note_forced_snapshot(root, rel, &text)?;
            Ok(SaveOutcome::Merged { text, by })
        }
        None => {
            notes::write_note_forced_snapshot(root, rel, content)?;
            Ok(SaveOutcome::Kept { by })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::history::list_snapshots;
    use crate::notes::{create_note, read_note, write_note};
    use crate::vault::ensure_layout;

    #[test]
    fn a_change_on_disk_is_merged_or_kept_in_history() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        ensure_layout(root).unwrap();
        let rel = create_note(root, "", "Plan").unwrap();
        let base = "intro\n\nmiddle\n\nend\n";
        write_note(root, &rel, base).unwrap();

        // Nothing changed meanwhile: a plain save.
        assert_eq!(save(root, &rel, "intro!\n\nmiddle\n\nend\n", Some(base)).unwrap(), SaveOutcome::Saved);
        let base = read_note(root, &rel).unwrap();

        // An agent adds a line at the end while the editor changes the top.
        write_note(root, &rel, &format!("{base}by the agent\n")).unwrap();
        let outcome = save(root, &rel, &base.replace("intro!", "intro, edited"), Some(&base)).unwrap();
        let merged = "intro, edited\n\nmiddle\n\nend\nby the agent\n";
        assert_eq!(outcome, SaveOutcome::Merged { text: merged.into(), by: None });
        assert_eq!(read_note(root, &rel).unwrap(), merged);

        // Both change the same line: the editor's text wins, the other is in history.
        write_note(root, &rel, &merged.replace("middle", "middle (agent)")).unwrap();
        let before = list_snapshots(root, &rel).len();
        let mine = merged.replace("middle", "middle (me)");
        assert_eq!(save(root, &rel, &mine, Some(merged)).unwrap(), SaveOutcome::Kept { by: None });
        assert_eq!(read_note(root, &rel).unwrap(), mine);
        assert!(list_snapshots(root, &rel).len() > before);
    }
}
