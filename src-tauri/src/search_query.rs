//! `$` filters in a search panel query (after Incipit's search syntax — the
//! idea only), taken out before the words are matched:
//!
//! - `$updated:7d` — changed in the last 7 days (`d`, `w`, `m` = 30 days,
//!   or `today`); `$updated:>30d` — not changed for longer than that.
//! - `$task` — only open task lines (todo, in progress) are listed, and a
//!   note needs one; `$task:done` the same for done ones. With no words it
//!   lists them all, so `$task !urgent` is every urgent open task.
//! - `$words:>500`, `$words:<100`, `$words:100..500`, `$words:500` (at least)
//!   — the note's length in words (a CJK character counts as one).
//!
//! A filter that doesn't parse stays a plain word, so it finds itself.

use std::time::{Duration, SystemTime};

use crate::issues::{parse_issues, IssueStatus};

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Updated {
    Within(Duration),
    OlderThan(Duration),
    Today,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum TaskFilter {
    Open,
    Done,
}

#[derive(Debug, Default, PartialEq)]
pub struct QueryFilters {
    pub updated: Option<Updated>,
    pub task: Option<TaskFilter>,
    /// Inclusive bounds on the word count.
    pub words: Option<(usize, usize)>,
}

impl QueryFilters {
    pub fn any(&self) -> bool {
        self.updated.is_some() || self.task.is_some() || self.words.is_some()
    }

    /// Whether a file changed at `modified` passes `$updated` (checked before
    /// the file is read).
    pub fn accepts_mtime(&self, modified: SystemTime, now: SystemTime) -> bool {
        let Some(updated) = self.updated else { return true };
        let age = now.duration_since(modified).unwrap_or_default();
        match updated {
            Updated::Within(span) => age <= span,
            Updated::OlderThan(span) => age > span,
            Updated::Today => {
                let day = |t: SystemTime| chrono::DateTime::<chrono::Local>::from(t).date_naive();
                day(modified) == day(now)
            }
        }
    }

    pub fn accepts_words(&self, content: &str) -> bool {
        self.words.is_none_or(|(min, max)| (min..=max).contains(&count_words(content)))
    }

    /// The task lines of `content` that `$task` lists, or None without it.
    pub fn task_lines(&self, rel: &str, content: &str) -> Option<Vec<usize>> {
        let wanted = self.task?;
        Some(
            parse_issues(rel, content)
                .into_iter()
                .filter(|issue| match wanted {
                    TaskFilter::Open => matches!(issue.status, IssueStatus::Todo | IssueStatus::Doing),
                    TaskFilter::Done => issue.status == IssueStatus::Done,
                })
                .map(|issue| issue.line)
                .collect(),
        )
    }
}

/// Words in `text`: runs of letters or digits, each CJK character one word.
pub fn count_words(text: &str) -> usize {
    let mut count = 0;
    let mut in_word = false;
    for c in text.chars() {
        if is_cjk(c) {
            count += 1;
            in_word = false;
        } else if c.is_alphanumeric() {
            if !in_word {
                count += 1;
            }
            in_word = true;
        } else {
            in_word = false;
        }
    }
    count
}

fn is_cjk(c: char) -> bool {
    matches!(c as u32, 0x3040..=0x30FF | 0x3400..=0x4DBF | 0x4E00..=0x9FFF | 0xAC00..=0xD7AF | 0xF900..=0xFAFF)
}

fn span(value: &str) -> Option<Duration> {
    let (n, unit) = value.split_at(value.find(|c: char| !c.is_ascii_digit())?);
    let n: u64 = n.parse().ok()?;
    let days = match unit {
        "d" => n,
        "w" => n * 7,
        "m" => n * 30,
        _ => return None,
    };
    Some(Duration::from_secs(days * 86_400))
}

fn updated(value: &str) -> Option<Updated> {
    if value == "today" {
        return Some(Updated::Today);
    }
    match value.strip_prefix('>') {
        Some(rest) => span(rest).map(Updated::OlderThan),
        None => span(value.strip_prefix('<').unwrap_or(value)).map(Updated::Within),
    }
}

fn words(value: &str) -> Option<(usize, usize)> {
    if let Some((a, b)) = value.split_once("..") {
        return Some((a.parse().ok()?, b.parse().ok()?));
    }
    if let Some(n) = value.strip_prefix('>') {
        return Some((n.parse::<usize>().ok()? + 1, usize::MAX));
    }
    if let Some(n) = value.strip_prefix('<') {
        return Some((0, n.parse::<usize>().ok()?.checked_sub(1)?));
    }
    Some((value.parse().ok()?, usize::MAX))
}

/// The query without its filters, and the filters.
pub fn parse(query: &str) -> (String, QueryFilters) {
    let mut filters = QueryFilters::default();
    let mut rest: Vec<&str> = Vec::new();
    let mut quoted: Vec<String> = Vec::new();
    // Quoted words are left whole for `vault_search::terms`.
    for (i, chunk) in query.split('"').enumerate() {
        if i % 2 == 1 {
            quoted.push(format!("\"{chunk}\""));
            continue;
        }
        for word in chunk.split_whitespace() {
            let lower = word.to_lowercase();
            let (name, value) = lower.split_once(':').unwrap_or((lower.as_str(), ""));
            let taken = match name {
                "$updated" => updated(value).map(|u| filters.updated = Some(u)).is_some(),
                "$task" | "$tasks" => {
                    let task = match value {
                        "" | "open" => Some(TaskFilter::Open),
                        "done" => Some(TaskFilter::Done),
                        _ => None,
                    };
                    filters.task = task.or(filters.task);
                    task.is_some()
                }
                "$words" => words(value).map(|w| filters.words = Some(w)).is_some(),
                _ => false,
            };
            if !taken {
                rest.push(word);
            }
        }
    }
    let mut out: Vec<String> = rest.into_iter().map(str::to_string).collect();
    out.extend(quoted);
    (out.join(" "), filters)
}

#[cfg(test)]
mod tests {
    use super::*;

    const DAY: u64 = 86_400;

    #[test]
    fn filters_come_out_and_the_words_stay() {
        let (rest, f) = parse("ship $updated:7d it $task \"big plan\"");
        assert_eq!(rest, "ship it \"big plan\"");
        assert_eq!(f.updated, Some(Updated::Within(Duration::from_secs(7 * DAY))));
        assert_eq!(f.task, Some(TaskFilter::Open));
    }

    #[test]
    fn values_parse_and_bad_ones_stay_words() {
        assert_eq!(parse("$updated:>2w").1.updated, Some(Updated::OlderThan(Duration::from_secs(14 * DAY))));
        assert_eq!(parse("$updated:1m").1.updated, Some(Updated::Within(Duration::from_secs(30 * DAY))));
        assert_eq!(parse("$words:>500").1.words, Some((501, usize::MAX)));
        assert_eq!(parse("$words:<100").1.words, Some((0, 99)));
        assert_eq!(parse("$words:100..500").1.words, Some((100, 500)));
        assert_eq!(parse("$task:done").1.task, Some(TaskFilter::Done));
        let (rest, f) = parse("$updated:soon $nope");
        assert_eq!(rest, "$updated:soon $nope");
        assert!(!f.any());
    }

    #[test]
    fn mtimes_and_lengths_are_checked() {
        let now = SystemTime::now();
        let f = parse("$updated:7d").1;
        assert!(f.accepts_mtime(now - Duration::from_secs(DAY), now));
        assert!(!f.accepts_mtime(now - Duration::from_secs(8 * DAY), now));
        let old = parse("$updated:>7d").1;
        assert!(old.accepts_mtime(now - Duration::from_secs(8 * DAY), now));
        assert!(parse("$updated:today").1.accepts_mtime(now, now));
        assert_eq!(count_words("Hello, world 中文字"), 5);
        assert!(parse("$words:3").1.accepts_words("one two three"));
        assert!(!parse("$words:>3").1.accepts_words("one two three"));
    }

    #[test]
    fn task_lines_by_status() {
        let note = "- [ ] a\n- [/] b\n- [x] c\n- [-] d\nprose\n";
        assert_eq!(parse("$task").1.task_lines("n.md", note), Some(vec![0, 1]));
        assert_eq!(parse("$task:done").1.task_lines("n.md", note), Some(vec![2]));
        assert_eq!(parse("x").1.task_lines("n.md", note), None);
    }
}
