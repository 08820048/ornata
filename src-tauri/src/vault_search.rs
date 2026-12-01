//! The search panel: every line of every note that matches, grouped by note.
//!
//! The palette (`search.rs`) ranks notes to open one; this lists where the
//! words are. A note qualifies when every term occurs in its title or text
//! (any order, any case); its hits are the lines holding any term, each cut
//! to a window around the first match and split into plain and matched
//! parts, so the UI never has to index into the text. `"quoted words"` are
//! one term. A folder and a tag narrow the notes; with no words, they list
//! the notes they keep; so do the `$` filters (`search_query.rs`). Frontmatter is searched for qualifying but its lines
//! are not listed (the editor doesn't show them to jump to).

use std::fs;
use std::path::Path;

use serde::Serialize;

use crate::deep_link::plain_line;
use crate::error::AppResult;
use crate::tags::extract_tags;
use crate::vault::{notes_root, rel_of};

/// Notes listed at most; the rest are counted.
pub const MAX_NOTES: usize = 200;
/// Lines listed per note at most; the rest are counted.
pub const MAX_LINES: usize = 30;
/// Characters of context kept before the first match on a long line.
const LEAD: usize = 36;
/// Longest line shown, in characters.
const WINDOW: usize = 160;

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Part {
    pub text: String,
    pub hit: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LineHit {
    /// Zero-based, as everywhere in the tools.
    pub line: usize,
    pub parts: Vec<Part>,
    /// The line as the editor shows it, for `requestReveal`.
    pub reveal: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteHits {
    pub rel: String,
    pub title: String,
    pub title_match: bool,
    pub lines: Vec<LineHit>,
    /// Matching lines past `MAX_LINES`.
    pub more: usize,
}

#[derive(Debug, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SearchResults {
    pub notes: Vec<NoteHits>,
    /// Matching lines in every qualifying note, listed or not.
    pub total_lines: usize,
    /// Qualifying notes, listed or not.
    pub total_notes: usize,
}

#[derive(Debug, Default)]
pub struct Filters {
    /// Only notes in this folder (rel, no trailing slash) or below it.
    pub folder: Option<String>,
    /// Only notes carrying this tag (without `#`).
    pub tag: Option<String>,
}

/// One char's lower case, kept to one char so positions in the lowered text
/// are positions in the original.
fn lower(c: char) -> char {
    let mut lowered = c.to_lowercase();
    match (lowered.next(), lowered.next()) {
        (Some(l), None) => l,
        _ => c,
    }
}

fn lowered(text: &str) -> Vec<char> {
    text.chars().map(lower).collect()
}

/// Words of a query, lowered: whitespace-separated, `"quoted words"` kept together.
pub fn terms(query: &str) -> Vec<Vec<char>> {
    let mut out: Vec<Vec<char>> = Vec::new();
    for (i, chunk) in query.split('"').enumerate() {
        let quoted = i % 2 == 1;
        let pieces: Vec<&str> = if quoted { vec![chunk.trim()] } else { chunk.split_whitespace().collect() };
        for piece in pieces {
            let term = lowered(piece);
            if !term.is_empty() && !out.contains(&term) {
                out.push(term);
            }
        }
    }
    out
}

fn find(hay: &[char], needle: &[char], from: usize) -> Option<usize> {
    if needle.is_empty() || hay.len() < needle.len() {
        return None;
    }
    (from..=hay.len() - needle.len()).find(|&i| hay[i..i + needle.len()] == *needle)
}

/// Char ranges of every term in `line`, merged where they touch.
fn matches(line: &[char], terms: &[Vec<char>]) -> Vec<(usize, usize)> {
    let mut ranges: Vec<(usize, usize)> = Vec::new();
    for term in terms {
        let mut at = 0;
        while let Some(i) = find(line, term, at) {
            ranges.push((i, i + term.len()));
            at = i + term.len();
        }
    }
    ranges.sort();
    let mut merged: Vec<(usize, usize)> = Vec::new();
    for (from, to) in ranges {
        match merged.last_mut() {
            Some(last) if from <= last.1 => last.1 = last.1.max(to),
            _ => merged.push((from, to)),
        }
    }
    merged
}

/// `line` split into parts around `ranges`, cut to a window that starts a
/// little before the first match.
pub fn parts(line: &str, ranges: &[(usize, usize)]) -> Vec<Part> {
    let chars: Vec<char> = line.chars().collect();
    let first = ranges.first().map_or(0, |r| r.0);
    let mut start = if chars.len() <= WINDOW { 0 } else { first.saturating_sub(LEAD) };
    while start > 0 && start < first && !chars[start - 1].is_whitespace() && first - start < LEAD + 12 {
        start -= 1;
    }
    let end = (start + WINDOW).min(chars.len());
    let mut out: Vec<Part> = Vec::new();
    let mut push = |text: String, hit: bool| {
        if !text.is_empty() {
            out.push(Part { text, hit });
        }
    };
    let mut at = start;
    for &(from, to) in ranges {
        let (from, to) = (from.max(at), to.min(end));
        if from >= to {
            continue;
        }
        push(chars[at..from].iter().collect(), false);
        push(chars[from..to].iter().collect(), true);
        at = to;
    }
    push(chars[at..end].iter().collect(), false);
    if let Some(first) = out.first_mut() {
        first.text = first.text.trim_start().to_string();
        if start > 0 {
            first.text.insert(0, '…');
        }
    }
    if end < chars.len() {
        if let Some(last) = out.last_mut() {
            last.text.push('…');
        }
    }
    out.retain(|part| !part.text.is_empty());
    out
}

/// A line's inline Markdown as the editor shows it: `[text](url)` is its
/// text, an image nothing, and emphasis and code marks are dropped.
pub fn visible(line: &str) -> String {
    let chars: Vec<char> = line.chars().collect();
    let mut out = String::new();
    let mut i = 0;
    while i < chars.len() {
        let image = chars[i] == '!' && chars.get(i + 1) == Some(&'[');
        let open = if image { i + 1 } else { i };
        if chars[open] == '[' {
            let close = (open + 1..chars.len()).find(|&j| chars[j] == ']');
            if let Some(close) = close.filter(|&j| chars.get(j + 1) == Some(&'(')) {
                if let Some(end) = (close + 2..chars.len()).find(|&j| chars[j] == ')') {
                    if !image {
                        out.extend(chars[open + 1..close].iter().filter(|c| !matches!(c, '*' | '`' | '~')));
                    }
                    i = end + 1;
                    continue;
                }
            }
        }
        if !matches!(chars[i], '*' | '`' | '~') {
            out.push(chars[i]);
        }
        i += 1;
    }
    out.trim().to_string()
}

/// Lines of the body (the frontmatter's are skipped), with their numbers.
fn body_lines(content: &str) -> impl Iterator<Item = (usize, &str)> {
    let mut lines = content.split('\n').enumerate().peekable();
    let mut skip = 0;
    if lines.peek().is_some_and(|(_, l)| l.trim_end() == "---") {
        if let Some(end) = content.split('\n').skip(1).position(|l| l.trim_end() == "---") {
            skip = end + 2;
        }
    }
    lines.skip(skip)
}

/// One note against the query, or None when it doesn't qualify. With
/// `tasks` (`$task`), only those lines are listed, all of them when there
/// are no words.
fn search_note(rel: String, content: &str, terms: &[Vec<char>], tasks: Option<&[usize]>) -> Option<(NoteHits, usize)> {
    let title = Path::new(&rel).file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
    let title_lower = lowered(&title);
    let content_lower = lowered(content);
    let mut title_match = false;
    for term in terms {
        let in_title = find(&title_lower, term, 0).is_some();
        title_match |= in_title;
        if !in_title && find(&content_lower, term, 0).is_none() {
            return None;
        }
    }
    let mut lines = Vec::new();
    let mut count = 0;
    for (number, line) in body_lines(content) {
        if tasks.is_some_and(|t| !t.contains(&number)) {
            continue;
        }
        let ranges = matches(&lowered(line), terms);
        if ranges.is_empty() && (tasks.is_none() || !terms.is_empty()) {
            continue;
        }
        count += 1;
        if lines.len() < MAX_LINES {
            let line = line.trim_end_matches('\r');
            lines.push(LineHit { line: number, parts: parts(line, &ranges), reveal: visible(&plain_line(line)) });
        }
    }
    let more = count - lines.len();
    Some((NoteHits { rel, title, title_match, lines, more }, count))
}

pub fn search(root: &Path, query: &str, filters: &Filters) -> AppResult<SearchResults> {
    let (query, extra) = crate::search_query::parse(query);
    let terms = terms(&query);
    let tag = filters.tag.as_deref().map(|t| t.trim_start_matches('#').to_lowercase()).filter(|t| !t.is_empty());
    let folder = filters.folder.as_deref().map(|f| f.trim_matches('/')).filter(|f| !f.is_empty());
    if terms.is_empty() && tag.is_none() && folder.is_none() && !extra.any() {
        return Ok(SearchResults::default());
    }
    let start = match folder {
        Some(folder) => notes_root(root).join(folder),
        None => notes_root(root),
    };
    let mut found: Vec<(NoteHits, usize)> = Vec::new();
    let now = std::time::SystemTime::now();
    // `$updated` is decided by the file's time, before it is read.
    let fresh = |meta: &fs::Metadata| meta.modified().map_or(true, |m| extra.accepts_mtime(m, now));
    walk(root, &start, &fresh, &mut |rel, content| {
        if let Some(tag) = &tag {
            if !extract_tags(content).contains(tag) {
                return;
            }
        }
        if !extra.accepts_words(content) {
            return;
        }
        let tasks = extra.task_lines(&rel, content);
        if tasks.as_ref().is_some_and(Vec::is_empty) {
            return;
        }
        if let Some(hit) = search_note(rel, content, &terms, tasks.as_deref()) {
            found.push(hit);
        }
    })?;
    // Notes named by every word first, then the ones with most lines.
    found.sort_by(|(a, an), (b, bn)| {
        b.title_match
            .cmp(&a.title_match)
            .then(bn.cmp(an))
            .then_with(|| a.title.to_lowercase().cmp(&b.title.to_lowercase()))
    });
    let total_notes = found.len();
    let total_lines = found.iter().map(|(_, n)| n).sum();
    let notes = found.into_iter().take(MAX_NOTES).map(|(note, _)| note).collect();
    Ok(SearchResults { notes, total_lines, total_notes })
}

fn walk(root: &Path, dir: &Path, accept: &dyn Fn(&fs::Metadata) -> bool, visit: &mut dyn FnMut(String, &str)) -> AppResult<()> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Ok(());
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if entry.file_name().to_string_lossy().starts_with('.') {
            continue;
        }
        if path.is_dir() {
            walk(root, &path, accept, visit)?;
        } else if path.extension().is_some_and(|e| e == "md") {
            if !entry.metadata().is_ok_and(|meta| accept(&meta)) {
                continue;
            }
            let content = fs::read_to_string(&path).unwrap_or_default();
            visit(rel_of(root, &path)?, &content);
        }
    }
    Ok(())
}

#[cfg(test)]
#[path = "vault_search_tests.rs"]
mod tests;
