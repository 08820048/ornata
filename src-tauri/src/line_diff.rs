//! A small unified line diff, for agents' dry runs: what a write would change,
//! shown before it is made. Lines common to both ends are set aside first; the
//! middle is diffed by longest common subsequence, or shown as replaced in full
//! when it is too large for that.

const CONTEXT: usize = 2;
const MAX_CELLS: usize = 4_000_000;

#[derive(Clone, Copy, PartialEq)]
enum Op {
    Same,
    Gone,
    Added,
}

fn middle<'a>(old: &[&'a str], new: &[&'a str]) -> Vec<(Op, &'a str)> {
    let (n, m) = (old.len(), new.len());
    if n * m > MAX_CELLS {
        let mut out: Vec<_> = old.iter().map(|l| (Op::Gone, *l)).collect();
        out.extend(new.iter().map(|l| (Op::Added, *l)));
        return out;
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
    let (mut i, mut j, mut out) = (0, 0, Vec::new());
    while i < n || j < m {
        if i < n && j < m && old[i] == new[j] {
            out.push((Op::Same, old[i]));
            i += 1;
            j += 1;
        } else if i < n && (j == m || lcs[(i + 1) * width + j] >= lcs[i * width + j + 1]) {
            out.push((Op::Gone, old[i]));
            i += 1;
        } else {
            out.push((Op::Added, new[j]));
            j += 1;
        }
    }
    out
}

/// `-`/`+` lines with a little context, in `@@ -a,b +c,d @@` hunks (one-based,
/// as in `diff -u`). Empty when nothing changes.
pub fn diff(old: &str, new: &str) -> String {
    if old == new {
        return String::new();
    }
    let a: Vec<&str> = old.split('\n').collect();
    let b: Vec<&str> = new.split('\n').collect();
    let head = a.iter().zip(&b).take_while(|(x, y)| x == y).count();
    let tail = a[head..].iter().rev().zip(b[head..].iter().rev()).take_while(|(x, y)| x == y).count();
    let mut ops: Vec<(Op, &str)> = a[..head].iter().map(|l| (Op::Same, *l)).collect();
    ops.extend(middle(&a[head..a.len() - tail], &b[head..b.len() - tail]));
    ops.extend(a[a.len() - tail..].iter().map(|l| (Op::Same, *l)));

    let near: Vec<bool> = (0..ops.len())
        .map(|k| ops[k.saturating_sub(CONTEXT)..(k + CONTEXT + 1).min(ops.len())].iter().any(|(op, _)| *op != Op::Same))
        .collect();
    let (mut out, mut k, mut at_old, mut at_new) = (String::new(), 0, 0, 0);
    while k < ops.len() {
        if !near[k] {
            match ops[k].0 {
                Op::Same => { at_old += 1; at_new += 1; }
                Op::Gone => at_old += 1,
                Op::Added => at_new += 1,
            }
            k += 1;
            continue;
        }
        let end = (k..ops.len()).find(|&e| !near[e]).unwrap_or(ops.len());
        let hunk = &ops[k..end];
        let olds = hunk.iter().filter(|(op, _)| *op != Op::Added).count();
        let news = hunk.iter().filter(|(op, _)| *op != Op::Gone).count();
        out.push_str(&format!("@@ -{},{olds} +{},{news} @@\n", at_old + 1, at_new + 1));
        for (op, line) in hunk {
            let mark = match op { Op::Same => ' ', Op::Gone => '-', Op::Added => '+' };
            out.push(mark);
            out.push_str(line);
            out.push('\n');
        }
        at_old += olds;
        at_new += news;
        k = end;
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shows_only_what_changed_with_context() {
        let old = "a\nb\nc\nd\ne\nf\ng\n";
        let new = "a\nb\nc\nD\ne\nf\ng\n";
        assert_eq!(diff(old, new), "@@ -2,5 +2,5 @@\n b\n c\n-d\n+D\n e\n f\n");
        assert_eq!(diff(old, old), "");
    }

    #[test]
    fn additions_and_far_apart_edits_get_their_own_hunks() {
        let old = (1..=20).map(|n| n.to_string()).collect::<Vec<_>>().join("\n");
        let new = old.replacen("2\n", "2\nnew\n", 1).replace("19", "nineteen");
        let out = diff(&old, &new);
        assert_eq!(out.matches("@@").count(), 4, "{out}");
        assert!(out.contains("+new\n") && out.contains("-19\n+nineteen\n"));
    }
}
