//! One part of a note at a time: the outline, one section to read, one section
//! to edit (see `sections.rs`). Long notes cost an agent far fewer tokens this
//! way, and an edit can't spill over into the rest of the note.

use std::path::Path;

use serde_json::{json, Value};

use super::tools::{arg, object, opt, Level, Tool};
use crate::agent_tools::{dry_run, expected_rev};
use crate::error::AppResult;
use crate::sections::{self, Mode};
use crate::{line_diff, notes, revision};

pub fn definitions() -> Vec<Tool> {
    let path = json!({ "type": "string", "description": "Note path relative to the vault's notes folder, e.g. projects/app.md" });
    let heading = json!({ "type": "string", "description": "The heading's text, without the #s (any case)" });
    let line = json!({ "type": "integer", "description": "The heading's line from get_outline; picks one when several headings share a name" });
    let tool = |name, description, needs, schema| Tool { name, description, needs, schema };
    vec![
        tool("get_outline", "A note's headings with their level, line and size in lines, and the note's rev. Read this first for a long note, then read only the sections you need.", Level::ReadOnly,
            object(json!({ "path": path }), &["path"])),
        tool("read_section", "Read one section of a note: the heading and everything under it up to the next heading of the same or a higher level (its subsections included). Returns the note's rev.", Level::ReadOnly,
            object(json!({ "path": path, "heading": heading, "line": line }), &["path"])),
        tool("edit_section", "Edit one section of a note. mode replace (default) puts content under the kept heading in place of what was there; append adds it at the end of the section, after its subsections; prepend adds it right under the heading. Pass expectedRev from read_section or get_outline; dryRun returns the diff without writing.", Level::Write,
            object(json!({
                "path": path, "heading": heading, "line": line,
                "content": { "type": "string", "description": "Markdown, without the heading" },
                "mode": { "type": "string", "enum": ["replace", "append", "prepend"] },
                "expectedRev": { "type": "string", "description": "The rev you read; refused with a conflict if the note changed since" },
                "dryRun": { "type": "boolean", "description": "Only return the diff the edit would make" },
            }), &["path", "content"])),
    ]
}

fn line_of(args: &Value) -> Option<usize> {
    args.get("line").and_then(Value::as_u64).map(|n| n as usize)
}

/// `None` when `name` is not one of these tools.
pub fn call(root: &Path, name: &str, args: &Value) -> Option<AppResult<Value>> {
    let run = || -> AppResult<Value> {
        let rel = arg(args, "path")?;
        let text = notes::read_note(root, rel)?;
        let rev = revision::of(&text);
        let headings = sections::outline(&text);
        match name {
            "get_outline" => Ok(json!({ "path": rel, "rev": rev, "headings": headings })),
            "read_section" => {
                let heading = sections::find(&headings, opt(args, "heading"), line_of(args))?;
                Ok(json!({
                    "path": rel, "rev": rev, "line": heading.line, "level": heading.level,
                    "content": sections::read(&text, &heading),
                }))
            }
            _ => {
                revision::check(rel, &text, expected_rev(args))?;
                let heading = sections::find(&headings, opt(args, "heading"), line_of(args))?;
                let mode = Mode::parse(opt(args, "mode"))?;
                let next = sections::edit(&text, &heading, mode, opt(args, "content"));
                if dry_run(args) {
                    return Ok(json!({ "path": rel, "rev": rev, "dryRun": true, "diff": line_diff::diff(&text, &next) }));
                }
                if next != text {
                    notes::write_note_forced_snapshot(root, rel, &next)?;
                }
                Ok(json!({ "path": rel, "rev": revision::of(&next), "line": heading.line }))
            }
        }
    };
    matches!(name, "get_outline" | "read_section" | "edit_section").then(run)
}

#[cfg(test)]
mod tests {
    use super::super::tools::call as tool;
    use super::*;
    use crate::vault::ensure_layout;
    use tempfile::tempdir;

    #[test]
    fn outline_then_one_section_read_and_edited_with_a_dry_run_first() {
        let dir = tempdir().unwrap();
        ensure_layout(dir.path()).unwrap();
        let root = dir.path();
        let w = Level::Write;
        let note = "# Week\n\n## Done\n\n- shipped\n\n## Next\n\n- plan\n";
        tool(root, w, "create_note", &json!({ "title": "Week", "content": note })).unwrap();

        let outline = tool(root, w, "get_outline", &json!({ "path": "Week.md" })).unwrap();
        assert_eq!(outline["headings"][1]["title"], "Done");
        let rev = outline["rev"].as_str().unwrap().to_string();
        let done = tool(root, w, "read_section", &json!({ "path": "Week.md", "heading": "done" })).unwrap();
        assert_eq!(done["content"], "## Done\n\n- shipped\n");

        let args = json!({ "path": "Week.md", "heading": "Done", "mode": "append", "content": "- tested", "expectedRev": rev, "dryRun": true });
        let preview = tool(root, w, "edit_section", &args).unwrap();
        assert_eq!(preview["diff"], "@@ -4,4 +4,5 @@\n \n - shipped\n+- tested\n \n ## Next\n");
        assert_eq!(notes::read_note(root, "Week.md").unwrap(), note, "a dry run writes nothing");

        let mut real = args.clone();
        real["dryRun"] = json!(false);
        tool(root, w, "edit_section", &real).unwrap();
        assert!(notes::read_note(root, "Week.md").unwrap().contains("- shipped\n- tested\n\n## Next"));
        let stale = tool(root, w, "edit_section", &real).unwrap_err();
        assert!(stale.to_string().contains("changed since you read it"));
        assert!(tool(root, Level::ReadOnly, "edit_section", &real).is_err());
    }
}
