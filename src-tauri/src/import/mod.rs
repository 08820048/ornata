//! Import another app's library into a new folder of the vault. The source is
//! only read, never changed. Notes are copied with their folders (Logseq's
//! `pages/` flattened, `a___b` namespaces made folders, journals renamed
//! `YYYY-MM-DD`), their links converted (`convert.rs`), images moved into
//! `.ornata/assets/` (the only folder the app shows pictures from), and every
//! other file copied next to the notes as it is. Hidden files, symlinks and the
//! apps' own settings (`.obsidian/`, Logseq's `logseq/`) are left out.

pub mod convert;
pub mod sources;

use std::collections::HashMap;
use std::fs;
use std::path::{Component, Path, PathBuf};

use serde::Serialize;

use crate::error::{AppError, AppResult};
use crate::util::sanitize_name;
use crate::{notes, vault};
use convert::{is_image, Links};
pub use sources::SourceKind;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportReport {
    /// The new folder, relative to `notes/`.
    pub folder: String,
    pub notes: usize,
    pub images: usize,
    pub files: usize,
    /// Links and embeds whose target was not among the imported files.
    pub unresolved: usize,
}

pub fn is_note(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower.ends_with(".md") || lower.ends_with(".markdown")
}

fn walk(root: &Path, kind: SourceKind) -> Vec<PathBuf> {
    let mut files = Vec::new();
    let mut stack = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        for entry in fs::read_dir(&dir).into_iter().flatten().flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            let Ok(file_type) = entry.file_type() else { continue };
            let app_dir = dir == root && kind == SourceKind::Logseq && name == "logseq";
            if name.starts_with('.') || file_type.is_symlink() || app_dir || name == "node_modules" {
                continue;
            }
            if file_type.is_dir() {
                stack.push(entry.path());
            } else if file_type.is_file() {
                files.push(entry.path());
            }
        }
    }
    files.sort();
    files
}

/// A note's path inside the import folder, without `.md`.
fn note_path(rel: &[String], kind: SourceKind) -> Vec<String> {
    let stem = |name: &str| name.rsplit_once('.').map_or(name, |(s, _)| s).to_string();
    let mut parts: Vec<String> = rel.to_vec();
    let last = stem(parts.last().map(String::as_str).unwrap_or(""));
    parts.pop();
    if kind == SourceKind::Logseq {
        match parts.first().map(String::as_str) {
            Some("pages") if parts.len() == 1 => {
                let name = convert::decode(&last.replace("___", "/"));
                return name.split('/').map(sanitize_name).collect();
            }
            Some("journals") if parts.len() == 1 => {
                let day = last.replace('_', "-");
                return vec!["journals".into(), sanitize_name(&day)];
            }
            _ => {}
        }
    }
    parts.push(last);
    parts.iter().map(|p| sanitize_name(p)).collect()
}

/// `a/./b/../c` → `a/c`, without touching the disk.
fn normalize(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for part in path.components() {
        match part {
            Component::ParentDir => {
                out.pop();
            }
            Component::CurDir => {}
            other => out.push(other),
        }
    }
    out
}

fn asset_name(name: &str) -> String {
    name.chars().map(|c| if c.is_alphanumeric() || "._-".contains(c) { c } else { '-' }).collect()
}

struct Plan {
    source: PathBuf,
    /// Source file → (vault rel, title) of every note.
    notes: HashMap<PathBuf, (String, String)>,
    by_path: HashMap<String, (String, String)>,
    by_name: HashMap<String, (String, String)>,
    /// Source file → asset name, and lower-cased file name → asset name.
    images: HashMap<PathBuf, String>,
    images_by_name: HashMap<String, String>,
}

struct NoteLinks<'a> {
    plan: &'a Plan,
    dir: PathBuf,
}

impl NoteLinks<'_> {
    fn near<'b, T>(&self, path: &str, map: &'b HashMap<PathBuf, T>) -> Option<&'b T> {
        [&self.dir, &self.plan.source].iter().find_map(|base| map.get(&normalize(&base.join(path))))
    }
}

