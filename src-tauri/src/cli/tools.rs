use std::path::Path;

use serde_json::{json, Value};

use super::dates::day;
use crate::agent_tools::{self, AgentPermission, BridgeRequest};
use crate::config::CliAccess;
use crate::error::{AppError, AppResult};
use crate::{backlinks, line_diff, notes, revision, tasks, templates, vault, vault_guard};

/// What a connection may do, lowest to highest. A tool needs a level and is
/// refused below it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Level {
    Off,
    ReadOnly,
    Write,
    Destructive,
}

impl From<CliAccess> for Level {
    fn from(access: CliAccess) -> Self {
        match access {
            CliAccess::Off => Self::Off,
            CliAccess::ReadOnly => Self::ReadOnly,
            CliAccess::ReadWrite => Self::Write,
            CliAccess::Full => Self::Destructive,
        }
    }
}

impl Level {
    pub fn label(self) -> &'static str {
        match self {
            Self::Off => "off",
            Self::ReadOnly => "read-only",
            Self::Write => "read & write",
            Self::Destructive => "full access",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "off" => Some(Self::Off),
            "read" | "read-only" | "readonly" => Some(Self::ReadOnly),
            "write" | "read-write" | "readwrite" => Some(Self::Write),
            "full" | "destructive" => Some(Self::Destructive),
            _ => None,
        }
    }

    fn permission(self) -> AgentPermission {
        match self {
            Self::Off | Self::ReadOnly => AgentPermission::ReadOnly,
            Self::Write => AgentPermission::ReadWrite,
            Self::Destructive => AgentPermission::FullAccess,
        }
    }
}

pub struct Tool {
    pub name: &'static str,
    pub description: &'static str,
    pub needs: Level,
    pub schema: Value,
}

pub(super) fn object(properties: Value, required: &[&str]) -> Value {
    json!({ "type": "object", "properties": properties, "required": required })
}

