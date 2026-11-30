use std::path::Path;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::error::{AppError, AppResult};
use crate::{line_diff, notes, revision, search, vault, vault_guard};

/// What a caller may do to the vault's notes.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum AgentPermission {
    #[default]
    ReadOnly,
    ReadWrite,
    FullAccess,
}

impl AgentPermission {
    fn permits(self, requirement: PermissionRequirement) -> bool {
        match requirement {
            PermissionRequirement::Write => self != Self::ReadOnly,
            PermissionRequirement::Destructive => self == Self::FullAccess,
        }
    }
}

#[derive(Clone, Copy)]
enum PermissionRequirement {
    Write,
    Destructive,
}

#[derive(Debug, Deserialize)]
pub struct BridgeRequest {
    pub(crate) resource: String,
    pub(crate) action: String,
    #[serde(default)]
    pub(crate) args: Value,
}

pub struct BridgeOutcome {
    pub value: Value,
}

pub fn execute(
    root: &Path,
    permission: AgentPermission,
    request: BridgeRequest,
) -> AppResult<BridgeOutcome> {
    match request.resource.as_str() {
        "notes" => execute_notes(root, permission, &request.action, &request.args),
        _ => Err(AppError::InvalidInput("unknown resource".into())),
    }
}

fn execute_notes(
    root: &Path,
    permission: AgentPermission,
    action: &str,
    args: &Value,
) -> AppResult<BridgeOutcome> {
    // Agents only ever touch notes that really live in the vault: a symlink in
    // notes/ pointing elsewhere is refused (see vault_guard).
    if let Some(path) = args.get("path").and_then(Value::as_str) {
        vault_guard::contained_rel(root, path)?;
    }
    let directory = optional_string(args, "directory");
    if !directory.is_empty() {
        vault_guard::contained_rel(root, directory)?;
    }
    let value = match action {
        "list" => serde_json::to_value(vault_guard::retain_tree(root, vault::scan_tree(root)?))?,
        "search" => {
            let query = required_string(args, "query")?;
            let limit = args
                .get("limit")
                .and_then(Value::as_u64)
                .unwrap_or(20)
                .min(100) as usize;
            let hits: Vec<_> = search::search_notes(root, query, limit)?
                .into_iter()
                .filter(|hit| vault_guard::rel_inside(root, &hit.rel))
                .collect();
            serde_json::to_value(hits)?
        }
        "read" => {
            let content = notes::read_note(root, required_string(args, "path")?)?;
            json!({ "rev": revision::of(&content), "content": content })
        }
        "create" => {
            require(permission, PermissionRequirement::Write, action)?;
            let rel = notes::create_note(
                root,
                optional_string(args, "directory"),
                required_string(args, "title")?,
            )?;
            let content = args.get("content").and_then(Value::as_str).unwrap_or("");
            if !content.is_empty() {
                notes::write_note_forced_snapshot(root, &rel, content)?;
            }
            json!({ "path": rel, "rev": revision::of(content) })
        }
        "update" => {
            require(permission, PermissionRequirement::Write, action)?;
            let path = required_string(args, "path")?;
            let content = required_string(args, "content")?;
            let current = notes::read_note(root, path)?;
            revision::check(path, &current, expected_rev(args))?;
            if dry_run(args) {
                return Ok(BridgeOutcome {
                    value: json!({ "path": path, "rev": revision::of(&current), "dryRun": true, "diff": line_diff::diff(&current, content) }),
                });
            }
            notes::write_note_forced_snapshot(root, path, content)?;
            json!({ "path": path, "rev": revision::of(content) })
        }
        "createFolder" => {
            require(permission, PermissionRequirement::Write, action)?;
            let rel = notes::create_folder(
                root,
                optional_string(args, "directory"),
                required_string(args, "name")?,
            )?;
            json!({ "path": rel })
        }
        "rename" => {
            require(permission, PermissionRequirement::Destructive, action)?;
            let rel = notes::rename_entry(
                root,
                required_string(args, "path")?,
                required_string(args, "title")?,
            )?;
            json!({ "path": rel })
        }
        "move" => {
            require(permission, PermissionRequirement::Destructive, action)?;
            let rel = notes::move_entry(
                root,
                required_string(args, "path")?,
                optional_string(args, "directory"),
            )?;
            json!({ "path": rel })
        }
        "delete" => {
            require(permission, PermissionRequirement::Destructive, action)?;
            notes::delete_entry(root, required_string(args, "path")?)?;
            json!({ "deleted": true })
        }
        _ => {
            return Err(AppError::InvalidInput(format!(
                "unknown notes action: {action}"
            )))
        }
    };
    Ok(BridgeOutcome { value })
}