impl Links for NoteLinks<'_> {
    fn wiki(&self, target: &str) -> Option<(String, String)> {
        let lower = target.trim().trim_end_matches(".md").replace('\\', "/").to_lowercase();
        let name = lower.rsplit('/').next().unwrap_or(&lower).to_string();
        self.plan.by_path.get(&lower).or_else(|| self.plan.by_name.get(&name)).cloned()
    }
    fn note_at(&self, path: &str) -> Option<(String, String)> {
        self.near(path, &self.plan.notes).cloned().or_else(|| self.wiki(path))
    }
    fn image(&self, target: &str) -> Option<String> {
        let name = target.rsplit(['/', '\\']).next().unwrap_or(target).to_lowercase();
        self.near(target, &self.plan.images).or_else(|| self.plan.images_by_name.get(&name)).cloned()
    }
}

pub fn import(root: &Path, source: &Path, kind: SourceKind) -> AppResult<ImportReport> {
    let source = dunce::canonicalize(source).map_err(|_| AppError::NotFound(source.display().to_string()))?;
    let vault_root = dunce::canonicalize(root)?;
    if !source.is_dir() {
        return Err(AppError::InvalidInput(format!("{} is not a folder", source.display())));
    }
    if source.starts_with(&vault_root) || vault_root.starts_with(&source) {
        return Err(AppError::InvalidInput("choose a folder outside this vault, and not one that holds it".into()));
    }
    let files = walk(&source, kind);
    let note_count = files.iter().filter(|f| is_note(&f.to_string_lossy())).count();
    if note_count == 0 {
        return Err(AppError::InvalidInput(format!("no Markdown notes in {}", source.display())));
    }
    let name = if kind == SourceKind::IaWriter { "iA Writer".to_string() } else { source.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| "Imported".into()) };
    let folder = notes::create_folder(root, "", &name)?;
    let notes_dir = vault::notes_root(root);
    let assets_dir = root.join(vault::ASSETS_DIR);

    let mut plan = Plan { source: source.clone(), notes: HashMap::new(), by_path: HashMap::new(), by_name: HashMap::new(), images: HashMap::new(), images_by_name: HashMap::new() };
    let mut taken: HashMap<String, usize> = HashMap::new();
    let mut others = Vec::new();
    for file in &files {
        let rel: Vec<String> = file.strip_prefix(&source).unwrap_or(file).components().map(|c| c.as_os_str().to_string_lossy().to_string()).collect();
        let file_name = rel.last().cloned().unwrap_or_default();
        if is_note(&file_name) {
            let parts = note_path(&rel, kind);
            let mut inside = parts.join("/");
            let n = taken.entry(inside.to_lowercase()).or_insert(0);
            *n += 1;
            if *n > 1 {
                inside = format!("{inside} {n}");
            }
            let title = inside.rsplit('/').next().unwrap_or(&inside).to_string();
            let entry = (format!("{folder}/{inside}.md"), title.clone());
            plan.by_path.entry(inside.to_lowercase()).or_insert_with(|| entry.clone());
            plan.by_name.entry(title.to_lowercase()).or_insert_with(|| entry.clone());
            plan.notes.insert(file.clone(), entry);
        } else if is_image(&file_name) {
            fs::create_dir_all(&assets_dir)?;
            let wanted = asset_name(&file_name);
            let (stem, ext) = wanted.rsplit_once('.').unwrap_or((&wanted, ""));
            let mut candidate = wanted.clone();
            let mut n = 2;
            while assets_dir.join(&candidate).exists() {
                candidate = format!("{stem}-{n}.{ext}");
                n += 1;
            }
            fs::copy(file, assets_dir.join(&candidate))?;
            plan.images_by_name.entry(file_name.to_lowercase()).or_insert_with(|| candidate.clone());
            plan.images.insert(file.clone(), candidate);
        } else {
            others.push((file.clone(), rel));
        }
    }

    for (file, rel) in &others {
        let target = notes_dir.join(&folder).join(rel.iter().collect::<PathBuf>());
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent)?;
        }
        fs::copy(file, target)?;
    }

    let mut unresolved = 0;
    for (file, (rel, _)) in &plan.notes {
        let target = vault::resolve_rel(root, rel)?;
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent)?;
        }
        let bytes = fs::read(file)?;
        match String::from_utf8(bytes) {
            Ok(text) => {
                let links = NoteLinks { plan: &plan, dir: file.parent().unwrap_or(&source).to_path_buf() };
                let converted = convert::convert(&text, &links);
                unresolved += converted.unresolved;
                fs::write(target, converted.text)?;
            }
            Err(raw) => fs::write(target, raw.into_bytes())?,
        }
    }
    Ok(ImportReport { folder, notes: plan.notes.len(), images: plan.images.len(), files: others.len(), unresolved })
}

#[cfg(test)]
mod tests;
