//! A three-way merge by lines, for an autosave that finds the note changed
//! on disk since the editor read it (an agent, another editor, sync): `base`
//! is what the editor last read or wrote, `ours` the editor's text now,
//! `theirs` the file now. Changes to different parts of the note are both
//! kept; changes that overlap, or touch, are a conflict and give `None`, and
//! the caller keeps its own text (the other one stays in the note's history).

/// Above this many cells (lines × lines of the part that differs) the diff
/// is not attempted and the merge counts as a conflict.
const MAX_CELLS: usize = 4_000_000;

/// Base lines `start..end` replaced by `lines`.
#[derive(Debug, PartialEq)]
struct Hunk<'a> {
    start: usize,
    end: usize,
    lines: Vec<&'a str>,
}

/// What `side` changed in `base`, as hunks in order; None when too large.
fn hunks<'a>(base: &[&'a str], side: &[&'a str]) -> Option<Vec<Hunk<'a>>> {
    let prefix = base.iter().zip(side).take_while(|(a, b)| a == b).count();
    let room = base.len().min(side.len()) - prefix;
    let suffix = base.iter().rev().zip(side.iter().rev()).take(room).take_while(|(a, b)| a == b).count();
    let old = &base[prefix..base.len() - suffix];
    let new = &side[prefix..side.len() - suffix];
    let (n, m) = (old.len(), new.len());
    if n.saturating_mul(m) > MAX_CELLS {
        return None;
    }
    // lcs[i][j]: common lines of old[i..] and new[j..].
    let width = m + 1;
    let mut lcs = vec![0u32; (n + 1) * width];
    for i in (0..n).rev() {
        for j in (0..m).rev() {
            lcs[i * width + j] = if old[i] == new[j] {
                lcs[(i + 1) * width + j + 1] + 1
            } else {
                lcs[(i + 1) * width + j].max(lcs[i * width + j + 1])
            };
        }
    }
    let mut out: Vec<Hunk<'a>> = Vec::new();
    let (mut i, mut j) = (0, 0);
    let mut open: Option<Hunk<'a>> = None;
    while i < n || j < m {
        if i < n && j < m && old[i] == new[j] {
            out.extend(open.take());
            i += 1;
            j += 1;
            continue;
        }
        let hunk = open.get_or_insert(Hunk { start: prefix + i, end: prefix + i, lines: Vec::new() });
        if j < m && (i == n || lcs[i * width + j + 1] >= lcs[(i + 1) * width + j]) {
            hunk.lines.push(new[j]);
            j += 1;
        } else {
            hunk.end += 1;
            i += 1;
        }
    }
    out.extend(open);
    Some(out)
}

/// Whether two hunks can't both apply: they overlap, start at one place, or
/// one ends where the other starts.
fn clash(a: &Hunk, b: &Hunk) -> bool {
    a.start <= b.end && b.start <= a.end
}

/// `ours` and `theirs` merged over `base`, or None on a conflict.
pub fn merge(base: &str, ours: &str, theirs: &str) -> Option<String> {
    if ours == theirs || theirs == base {
        return Some(ours.to_string());
    }
    if ours == base {
        return Some(theirs.to_string());
    }
    let base_lines: Vec<&str> = base.split('\n').collect();
    let ours_lines: Vec<&str> = ours.split('\n').collect();
    let theirs_lines: Vec<&str> = theirs.split('\n').collect();
    let mine = hunks(&base_lines, &ours_lines)?;
    let other = hunks(&base_lines, &theirs_lines)?;

    let mut all: Vec<&Hunk> = Vec::with_capacity(mine.len() + other.len());
    for hunk in &mine {
        if let Some(twin) = other.iter().find(|o| clash(hunk, o)) {
            // The same change made on both sides is no conflict.
            if *twin != *hunk {
                return None;
            }
        }
        all.push(hunk);
    }
    all.extend(other.iter().filter(|o| !mine.contains(o)));
    all.sort_by_key(|h| (h.start, h.end));

    let mut out: Vec<&str> = Vec::with_capacity(base_lines.len());
    let mut at = 0;
    for hunk in all {
        out.extend(&base_lines[at..hunk.start]);
        out.extend(&hunk.lines);
        at = hunk.end;
    }
    out.extend(&base_lines[at..]);
    Some(out.join("\n"))
}

#[cfg(test)]
mod tests {
    use super::*;

    const BASE: &str = "# Plan\n\nintro\n\n- [ ] a\n- [ ] b\n\n## Notes\n\nend\n";

    #[test]
    fn changes_in_different_places_are_both_kept() {
        let ours = BASE.replace("intro", "intro, typed by me");
        let theirs = BASE.replace("end\n", "end\nadded by the agent\n");
        let merged = merge(BASE, &ours, &theirs).unwrap();
        assert_eq!(merged, "# Plan\n\nintro, typed by me\n\n- [ ] a\n- [ ] b\n\n## Notes\n\nend\nadded by the agent\n");
    }

    #[test]
    fn a_line_changed_on_both_sides_is_a_conflict() {
        let ours = BASE.replace("- [ ] a", "- [ ] a, mine");
        let theirs = BASE.replace("- [ ] a", "- [x] a");
        assert_eq!(merge(BASE, &ours, &theirs), None);
        // Next to each other counts too: who knows how the two read together.
        let theirs = BASE.replace("- [ ] b", "- [x] b");
        assert_eq!(merge(BASE, &ours, &theirs), None);
    }

    #[test]
    fn one_side_unchanged_or_both_alike_takes_the_other() {
        let ours = BASE.replace("intro", "x");
        assert_eq!(merge(BASE, BASE, &ours).unwrap(), ours);
        assert_eq!(merge(BASE, &ours, BASE).unwrap(), ours);
        assert_eq!(merge(BASE, &ours, &ours).unwrap(), ours);
        let both = BASE.replace("end", "fin");
        let mine = both.replace("intro", "start");
        assert_eq!(merge(BASE, &mine, &both).unwrap(), mine);
    }

    #[test]
    fn deletions_and_insertions_merge() {
        let ours = BASE.replace("- [ ] b\n", "");
        let theirs = BASE.replace("# Plan\n", "# Plan\nby the agent\n");
        let merged = merge(BASE, &ours, &theirs).unwrap();
        assert_eq!(merged, "# Plan\nby the agent\n\nintro\n\n- [ ] a\n\n## Notes\n\nend\n");
    }
}