fn require(
    permission: AgentPermission,
    needed: PermissionRequirement,
    action: &str,
) -> AppResult<()> {
    permission.permits(needed).then_some(()).ok_or_else(|| {
        AppError::InvalidInput(format!(
            "{action} is blocked in the selected permission mode"
        ))
    })
}

fn required_string<'a>(args: &'a Value, key: &str) -> AppResult<&'a str> {
    args.get(key)
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .ok_or_else(|| AppError::InvalidInput(format!("{key} is required")))
}

/// The `expectedRev` a write passes back from `read_note`, if any.
pub(crate) fn expected_rev(args: &Value) -> Option<&str> {
    args.get("expectedRev").and_then(Value::as_str)
}

/// `dryRun: true`: show the diff, write nothing.
pub(crate) fn dry_run(args: &Value) -> bool {
    args.get("dryRun").and_then(Value::as_bool).unwrap_or(false)
}

fn optional_string<'a>(args: &'a Value, key: &str) -> &'a str {
    args.get(key).and_then(Value::as_str).unwrap_or("")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vault::ensure_layout;
    use tempfile::tempdir;

    #[test]
    fn read_only_blocks_mutations() {
        let dir = tempdir().unwrap();
        ensure_layout(dir.path()).unwrap();
        let request: BridgeRequest = serde_json::from_value(json!({
            "resource": "notes", "action": "create", "args": { "title": "Nope" }
        }))
        .unwrap();
        assert!(execute(dir.path(), AgentPermission::ReadOnly, request).is_err());
    }

    #[test]
    fn read_write_creates_but_cannot_delete() {
        let dir = tempdir().unwrap();
        ensure_layout(dir.path()).unwrap();
        let create: BridgeRequest = serde_json::from_value(json!({
            "resource": "notes", "action": "create", "args": { "title": "Allowed", "content": "hello" }
        })).unwrap();
        let outcome = execute(dir.path(), AgentPermission::ReadWrite, create).unwrap();
        assert_eq!(outcome.value["path"], "Allowed.md");

        let delete: BridgeRequest = serde_json::from_value(json!({
            "resource": "notes", "action": "delete", "args": { "path": "Allowed.md" }
        }))
        .unwrap();
        assert!(execute(dir.path(), AgentPermission::ReadWrite, delete).is_err());
    }

    #[test]
    fn a_write_with_a_stale_rev_is_refused_and_leaves_the_note() {
        let dir = tempdir().unwrap();
        ensure_layout(dir.path()).unwrap();
        let run = |action: &str, args: Value| {
            let request = BridgeRequest { resource: "notes".into(), action: action.into(), args };
            execute(dir.path(), AgentPermission::ReadWrite, request).map(|o| o.value)
        };
        run("create", json!({ "title": "Plan", "content": "one\n" })).unwrap();
        let read = run("read", json!({ "path": "Plan.md" })).unwrap();
        let rev = read["rev"].as_str().unwrap().to_string();

        // The user saves in between; the agent's write on the old text is refused.
        notes::write_note(dir.path(), "Plan.md", "one\ntwo (typed by the user)\n").unwrap();
        let err = run("update", json!({ "path": "Plan.md", "content": "agent\n", "expectedRev": rev })).unwrap_err();
        assert!(matches!(err, AppError::Conflict(_)));
        assert!(notes::read_note(dir.path(), "Plan.md").unwrap().contains("typed by the user"));

        // With the fresh rev it goes through and hands back the next one.
        let fresh = run("read", json!({ "path": "Plan.md" })).unwrap()["rev"].clone();
        let done = run("update", json!({ "path": "Plan.md", "content": "agent\n", "expectedRev": fresh })).unwrap();
        assert_eq!(done["rev"], run("read", json!({ "path": "Plan.md" })).unwrap()["rev"]);
        // No rev: written as before (older agents keep working).
        assert!(run("update", json!({ "path": "Plan.md", "content": "again\n" })).is_ok());
    }

    #[test]
    fn unknown_resources_are_refused() {
        let request: BridgeRequest = serde_json::from_value(json!({
            "resource": "bash", "action": "run", "args": { "command": "ls" }
        }))
        .unwrap();
        assert!(execute(Path::new("/unused"), AgentPermission::FullAccess, request).is_err());
    }
}
