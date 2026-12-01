//! The text around a task, for the projects tab's side panel: the innermost
//! section holding the task line (`sections.rs`: a heading down to the next
//! one of the same or a higher level), or, above the first heading, the
//! stretch of the note before it. Very long stretches are cut to a window
//! around the task. Written back as a whole range of lines, guarded by the
//! note's rev (`revision.rs`), so an edit made meanwhile — in the editor, by
//! an agent — is never overwritten.

use std::path::Path;

use serde::Serialize;

use crate::error::{AppError, AppResult};
use crate::{notes, revision, sections};

/// Lines kept above and below the task when its section is very long.
const ABOVE: usize = 80;
const BELOW: usize = 160;

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct IssueContext {
    /// First line of the range (zero-based, in the whole file).
    pub start: usize,
    /// One past its last line.
    pub end: usize,
    /// The task's line, within the file.
    pub line: usize,
    /// The section's heading, if the range is one.
    pub heading: Option<String>,
    pub text: String,
    pub rev: String,
}

/// Lines of `text` without the final newline's empty tail.
fn lines(text: &str) -> Vec<&str> {
    text.strip_suffix('\n').unwrap_or(text).split('\n').collect()
}

/// Where a leading `---` frontmatter block ends (0 when there is none).
fn body_start(all: &[&str]) -> usize {
    if all.first().map(|l| l.trim_end()) != Some("---") {
        return 0;
    }
    all.iter().skip(1).position(|l| matches!(l.trim_end(), "---" | "...")).map_or(0, |close| close + 2)
}

/// The range around `line` (see the module docs).
pub fn range(text: &str, line: usize) -> (usize, usize, Option<String>) {
    let all = lines(text);
    let line = line.min(all.len().saturating_sub(1));
    let headings = sections::outline(text);
    let inner = headings.iter().filter(|h| h.line <= line && line < h.line + h.lines).max_by_key(|h| h.line);
    let (start, end, heading) = match inner {
        Some(h) => (h.line, h.line + h.lines, Some(h.title.clone())),
        None => {
            let end = headings.iter().map(|h| h.line).find(|l| *l > line).unwrap_or(all.len());
            (body_start(&all).min(line), end, None)
        }
    };
    (start.max(line.saturating_sub(ABOVE)), end.min(line + BELOW + 1), heading)
}

pub fn read(root: &Path, rel: &str, line: usize) -> AppResult<IssueContext> {
    let text = notes::read_note(root, rel)?;
    let (start, end, heading) = range(&text, line);
    let all = lines(&text);
    Ok(IssueContext {
        start,
        end,
        line,
        heading,
        text: all[start..end.min(all.len())].join("\n"),
        rev: revision::of(&text),
    })
}

/// Put `content` in place of lines `start..end`, if the note is still at
/// `rev`; returns the new rev.
pub fn write(root: &Path, rel: &str, start: usize, end: usize, rev: &str, content: &str) -> AppResult<String> {
    let text = notes::read_note(root, rel)?;
    revision::check(rel, &text, Some(rev))?;
    let trailing = text.ends_with('\n');
    let mut all: Vec<&str> = lines(&text);
    if start > end || end > all.len() {
        return Err(AppError::InvalidInput("the range is outside the note".into()));
    }
    all.splice(start..end, content.split('\n'));
    let mut next = all.join("\n");
    if trailing {
        next.push('\n');
    }
    notes::write_note(root, rel, &next)?;
    Ok(revision::of(&next))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::notes::create_note;
    use crate::vault::ensure_layout;

    const NOTE: &str = "---\ntags: [a]\n---\nintro\n- [ ] early\n# Plan\ntext\n## Week 1\n- [ ] task\n  - note\n## Week 2\n- [ ] later\n";

    #[test]
    fn the_innermost_section_holds_the_task() {
        assert_eq!(range(NOTE, 8), (7, 10, Some("Week 1".into())));
        assert_eq!(range(NOTE, 6), (5, 12, Some("Plan".into())));
    }

    #[test]
    fn above_the_first_heading_frontmatter_stays_out() {
        assert_eq!(range(NOTE, 4), (3, 5, None));
    }

    #[test]
    fn a_long_section_is_cut_around_the_task() {
        let long = format!("# A\n{}", "x\n".repeat(1000));
        let (start, end, _) = range(&long, 500);
        assert_eq!((start, end), (500 - ABOVE, 500 + BELOW + 1));
    }

    #[test]
    fn writes_replace_the_range_and_refuse_a_stale_rev() {
        let dir = tempfile::tempdir().unwrap();
        ensure_layout(dir.path()).unwrap();
        let rel = create_note(dir.path(), "", "P").unwrap();
        notes::write_note(dir.path(), &rel, NOTE).unwrap();
        let ctx = read(dir.path(), &rel, 8).unwrap();
        assert_eq!(ctx.text, "## Week 1\n- [ ] task\n  - note");

        let rev = write(dir.path(), &rel, ctx.start, ctx.end, &ctx.rev, "## Week 1\n- [x] task\n  - note\n  - more").unwrap();
        let now = notes::read_note(dir.path(), &rel).unwrap();
        assert!(now.contains("- [x] task\n  - note\n  - more\n## Week 2"));
        assert!(now.ends_with("- [ ] later\n"));
        assert_eq!(rev, revision::of(&now));

        let err = write(dir.path(), &rel, ctx.start, ctx.end, &ctx.rev, "lost").unwrap_err();
        assert!(matches!(err, AppError::Conflict(_)));
    }
}
