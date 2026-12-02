//! What agents did in a vault, so a finished task can show what its agent
//! changed. One line of JSON per event in `.ornata/agent-log.jsonl`, appended
//! by whichever process served the agent (stdio `ornata mcp`, or the app's
//! HTTP server):
//!
//! - a claim (`claim_issue`): who, when, which task (note + title);
//! - a write through the tools: which note, and the history snapshot holding
//!   what it replaced (`history.rs`), or none for a note that was empty;
//! - any other tool call — reads, renames, and every call that failed or was
//!   refused: the tool's name, the note it named (`path`), and whether it
//!   worked. Never its other arguments (a search's words) or what it returned;
//! - what the agent says it is doing (`set_status`), in its own words.
//!
//! The agent is known only inside `mcp::handle`, which runs each tool call
//! inside [`as_agent`]; writes outside it (the app, the plain CLI) are not
//! logged. The app reads its new lines every few seconds while an agent is
//! connected (`agent_activity.rs`, for the status bar and the activity
//! window); it is cut to its newer half when it grows past [`MAX_BYTES`].

use std::cell::RefCell;
use std::collections::BTreeMap;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use crate::error::AppResult;
use crate::vault::DATA_DIR;

const FILE: &str = "agent-log.jsonl";
const MAX_BYTES: u64 = 1024 * 1024;
/// A task is stamped done to the minute; writes up to this long after the
/// stamp still belong to it.
const CLOSE_SLACK_MS: i64 = 2 * 60 * 1000;

thread_local! {
    static AGENT: RefCell<Option<String>> = const { RefCell::new(None) };
}

/// Run `f` as tool calls of `agent`: writes in it are logged under that name.
pub fn as_agent<T>(agent: &str, f: impl FnOnce() -> T) -> T {
    let name = crate::issues::claim_name(agent);
    let name = if name.is_empty() { "agent".to_string() } else { name };
    let previous = AGENT.with(|cell| cell.replace(Some(name)));
    let out = f();
    AGENT.with(|cell| *cell.borrow_mut() = previous);
    out
}