pub fn tools() -> Vec<Tool> {
    let path = json!({ "type": "string", "description": "Note path relative to the vault's notes folder, e.g. projects/app.md" });
    let text = json!({ "type": "string", "description": "Markdown text" });
    let date = json!({ "type": "string", "description": "YYYY-MM-DD; defaults to today" });
    let rev = json!({ "type": "string", "description": "The rev read_note returned. The write is refused with a conflict if the note changed since; read it again and redo the edit." });
    let dry = json!({ "type": "boolean", "description": "Only return the diff the write would make" });
    let tool = |name, description, needs, schema| Tool { name, description, needs, schema };
    let mut all = vec![
        tool("vault_info", "Describe the vault: folder, note count, and what this connection may do.", Level::ReadOnly, object(json!({}), &[])),
        tool("list_notes", "List notes (path, title, modified time), optionally under one folder.", Level::ReadOnly,
            object(json!({ "folder": { "type": "string", "description": "Folder path prefix, e.g. projects" } }), &[])),
        tool("read_note", "Read a note's full Markdown, including any frontmatter, and its rev. Pass the rev back as expectedRev when you write, so you never overwrite a change you have not seen (the user may be editing the note).", Level::ReadOnly, object(json!({ "path": path }), &["path"])),
        tool("search_notes", "Search titles and content. Title matches rank first; titles also match from shorthand.", Level::ReadOnly,
            object(json!({ "query": { "type": "string" }, "limit": { "type": "integer", "description": "Default 20, max 100" } }), &["query"])),
        tool("open_in_app", "Show the user a note in Ornata, scrolled to a line (zero-based, as get_outline and list_tasks give it). Use it after an edit so they can see it; it changes nothing.", Level::ReadOnly,
            object(json!({ "path": path, "line": { "type": "integer" } }), &["path"])),
        tool("set_status", "Tell the user what you are working on, in one short present-tense line (e.g. \"Tidying this week's meeting notes\"). Ornata shows it in its status bar while you work and in its activity log. Call it when you start and whenever your focus changes; an empty text clears it.", Level::ReadOnly,
            object(json!({ "text": { "type": "string" } }), &["text"])),
        tool("get_backlinks", "Notes that link to a note, with the linking lines.", Level::ReadOnly, object(json!({ "path": path }), &["path"])),
        tool("list_tasks", "Every open `- [ ]` task across the vault, with note path and line.", Level::ReadOnly, object(json!({}), &[])),
        tool("get_daily_note", "Read a day's note (journal/YYYY-MM-DD.md). Reports exists:false when there is none.", Level::ReadOnly, object(json!({ "date": date }), &[])),
        tool("create_note", "Create a note, optionally with Markdown content.", Level::Write,
            object(json!({ "title": { "type": "string" }, "directory": { "type": "string", "description": "Folder path; default is the notes root" }, "content": text }), &["title"])),
        tool("update_note", "Replace a note's whole content. The previous text is kept in the note's history. Pass expectedRev from read_note.", Level::Write,
            object(json!({ "path": path, "content": text, "expectedRev": rev, "dryRun": dry }), &["path", "content"])),
        tool("append_to_note", "Append Markdown to the end of a note.", Level::Write,
            object(json!({ "path": path, "content": text, "expectedRev": rev, "dryRun": dry }), &["path", "content"])),
        tool("add_to_daily_note", "Append Markdown to a day's note, creating it from the daily template if needed.", Level::Write,
            object(json!({ "text": text, "date": date }), &["text"])),
        tool("complete_task", "Tick an open task. Pass the path, line, and text from list_tasks; refused if the line changed.", Level::Write,
            object(json!({ "path": path, "line": { "type": "integer" }, "text": { "type": "string" } }), &["path", "line", "text"])),
        tool("create_folder", "Create a folder.", Level::Write, object(json!({ "name": { "type": "string" }, "directory": { "type": "string" } }), &["name"])),
        tool("rename_note", "Rename a note or folder. Links that point to it are rewritten.", Level::Destructive,
            object(json!({ "path": path, "title": { "type": "string", "description": "New name" } }), &["path", "title"])),
        tool("move_note", "Move a note or folder into another folder. Links that point to it are rewritten.", Level::Destructive,
            object(json!({ "path": path, "directory": { "type": "string", "description": "Target folder; empty for the notes root" } }), &["path"])),
        tool("delete_note", "Move a note or folder to the system Trash.", Level::Destructive, object(json!({ "path": path }), &["path"])),
    ];
    all.extend(super::section_tools::definitions());
    all.extend(super::project_tools::definitions());
    all
}

pub(super) fn arg<'a>(args: &'a Value, key: &str) -> AppResult<&'a str> {
    args.get(key)
        .and_then(Value::as_str)
        .filter(|v| !v.trim().is_empty())
        .ok_or_else(|| AppError::InvalidInput(format!("{key} is required")))
}

pub(super) fn opt<'a>(args: &'a Value, key: &str) -> &'a str {
    args.get(key).and_then(Value::as_str).unwrap_or("")
}

fn bridge(root: &Path, level: Level, action: &str, args: Value) -> AppResult<Value> {
    let request = BridgeRequest { resource: "notes".into(), action: action.into(), args };
    Ok(agent_tools::execute(root, level.permission(), request)?.value)
}

fn exists(root: &Path, rel: &str) -> bool {
    notes::read_note(root, rel).is_ok()
}

/// `current` with `line` appended: exactly one newline between the old text
/// and the new, and one at the end.
fn appended(current: &str, line: &str) -> String {
    let base = current.trim_end_matches('\n');
    if base.is_empty() { format!("{}\n", line.trim_end()) } else { format!("{base}\n{}\n", line.trim_end()) }
}

/// Append `line` to `rel`; refused if `expected` is a stale rev. Returns the
/// new rev.
fn append(root: &Path, rel: &str, line: &str, expected: Option<&str>) -> AppResult<String> {
    let current = notes::read_note(root, rel)?;
    revision::check(rel, &current, expected)?;
    let next = appended(&current, line);
    notes::write_note_forced_snapshot(root, rel, &next)?;
    Ok(revision::of(&next))
}

