use super::*;
use std::path::PathBuf;

fn vault(files: &[(&str, &str)]) -> (tempfile::TempDir, PathBuf) {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().to_path_buf();
    for (rel, text) in files {
        let path = root.join("notes").join(rel);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }
    (dir, root)
}

/// Parts as one string with the matches in brackets.
fn marked(parts: &[Part]) -> String {
    parts.iter().map(|p| if p.hit { format!("[{}]", p.text) } else { p.text.clone() }).collect()
}

fn words(query: &str) -> Vec<String> {
    terms(query).iter().map(|t| t.iter().collect()).collect()
}

#[test]
fn terms_split_on_space_and_keep_quotes() {
    assert_eq!(words(r#"Alpha "big plan" beta alpha"#), ["alpha", "big plan", "beta"]);
    assert!(words("   ").is_empty());
}

#[test]
fn every_word_must_be_in_the_note_and_lines_with_any_are_listed() {
    let (_dir, root) = vault(&[
        ("a.md", "# Plan\n\nShip the alpha.\nNothing here.\nBeta later, alpha first.\n"),
        ("b.md", "only alpha\n"),
    ]);
    let found = search(&root, "ALPHA beta", &Filters::default()).unwrap();
    assert_eq!(found.total_notes, 1);
    let note = &found.notes[0];
    assert_eq!(note.rel, "a.md");
    let lines: Vec<(usize, String)> = note.lines.iter().map(|l| (l.line, marked(&l.parts))).collect();
    assert_eq!(lines, [(2, "Ship the [alpha].".to_string()), (4, "[Beta] later, [alpha] first.".to_string())]);
    assert_eq!(found.total_lines, 2);
}

#[test]
fn title_matches_come_first_and_count() {
    let (_dir, root) = vault(&[
        ("x.md", "roadmap\nroadmap\nroadmap\n"),
        ("Roadmap.md", "text\n"),
    ]);
    let found = search(&root, "roadmap", &Filters::default()).unwrap();
    assert_eq!(found.notes[0].rel, "Roadmap.md");
    assert!(found.notes[0].title_match);
    assert!(found.notes[0].lines.is_empty());
    assert_eq!(found.notes[1].lines.len(), 3);
}

#[test]
fn folder_and_tag_narrow_and_alone_list_notes() {
    let (_dir, root) = vault(&[
        ("work/a.md", "#urgent fix the build\n"),
        ("work/deep/b.md", "fix the docs\n"),
        ("home/c.md", "#urgent fix the sink\n"),
    ]);
    let in_work = Filters { folder: Some("work".into()), tag: None };
    let rels = |r: SearchResults| {
        let mut rels: Vec<String> = r.notes.into_iter().map(|n| n.rel).collect();
        rels.sort();
        rels
    };
    assert_eq!(rels(search(&root, "fix", &in_work).unwrap()), ["work/a.md", "work/deep/b.md"]);
    let urgent = Filters { folder: None, tag: Some("#Urgent".into()) };
    assert_eq!(rels(search(&root, "fix", &urgent).unwrap()), ["home/c.md", "work/a.md"]);
    // No words: the filters alone list their notes.
    assert_eq!(rels(search(&root, "", &urgent).unwrap()), ["home/c.md", "work/a.md"]);
    assert!(search(&root, "", &Filters::default()).unwrap().notes.is_empty());
}

#[test]
fn frontmatter_qualifies_a_note_but_is_not_listed() {
    let (_dir, root) = vault(&[("a.md", "---\nsource: wiki\n---\nbody\n")]);
    let found = search(&root, "wiki", &Filters::default()).unwrap();
    assert_eq!(found.total_notes, 1);
    assert!(found.notes[0].lines.is_empty());
}

#[test]
fn long_lines_are_cut_around_the_first_match() {
    let line = format!("{} needle {}", "word ".repeat(60), "tail ".repeat(60));
    let ranges = matches(&lowered(&line), &terms("needle"));
    let shown = marked(&parts(&line, &ranges));
    assert!(shown.starts_with('…') && shown.ends_with('…'), "{shown}");
    assert!(shown.contains("[needle]"));
    assert!(shown.chars().count() <= WINDOW + 4);
}

#[test]
fn case_folding_keeps_positions_in_the_original() {
    // `İ` lowers to two chars; it must not shift the match.
    let line = "İstanbul CAFÉ";
    let ranges = matches(&lowered(line), &terms("café"));
    assert_eq!(marked(&parts(line, &ranges)), "İstanbul [CAFÉ]");
}

#[test]
fn the_reveal_text_is_the_line_without_markers() {
    let (_dir, root) = vault(&[("a.md", "- [ ] call the plumber\n")]);
    let found = search(&root, "plumber", &Filters::default()).unwrap();
    assert_eq!(found.notes[0].lines[0].reveal, "call the plumber");
}

#[test]
fn listed_lines_are_capped_and_the_rest_counted() {
    let body = "hit\n".repeat(MAX_LINES + 5);
    let (_dir, root) = vault(&[("a.md", body.as_str())]);
    let found = search(&root, "hit", &Filters::default()).unwrap();
    assert_eq!(found.notes[0].lines.len(), MAX_LINES);
    assert_eq!(found.notes[0].more, 5);
    assert_eq!(found.total_lines, MAX_LINES + 5);
}

#[test]
fn the_reveal_text_drops_inline_markdown() {
    assert_eq!(visible("see **the** [plan](a/b.md) and `code` ![img](x.png)"), "see the plan and code");
    assert_eq!(visible("a [b] c (d)"), "a [b] c (d)");
}

#[test]
fn task_filter_lists_open_tasks_and_words_narrow_them() {
    let (_dir, root) = vault(&[
        ("p/Tasks.md", "- [ ] ship it !urgent\n- [ ] later !low\n- [x] old !urgent\nnote about !urgent\n"),
        ("q.md", "- [x] all done\n"),
    ]);
    let all = search(&root, "$task", &Filters::default()).unwrap();
    assert_eq!(all.total_notes, 1);
    assert_eq!(all.notes[0].lines.iter().map(|l| l.line).collect::<Vec<_>>(), [0, 1]);

    let urgent = search(&root, "$task !urgent", &Filters::default()).unwrap();
    assert_eq!(urgent.notes[0].lines.iter().map(|l| l.line).collect::<Vec<_>>(), [0]);
    assert_eq!(marked(&urgent.notes[0].lines[0].parts), "- [ ] ship it [!urgent]");

    let done = search(&root, "$task:done", &Filters::default()).unwrap();
    assert_eq!(done.total_notes, 2);
}

#[test]
fn updated_and_words_filter_notes() {
    let (_dir, root) = vault(&[("a.md", "one two three\n"), ("b.md", "one\n")]);
    assert_eq!(search(&root, "$updated:1d", &Filters::default()).unwrap().total_notes, 2);
    assert_eq!(search(&root, "$updated:>1d", &Filters::default()).unwrap().total_notes, 0);
    let long = search(&root, "one $words:>2", &Filters::default()).unwrap();
    assert_eq!(long.notes.iter().map(|n| n.rel.as_str()).collect::<Vec<_>>(), ["a.md"]);
}