fn current_agent() -> Option<String> {
    AGENT.with(|cell| cell.borrow().clone())
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Event {
    Claim { at: i64, agent: String, rel: String, title: String },
    Write { at: i64, agent: String, rel: String, before: Option<i64> },
    Call { at: i64, agent: String, tool: String, rel: Option<String>, ok: bool },
    /// What the agent says it is doing (`set_status`); empty = done.
    Status { at: i64, agent: String, text: String },
}

pub(crate) fn now_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

pub(crate) fn log_path(root: &Path) -> PathBuf {
    root.join(DATA_DIR).join(FILE)
}

fn append(root: &Path, event: &Event) {
    let path = log_path(root);
    let Ok(line) = serde_json::to_string(event) else { return };
    // One short write per line, so lines from two processes don't interleave.
    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(&path) {
        let _ = file.write_all(format!("{line}\n").as_bytes());
    }
    if fs::metadata(&path).is_ok_and(|m| m.len() > MAX_BYTES) {
        trim(&path);
    }
}

/// Keep the newer half of the lines.
fn trim(path: &Path) {
    let Ok(text) = fs::read_to_string(path) else { return };
    let lines: Vec<&str> = text.lines().collect();
    let kept = lines[lines.len() / 2..].join("\n");
    let tmp = path.with_extension("jsonl.tmp");
    if fs::write(&tmp, format!("{kept}\n")).is_ok() {
        let _ = fs::rename(&tmp, path);
    }
}

/// A claim by `agent` of the task titled `title` in `rel`.
pub fn record_claim(root: &Path, agent: &str, rel: &str, title: &str) {
    let agent = crate::issues::claim_name(agent);
    append(root, &Event::Claim { at: now_ms(), agent, rel: rel.into(), title: title.into() });
}

/// A write to `rel` whose previous text is snapshot `before`; logged only
/// inside [`as_agent`].
pub fn record_write(root: &Path, rel: &str, before: Option<i64>) {
    if let Some(agent) = current_agent() {
        append(root, &Event::Write { at: now_ms(), agent, rel: rel.into(), before });
    }
}

/// The agent that last wrote `rel`, if that was within `within_ms`: who an
/// autosave that met someone else's change should name.
pub fn last_writer(root: &Path, rel: &str, within_ms: i64) -> Option<String> {
    let since = now_ms() - within_ms;
    read_events(root).into_iter().rev().find_map(|event| match event {
        Event::Write { at, agent, rel: r, .. } if r == rel && at >= since => Some(agent),
        _ => None,
    })
}

/// A tool call that isn't a plain write (those are [`record_write`]s): `rel`
/// is the note it named, if any. Logged only inside [`as_agent`].
pub fn record_call(root: &Path, tool: &str, rel: Option<&str>, ok: bool) {
    if let Some(agent) = current_agent() {
        append(root, &Event::Call { at: now_ms(), agent, tool: tool.into(), rel: rel.map(Into::into), ok });
    }
}

/// An agent's own line on what it is doing (`set_status`). Inside [`as_agent`] only.
pub fn record_status(root: &Path, text: &str) {
    if let Some(agent) = current_agent() {
        append(root, &Event::Status { at: now_ms(), agent, text: text.into() });
    }
}

/// Name the agent in each history version of `rel` that holds an agent's
/// write: a write keeps what it replaced as a snapshot, so what it wrote is
/// in the first snapshot taken after it (it may hold later edits too).
pub fn attribute(root: &Path, rel: &str, snapshots: &mut [crate::history::SnapshotMeta]) {
    for event in read_events(root) {
        let Event::Write { at, agent, rel: r, .. } = event else { continue };
        if r != rel {
            continue;
        }
        if let Some(meta) = snapshots.iter_mut().filter(|s| s.timestamp > at).min_by_key(|s| s.timestamp) {
            meta.agent = Some(agent);
        }
    }
}

pub(crate) fn read_events(root: &Path) -> Vec<Event> {
    fs::read_to_string(log_path(root))
        .map(|text| text.lines().filter_map(|line| serde_json::from_str(line).ok()).collect())
        .unwrap_or_default()
}

/// One note an agent changed while working on a task: the snapshot before
/// its first write (none = the note was empty) and the time of its last.
#[derive(Debug, Clone, PartialEq)]
pub struct Touched {
    pub rel: String,
    pub before: Option<i64>,
    pub last_write: i64,
}

/// The notes `agent` wrote between its latest claim of the task (`rel`,
/// `title`) before `closed_ms` and a little after `closed_ms`, in the order
/// first written. `None` when there is no such claim in the log.
pub fn touched_by_task(root: &Path, agent: &str, rel: &str, title: &str, closed_ms: i64) -> Option<Vec<Touched>> {
    let events = read_events(root);
    let end = closed_ms + CLOSE_SLACK_MS;
    let start = events
        .iter()
        .filter_map(|e| match e {
            Event::Claim { at, agent: a, rel: r, title: t } if a == agent && r == rel && t == title && *at <= end => Some(*at),
            _ => None,
        })
        .max()?;
    let mut order: Vec<String> = Vec::new();
    let mut by_rel: BTreeMap<String, Touched> = BTreeMap::new();
    for event in &events {
        let Event::Write { at, agent: a, rel: r, before } = event else { continue };
        if a != agent || *at < start || *at > end {
            continue;
        }
        by_rel
            .entry(r.clone())
            .and_modify(|t| t.last_write = t.last_write.max(*at))
            .or_insert_with(|| {
                order.push(r.clone());
                Touched { rel: r.clone(), before: *before, last_write: *at }
            });
    }
    Some(order.into_iter().filter_map(|r| by_rel.remove(&r)).collect())
}

/// The text of a touched note before and after the agent's writes: before
/// from the snapshot (empty when none), after from the first snapshot taken
/// after its last write — what the next write replaced — or the note as it
/// is now. `None` for a side whose snapshot has been pruned.
pub fn texts(root: &Path, touched: &Touched) -> AppResult<(Option<String>, Option<String>)> {
    let before = match touched.before {
        None => Some(String::new()),
        Some(stamp) => crate::history::read_snapshot(root, &touched.rel, stamp).ok(),
    };
    let later = crate::history::list_snapshots(root, &touched.rel)
        .into_iter()
        .map(|s| s.timestamp)
        .filter(|stamp| *stamp > touched.last_write)
        .min();
    let after = match later {
        Some(stamp) => crate::history::read_snapshot(root, &touched.rel, stamp).ok(),
        None => crate::notes::read_note(root, &touched.rel).ok().or(Some(String::new())),
    };
    Ok((before, after))
}

/// A note as an agent left it, for the "what changed" view of a task.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskChange {
    pub rel: String,
    /// `None` where the history snapshot has been pruned.
    pub before: Option<String>,
    pub after: Option<String>,
}