/// Make sure `rel` (`dir/Name.md`) exists, creating the folder and the note.
fn ensure_note(root: &Path, dir: &str, name: &str, initial: &str) -> AppResult<String> {
    let rel = if dir.is_empty() { format!("{name}.md") } else { format!("{dir}/{name}.md") };
    if exists(root, &rel) {
        return Ok(rel);
    }
    if !dir.is_empty() && vault::resolve_rel(root, dir).map(|p| !p.is_dir()).unwrap_or(true) {
        notes::create_folder(root, "", dir)?;
    }
    let created = notes::create_note(root, dir, name)?;
    if !initial.is_empty() {
        notes::write_note_forced_snapshot(root, &created, initial)?;
    }
    Ok(created)
}

fn flatten(nodes: &[vault::TreeNode], folder: &str, out: &mut Vec<Value>) {
    for node in nodes {
        if let Some(children) = &node.children {
            flatten(children, folder, out);
        } else if folder.is_empty() || node.rel.starts_with(&format!("{folder}/")) {
            out.push(json!({ "path": node.rel, "title": node.name, "modifiedMs": node.modified_ms }));
        }
    }
}

pub fn call(root: &Path, level: Level, name: &str, args: &Value) -> AppResult<Value> {
    let tool = tools()
        .into_iter()
        .find(|t| t.name == name)
        .ok_or_else(|| AppError::InvalidInput(format!("unknown tool: {name}")))?;
    if level == Level::Off {
        return Err(AppError::InvalidInput("agent access to this vault is off — turn it on in Ornata Settings".into()));
    }
    if level < tool.needs {
        return Err(AppError::InvalidInput(format!(
            "{name} needs {} access, but this vault allows {} — change it in Ornata Settings",
            tool.needs.label(),
            level.label()
        )));
    }
    // Only notes that really live in the vault (not symlinks pointing out).
    if let Some(path) = args.get("path").and_then(Value::as_str) {
        vault_guard::contained_rel(root, path)?;
    }
    if let Some(result) = super::section_tools::call(root, name, args) {
        return result;
    }
    if let Some(result) = super::project_tools::call(root, name, args) {
        return result;
    }
    match name {
        "vault_info" => Ok(json!({
            "root": root,
            "notes": vault::note_files(root).len(),
            "access": level.label(),
        })),
        "list_notes" => {
            let mut out = Vec::new();
            let tree = vault_guard::retain_tree(root, vault::scan_tree(root)?);
            flatten(&tree, opt(args, "folder").trim_matches('/'), &mut out);
            Ok(Value::Array(out))
        }
        "read_note" => bridge(root, level, "read", json!({ "path": arg(args, "path")? })),
        "open_in_app" => {
            let rel = arg(args, "path")?;
            notes::read_note(root, rel)?;
            let line = args.get("line").and_then(Value::as_u64).map(|n| n as usize + 1);
            let url = crate::deep_link::note_url(rel, line);
            crate::deep_link::launch(&url).map_err(|e| AppError::Other(format!("{e} — is Ornata installed?")))?;
            Ok(json!({ "url": url }))
        }
        "set_status" => {
            let text: String = args.get("text").and_then(Value::as_str).unwrap_or("").trim().chars().take(140).collect();
            crate::agent_log::record_status(root, &text);
            Ok(json!({ "ok": true }))
        }
        "search_notes" => bridge(root, level, "search", args.clone()),
        "get_backlinks" => {
            let links: Vec<_> = backlinks::backlinks(root, arg(args, "path")?)?
                .into_iter()
                .filter(|link| vault_guard::rel_inside(root, &link.rel))
                .collect();
            Ok(serde_json::to_value(links)?)
        }
        "list_tasks" => {
            let open: Vec<_> = tasks::open_tasks(root)?
                .into_iter()
                .filter(|task| vault_guard::rel_inside(root, &task.rel))
                .collect();
            Ok(serde_json::to_value(open)?)
        }
        "get_daily_note" => {
            let rel = format!("journal/{}.md", day(args)?);
            vault_guard::contained_rel(root, &rel)?;
            Ok(match notes::read_note(root, &rel) {
                Ok(content) => json!({ "path": rel, "exists": true, "content": content }),
                Err(_) => json!({ "path": rel, "exists": false }),
            })
        }
        "create_note" => bridge(root, level, "create", args.clone()),
        "update_note" => bridge(root, level, "update", args.clone()),
        "create_folder" => bridge(root, level, "createFolder", args.clone()),
        "rename_note" => bridge(root, level, "rename", args.clone()),
        "move_note" => bridge(root, level, "move", args.clone()),
        "delete_note" => bridge(root, level, "delete", args.clone()),
        "append_to_note" => {
            let rel = arg(args, "path")?;
            if agent_tools::dry_run(args) {
                let current = notes::read_note(root, rel)?;
                revision::check(rel, &current, agent_tools::expected_rev(args))?;
                let diff = line_diff::diff(&current, &appended(&current, arg(args, "content")?));
                return Ok(json!({ "path": rel, "rev": revision::of(&current), "dryRun": true, "diff": diff }));
            }
            let rev = append(root, rel, arg(args, "content")?, agent_tools::expected_rev(args))?;
            Ok(json!({ "path": rel, "rev": rev }))
        }
        "add_to_daily_note" => {
            let date = day(args)?;
            vault_guard::contained_rel(root, &format!("journal/{date}.md"))?;
            let template = templates::read_template(root, "daily").unwrap_or_default();
            let rel = ensure_note(root, "journal", &date, &template)?;
            let rev = append(root, &rel, arg(args, "text")?, None)?;
            Ok(json!({ "path": rel, "rev": rev }))
        }
        "complete_task" => {
            let line = args
                .get("line")
                .and_then(Value::as_u64)
                .ok_or_else(|| AppError::InvalidInput("line is required".into()))? as usize;
            tasks::complete_task(root, arg(args, "path")?, line, arg(args, "text")?)?;
            Ok(json!({ "completed": true }))
        }
        _ => Err(AppError::InvalidInput(format!("unknown tool: {name}"))),
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use crate::vault_guard::fixture::escape;

    fn text(value: &Value) -> String {
        value.to_string()
    }

    #[test]
    fn agents_cannot_read_or_write_through_links_out_of_the_vault() {
        let v = escape();
        let all = Level::Destructive;
        assert!(call(&v.root, all, "read_note", &json!({ "path": "ok.md" })).is_ok());
        assert!(call(&v.root, all, "read_note", &json!({ "path": "alias.md" })).is_ok());
        for path in ["evil.md", "linked/secret.md", "dangling.md"] {
            assert!(call(&v.root, all, "read_note", &json!({ "path": path })).is_err(), "{path}");
            assert!(call(&v.root, all, "append_to_note", &json!({ "path": path, "content": "x" })).is_err(), "{path}");
            assert!(call(&v.root, all, "update_note", &json!({ "path": path, "content": "x" })).is_err(), "{path}");
            assert!(call(&v.root, all, "delete_note", &json!({ "path": path })).is_err(), "{path}");
        }
        assert!(call(&v.root, all, "create_note", &json!({ "title": "x", "directory": "linked" })).is_err());
        assert_eq!(std::fs::read_to_string(&v.secret).unwrap(), "TOP SECRET\n- [ ] outside task");
    }

    #[test]
    fn lists_search_tasks_and_links_leave_out_what_points_outside() {
        let v = escape();
        let r = Level::ReadOnly;
        let listed = text(&call(&v.root, r, "list_notes", &json!({})).unwrap());
        assert!(listed.contains("ok.md") && !listed.contains("evil") && !listed.contains("linked"));
        let found = text(&call(&v.root, r, "search_notes", &json!({ "query": "secret" })).unwrap());
        assert!(found.contains("ok.md") && !found.contains("TOP SECRET") && !found.contains("evil"));
        let tasks = text(&call(&v.root, r, "list_tasks", &json!({})).unwrap());
        assert!(tasks.contains("inside task") && !tasks.contains("outside task"));
    }
}
