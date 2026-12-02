//! Reading `agent_log.rs` for the app: what agents are doing right now (the
//! status bar asks for the lines added since its last look, by byte offset,
//! so a poll reads only what is new) and what they did (the activity window,
//! the newest events first, and the before / after of one write).

use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

use serde::Serialize;

use crate::agent_log::{log_path, read_events, texts, Event, Touched};
use crate::error::AppResult;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Tail {
    pub events: Vec<Event>,
    /// Where the next look starts.
    pub offset: u64,
}

/// The events appended after byte `offset`. A log that was cut meanwhile is
/// shorter than the offset: then it is read from the start, and the caller
/// tells old events from new ones by their time.
pub fn tail(root: &Path, offset: u64) -> Tail {
    let Ok(mut file) = File::open(log_path(root)) else {
        return Tail { events: Vec::new(), offset: 0 };
    };
    let len = file.metadata().map(|m| m.len()).unwrap_or(0);
    let start = if offset > len { 0 } else { offset };
    let mut bytes = Vec::new();
    if file.seek(SeekFrom::Start(start)).is_err() || file.read_to_end(&mut bytes).is_err() {
        return Tail { events: Vec::new(), offset: start };
    }
    // Only whole lines; a line still being written waits for the next look.
    let whole = bytes.iter().rposition(|b| *b == b'\n').map_or(0, |i| i + 1);
    let events = String::from_utf8_lossy(&bytes[..whole])
        .lines()
        .filter_map(|line| serde_json::from_str(line).ok())
        .collect();
    Tail { events, offset: start + whole as u64 }
}

/// The newest `limit` events, newest first.
pub fn recent(root: &Path, limit: usize) -> Vec<Event> {
    let mut events = read_events(root);
    events.reverse();
    events.truncate(limit);
    events
}

/// The latest agent write to each note after `since_ms`, newest first: what
/// the "for your review" list starts from when a vault opens (agents on stdio
/// may have written while the app was closed).
#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NoteWrite {
    pub rel: String,
    pub agent: String,
    pub at: i64,
}

pub fn writes_since(root: &Path, since_ms: i64) -> Vec<NoteWrite> {
    let mut latest: std::collections::HashMap<String, NoteWrite> = std::collections::HashMap::new();
    for event in read_events(root) {
        if let Event::Write { at, agent, rel, .. } = event {
            if at > since_ms {
                latest.insert(rel.clone(), NoteWrite { rel, agent, at });
            }
        }
    }
    let mut out: Vec<NoteWrite> = latest.into_values().collect();
    out.sort_by_key(|w| std::cmp::Reverse(w.at));
    out
}

/// One write's note before and after (`before`: the snapshot it replaced).
pub fn write_change(root: &Path, rel: &str, before: Option<i64>, at: i64) -> AppResult<(Option<String>, Option<String>)> {
    texts(root, &Touched { rel: rel.to_string(), before, last_write: at })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent_log::{as_agent, record_call, record_claim};
    use crate::vault::ensure_layout;

    #[test]
    fn a_poll_reads_only_what_is_new() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        ensure_layout(root).unwrap();
        assert_eq!(tail(root, 0).events.len(), 0);

        as_agent("claude-code", || record_call(root, "read_note", Some("a.md"), true));
        let first = tail(root, 0);
        assert!(matches!(&first.events[..], [Event::Call { tool, ok: true, .. }] if tool == "read_note"));

        record_claim(root, "codex", "a.md", "Ship it");
        as_agent("codex", || record_call(root, "delete_note", Some("b.md"), false));
        let next = tail(root, first.offset);
        assert_eq!(next.events.len(), 2);
        assert_eq!(tail(root, next.offset).events.len(), 0);
        // A cut log is read again from the start.
        assert_eq!(tail(root, next.offset + 10_000).events.len(), 3);

        let newest = recent(root, 2);
        assert!(matches!(&newest[0], Event::Call { ok: false, .. }));
        assert_eq!(newest.len(), 2);
    }

    #[test]
    fn history_versions_name_the_agent_whose_write_they_hold() {
        use crate::history::list_snapshots;
        use crate::notes::{create_note, write_note, write_note_forced_snapshot};
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        ensure_layout(root).unwrap();
        let rel = create_note(root, "", "Plan").unwrap();
        write_note(root, &rel, "mine\n").unwrap();
        as_agent("claude-code", || write_note_forced_snapshot(root, &rel, "the agent's\n")).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(5));
        // A later version replaces the agent's text: that snapshot holds its write.
        write_note_forced_snapshot(root, &rel, "mine again\n").unwrap();
        let mut snapshots = list_snapshots(root, &rel);
        crate::agent_log::attribute(root, &rel, &mut snapshots);
        let by: Vec<_> = snapshots.iter().map(|s| s.agent.as_deref()).collect();
        assert!(by.contains(&Some("claude-code")));
        assert_eq!(by.iter().filter(|a| a.is_some()).count(), 1);
    }

    #[test]
    fn the_latest_write_per_note_since_a_time() {
        use crate::notes::{create_note, write_note_forced_snapshot};
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        ensure_layout(root).unwrap();
        let a = create_note(root, "", "A").unwrap();
        let b = create_note(root, "", "B").unwrap();
        as_agent("codex", || write_note_forced_snapshot(root, &a, "1")).unwrap();
        as_agent("claude-code", || write_note_forced_snapshot(root, &a, "2")).unwrap();
        as_agent("codex", || write_note_forced_snapshot(root, &b, "3")).unwrap();
        let writes = writes_since(root, 0);
        assert_eq!(writes.len(), 2);
        assert_eq!(writes.iter().find(|w| w.rel == a).unwrap().agent, "claude-code");
        assert!(writes_since(root, i64::MAX).is_empty());
    }

    #[test]
    fn calls_outside_an_agent_are_not_logged() {
        let dir = tempfile::tempdir().unwrap();
        ensure_layout(dir.path()).unwrap();
        record_call(dir.path(), "read_note", None, true);
        assert!(recent(dir.path(), 10).is_empty());
    }
}