/// Every note `agent` changed for the task (see [`touched_by_task`]), with
/// its text before and after; `None` when the log has no claim for it.
pub fn task_changes(root: &Path, agent: &str, rel: &str, title: &str, closed_ms: i64) -> AppResult<Option<Vec<TaskChange>>> {
    let Some(touched) = touched_by_task(root, &crate::issues::claim_name(agent), rel, title, closed_ms) else {
        return Ok(None);
    };
    let mut out = Vec::with_capacity(touched.len());
    for note in touched {
        let (before, after) = texts(root, &note)?;
        out.push(TaskChange { rel: note.rel, before, after });
    }
    Ok(Some(out))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::notes::{create_note, write_note, write_note_forced_snapshot};
    use crate::vault::ensure_layout;

    fn vault() -> tempfile::TempDir {
        let dir = tempfile::tempdir().unwrap();
        ensure_layout(dir.path()).unwrap();
        dir
    }

    #[test]
    fn writes_outside_an_agent_are_not_logged() {
        let dir = vault();
        let rel = create_note(dir.path(), "", "A").unwrap();
        write_note_forced_snapshot(dir.path(), &rel, "x").unwrap();
        assert!(read_events(dir.path()).is_empty());
    }

    #[test]
    fn a_task_shows_what_its_agent_changed_between_claim_and_done() {
        let dir = vault();
        let root = dir.path();
        let rel = create_note(root, "", "Spec").unwrap();
        write_note(root, &rel, "one\n").unwrap();
        let other = create_note(root, "", "Other").unwrap();

        record_claim(root, "Claude Code", "p/Tasks.md", "write the spec");
        as_agent("Claude Code", || {
            write_note_forced_snapshot(root, &rel, "one\ntwo\n").unwrap();
            write_note_forced_snapshot(root, &rel, "one\ntwo\nthree\n").unwrap();
        });
        // Another agent's write is not this task's.
        as_agent("codex", || write_note_forced_snapshot(root, &other, "codex was here").unwrap());

        let touched = touched_by_task(root, "Claude-Code", "p/Tasks.md", "write the spec", now_ms()).unwrap();
        assert_eq!(touched.len(), 1);
        assert_eq!(touched[0].rel, rel);
        let (before, after) = texts(root, &touched[0]).unwrap();
        assert_eq!(before.as_deref(), Some("one\n"));
        assert_eq!(after.as_deref(), Some("one\ntwo\nthree\n"));

        // The user edits afterwards: "after" is still the agent's version.
        std::thread::sleep(std::time::Duration::from_millis(5));
        write_note(root, &rel, "mine now").unwrap();
        let (_, after) = texts(root, &touched[0]).unwrap();
        assert_eq!(after.as_deref(), Some("one\ntwo\nthree\n"));
    }

    #[test]
    fn no_claim_means_nothing_to_show() {
        let dir = vault();
        assert!(touched_by_task(dir.path(), "claude-code", "a.md", "t", now_ms()).is_none());
    }

    #[test]
    fn the_log_is_cut_to_its_newer_half() {
        let dir = vault();
        let path = log_path(dir.path());
        fs::write(&path, "a\nb\nc\nd\n").unwrap();
        trim(&path);
        assert_eq!(fs::read_to_string(&path).unwrap(), "c\nd\n");
    }
}
