//! A note's outline and its sections, for agents that read and edit one part of
//! a long note instead of the whole text. A section is a heading and every line
//! up to the next heading of the same or a higher level, so it holds its own
//! subsections. Headings inside fenced code and the frontmatter don't count.
//! Lines are zero-based, as in `tasks.rs`.

use serde::Serialize;

use crate::error::{AppError, AppResult};

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Heading {
    pub level: u8,
    pub title: String,
    pub line: usize,
    /// Lines in the section, the heading included.
    pub lines: usize,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Mode {
    /// New body under the kept heading.
    Replace,
    /// At the end of the section (after its subsections).
    Append,
    /// Right under the heading.
    Prepend,
}

impl Mode {
    pub fn parse(value: &str) -> AppResult<Self> {
        match value {
            "" | "replace" => Ok(Self::Replace),
            "append" => Ok(Self::Append),
            "prepend" => Ok(Self::Prepend),
            _ => Err(AppError::InvalidInput("mode must be replace, append or prepend".into())),
        }
    }
}

/// The text without its final newline, so the last section has no stray blank.
fn body(text: &str) -> (&str, bool) {
    match text.strip_suffix('\n') {
        Some(rest) => (rest, true),
        None => (text, false),
    }
}

fn atx(line: &str) -> Option<(u8, String)> {
    let trimmed = line.strip_prefix("   ").or_else(|| line.strip_prefix("  ")).or_else(|| line.strip_prefix(' ')).unwrap_or(line);
    let hashes = trimmed.bytes().take_while(|b| *b == b'#').count();
    if hashes == 0 || hashes > 6 {
        return None;
    }
    let rest = &trimmed[hashes..];
    if !(rest.is_empty() || rest.starts_with(' ') || rest.starts_with('\t')) {
        return None;
    }
    let title = rest.trim().trim_end_matches('#').trim_end().to_string();
    Some((hashes as u8, title))
}

fn fence(line: &str) -> Option<char> {
    let t = line.trim_start();
    (line.len() - t.len() <= 3)
        .then(|| ["```", "~~~"].iter().find(|f| t.starts_with(**f)).and_then(|f| f.chars().next()))
        .flatten()
}

pub fn outline(text: &str) -> Vec<Heading> {
    let (text, _) = body(text);
    let lines: Vec<&str> = text.split('\n').collect();
    let mut found: Vec<Heading> = Vec::new();
    let mut open: Option<char> = None;
    let mut start = 0;
    if lines.first().map(|l| l.trim_end()) == Some("---") {
        if let Some(close) = lines.iter().skip(1).position(|l| matches!(l.trim_end(), "---" | "...")) {
            start = close + 2;
        }
    }
    for (i, line) in lines.iter().enumerate().skip(start) {
        if let Some(mark) = fence(line) {
            open = match open {
                Some(o) if o == mark => None,
                None => Some(mark),
                other => other,
            };
            continue;
        }
        if open.is_some() {
            continue;
        }
        if let Some((level, title)) = atx(line) {
            found.push(Heading { level, title, line: i, lines: 0 });
        }
    }
    for i in 0..found.len() {
        let end = found[i + 1..].iter().find(|h| h.level <= found[i].level).map_or(lines.len(), |h| h.line);
        found[i].lines = end - found[i].line;
    }
    found
}

fn normal(title: &str) -> String {
    title.trim().trim_start_matches('#').trim().to_lowercase()
}

/// The heading named `title` (any case), or the one at `line`.
pub fn find(headings: &[Heading], title: &str, line: Option<usize>) -> AppResult<Heading> {
    if let Some(line) = line {
        return headings
            .iter()
            .find(|h| h.line == line)
            .cloned()
            .ok_or_else(|| AppError::NotFound(format!("no heading at line {line}; call get_outline for the headings")));
    }
    if title.trim().is_empty() {
        return Err(AppError::InvalidInput("heading or line is required".into()));
    }
    let wanted = normal(title);
    let hits: Vec<&Heading> = headings.iter().filter(|h| normal(&h.title) == wanted).collect();
    match hits.as_slice() {
        [one] => Ok((*one).clone()),
        [] => Err(AppError::NotFound(format!("no heading \"{}\"; call get_outline for the headings", title.trim()))),
        many => Err(AppError::InvalidInput(format!(
            "more than one heading \"{}\" (lines {}); pass line to pick one",
            title.trim(),
            many.iter().map(|h| h.line.to_string()).collect::<Vec<_>>().join(", ")
        ))),
    }
}

/// The section's Markdown, heading included.
pub fn read(text: &str, heading: &Heading) -> String {
    let (text, _) = body(text);
    let lines: Vec<&str> = text.split('\n').collect();
    lines[heading.line..heading.line + heading.lines].join("\n")
}

fn blank(line: &str) -> bool {
    line.trim().is_empty()
}

/// Lines that sit next to each other in Markdown without a blank between:
/// items of one list, rows of one table.
fn joins(a: &str, b: &str) -> bool {
    let item = |l: &str| {
        let t = l.trim_start();
        t.starts_with("- ") || t.starts_with("* ") || t.starts_with("+ ")
            || t.split_once(". ").is_some_and(|(n, _)| !n.is_empty() && n.bytes().all(|c| c.is_ascii_digit()))
    };
    let row = |l: &str| l.trim_start().starts_with('|');
    (item(a) && item(b)) || (row(a) && row(b))
}

/// `text` with `content` put into the section under `heading`.
pub fn edit(text: &str, heading: &Heading, mode: Mode, content: &str) -> String {
    let (base, trailing) = body(text);
    let lines: Vec<&str> = base.split('\n').collect();
    let added: Vec<&str> = content.trim_matches('\n').split('\n').collect();
    let added = if content.trim().is_empty() { Vec::new() } else { added };
    let start = heading.line + 1;
    let end = heading.line + heading.lines;
    let section = &lines[start..end];
    let lead = section.iter().take_while(|l| blank(l)).count();
    let tail = if lead == section.len() { 0 } else { section.iter().rev().take_while(|l| blank(l)).count() };
    let last = end == lines.len();

    let mut out: Vec<&str> = lines[..start].to_vec();
    let empty = lead == section.len();
    if empty || mode == Mode::Replace {
        if !added.is_empty() {
            out.push("");
            out.extend(&added);
        }
        if !last {
            out.push("");
        }
    } else {
        let (at, before, after) = match mode {
            Mode::Prepend => (start + lead, None, Some(section[lead])),
            _ => (end - tail, Some(section[section.len() - tail - 1]), None),
        };
        out.extend(&lines[start..at]);
        if let (Some(prev), Some(first)) = (before, added.first()) {
            if !joins(prev, first) {
                out.push("");
            }
        }
        out.extend(&added);
        if let (Some(next), Some(end_line)) = (after, added.last()) {
            if !joins(end_line, next) {
                out.push("");
            }
        }
        out.extend(&lines[at..end]);
    }
    out.extend(&lines[end..]);
    let mut joined = out.join("\n");
    if trailing {
        joined.push('\n');
    }
    joined
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOTE: &str = "---\ntitle: x\n# not a heading\n---\n# Plan\n\nIntro.\n\n## Goals\n\n- one\n- two\n\n```md\n## inside code\n```\n\n## Risks ##\n\nNone yet.\n";

    #[test]
    fn outline_skips_frontmatter_and_code_and_spans_subsections() {
        let o = outline(NOTE);
        let titles: Vec<_> = o.iter().map(|h| (h.level, h.title.as_str(), h.line)).collect();
        assert_eq!(titles, [(1, "Plan", 4), (2, "Goals", 8), (2, "Risks", 17)]);
        assert_eq!(o[0].lines, 16, "Plan runs to the end");
        assert_eq!(read(NOTE, &o[1]), "## Goals\n\n- one\n- two\n\n```md\n## inside code\n```\n");
    }

    #[test]
    fn find_by_title_or_line_and_ambiguity_is_explained() {
        let o = outline("# A\n## Same\n# B\n## Same\n");
        assert_eq!(find(&o, "a", None).unwrap().line, 0);
        assert!(find(&o, "Same", None).unwrap_err().to_string().contains("lines 1, 3"));
        assert_eq!(find(&o, "", Some(3)).unwrap().title, "Same");
        assert!(find(&o, "Nope", None).is_err());
    }

    #[test]
    fn append_and_prepend_keep_lists_together_and_paragraphs_apart() {
        let o = outline(NOTE);
        let goals = find(&o, "Goals", None).unwrap();
        let with_item = edit("# G\n\n- one\n\n# H\n", &find(&outline("# G\n\n- one\n\n# H\n"), "G", None).unwrap(), Mode::Append, "- two");
        assert_eq!(with_item, "# G\n\n- one\n- two\n\n# H\n");
        let risks = find(&o, "Risks", None).unwrap();
        let more = edit(NOTE, &risks, Mode::Append, "Budget.\n");
        assert!(more.ends_with("## Risks ##\n\nNone yet.\n\nBudget.\n"));
        let first = edit(NOTE, &goals, Mode::Prepend, "Why:");
        assert!(first.contains("## Goals\n\nWhy:\n\n- one"));
    }

    #[test]
    fn replace_keeps_the_heading_and_the_spacing_around_it() {
        let o = outline(NOTE);
        let goals = find(&o, "Goals", None).unwrap();
        let next = edit(NOTE, &goals, Mode::Replace, "- only\n");
        assert!(next.contains("## Goals\n\n- only\n\n## Risks ##"));
        let risks = find(&o, "Risks", None).unwrap();
        assert!(edit(NOTE, &risks, Mode::Replace, "").ends_with("## Risks ##\n"));
        let bare = "# A\n# B\n";
        assert_eq!(edit(bare, &outline(bare)[0], Mode::Append, "x"), "# A\n\nx\n\n# B\n");
    }
}
