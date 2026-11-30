use super::*;
use crate::vault::ensure_layout;
use tempfile::tempdir;

fn write(path: &Path, text: &str) {
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, text).unwrap();
}

#[test]
fn an_obsidian_vault_comes_in_with_links_images_and_files_and_is_left_alone() {
    let dir = tempdir().unwrap();
    let root = dir.path().join("vault");
    fs::create_dir_all(&root).unwrap();
    ensure_layout(&root).unwrap();
    let src = dir.path().join("My Vault");
    write(&src.join("Home.md"), "---\ntags: [a]\n---\nSee [[Plan]], [[work/Plan#Goals|goals]] and [[Missing]].\n![[Pasted image 1.png]]\n![[spec.pdf]]\n[rel](work/Plan.md)\n");
    write(&src.join("work/Plan.md"), "# Goals\nBack to [[Home]].\n");
    write(&src.join("attachments/Pasted image 1.png"), "png");
    write(&src.join("attachments/spec.pdf"), "pdf");
    write(&src.join(".obsidian/app.json"), "{}");
    write(&src.join(".trash/old.md"), "gone");

    let report = import(&root, &src, SourceKind::Obsidian).unwrap();
    assert_eq!(report, ImportReport { folder: "My Vault".into(), notes: 2, images: 1, files: 1, unresolved: 1 });

    let home = notes::read_note(&root, "My Vault/Home.md").unwrap();
    assert!(home.starts_with("---\ntags: [a]\n---\n"), "frontmatter kept: {home}");
    assert!(home.contains("See [Plan](My%20Vault/work/Plan.md), [goals](My%20Vault/work/Plan.md#Goals) and [[Missing]]."), "{home}");
    assert!(home.contains("![](.ornata/assets/Pasted-image-1.png)"));
    assert!(home.contains("![[spec.pdf]]") && home.contains("[rel](My%20Vault/work/Plan.md)"));
    assert_eq!(notes::read_note(&root, "My Vault/work/Plan.md").unwrap(), "# Goals\nBack to [Home](My%20Vault/Home.md).\n");
    assert!(root.join(".ornata/assets/Pasted-image-1.png").is_file());
    assert!(root.join("notes/My Vault/attachments/spec.pdf").is_file());
    assert!(!root.join("notes/My Vault/.obsidian").exists() && !root.join("notes/My Vault/.trash").exists());
    // The source is untouched.
    assert!(fs::read_to_string(src.join("Home.md")).unwrap().contains("[[Plan]]"));

    // A second import of the same library gets its own folder and its own image names.
    let again = import(&root, &src, SourceKind::Obsidian).unwrap();
    assert_eq!(again.folder, "My Vault 2");
    assert!(notes::read_note(&root, "My Vault 2/Home.md").unwrap().contains("Pasted-image-1-2.png"));
}

#[test]
fn a_logseq_graph_flattens_pages_and_names_journals_by_date() {
    let dir = tempdir().unwrap();
    let root = dir.path().join("vault");
    fs::create_dir_all(&root).unwrap();
    ensure_layout(&root).unwrap();
    let src = dir.path().join("graph");
    write(&src.join("pages/Projects___Ornata.md"), "- shipping\n  - see [[Reading List]]\n");
    write(&src.join("pages/Reading List.md"), "- ![cover](../assets/cover.png)\n- [[projects/ornata]]\n");
    write(&src.join("journals/2026_11_30.md"), "- worked on [[Projects/Ornata]]\n");
    write(&src.join("assets/cover.png"), "png");
    write(&src.join("logseq/config.edn"), "{}");
    write(&src.join("logseq/bak/pages/Old.md"), "old");

    let report = import(&root, &src, SourceKind::Logseq).unwrap();
    assert_eq!((report.notes, report.images, report.files, report.unresolved), (3, 1, 0, 0));
    assert!(notes::read_note(&root, "graph/Projects/Ornata.md").unwrap().contains("[Reading List](graph/Reading%20List.md)"));
    let list = notes::read_note(&root, "graph/Reading List.md").unwrap();
    assert_eq!(list, "- ![cover](.ornata/assets/cover.png)\n- [Ornata](graph/Projects/Ornata.md)\n");
    assert!(notes::read_note(&root, "graph/journals/2026-11-30.md").unwrap().contains("[Ornata](graph/Projects/Ornata.md)"));
    assert!(!root.join("notes/graph/logseq").exists());
}

#[test]
fn folders_inside_the_vault_or_without_notes_are_refused() {
    let dir = tempdir().unwrap();
    let root = dir.path().join("vault");
    fs::create_dir_all(&root).unwrap();
    ensure_layout(&root).unwrap();
    write(&root.join("notes/x.md"), "x");
    assert!(import(&root, &root.join("notes"), SourceKind::Markdown).is_err());
    assert!(import(&root, dir.path(), SourceKind::Markdown).is_err(), "a folder that holds the vault");
    let empty = dir.path().join("empty");
    write(&empty.join("a.png"), "png");
    assert!(import(&root, &empty, SourceKind::Markdown).unwrap_err().to_string().contains("no Markdown"));
    assert!(!root.join("notes/empty").exists(), "nothing is created for a refused import");
}
