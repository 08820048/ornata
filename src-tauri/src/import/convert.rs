//! Turns another app's links into Ornata's while a note is imported:
//! `[[wiki]]` / `[[target#heading|alias]]` → `[text](vault/path.md)`,
//! `![[image.png]]` and relative `![](img.png)` → `![](.ornata/assets/…)`,
//! relative `[x](other.md)` → the vault path, `![[note]]` → a link to it.
//! Code (fenced and inline) is left alone, and a target that names nothing
//! that was imported stays as it was written (and is counted), so nothing is
//! lost.

use crate::vault::ASSETS_DIR;

/// What the notes being imported can resolve to.
pub trait Links {
    /// The note a wiki target names (a path or a bare name): its vault rel and title.
    fn wiki(&self, target: &str) -> Option<(String, String)>;
    /// The note a relative Markdown link points to, from the current note.
    fn note_at(&self, path: &str) -> Option<(String, String)>;
    /// The asset file an image (wiki name or relative path) was copied to.
    fn image(&self, target: &str) -> Option<String>;
}

pub struct Converted {
    pub text: String,
    pub unresolved: usize,
}

const IMAGE_EXTS: &[&str] = &["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif"];

pub fn is_image(name: &str) -> bool {
    name.rsplit_once('.').is_some_and(|(_, ext)| IMAGE_EXTS.contains(&ext.to_ascii_lowercase().as_str()))
}

/// Like `encodeURIComponent` (what the app writes, `relToHref`), but leaving
/// the characters `decodeURI` would not turn back.
fn encode(segment: &str) -> String {
    let mut out = String::new();
    for c in segment.chars() {
        if c.is_ascii_alphanumeric() || "-_.!~*';,@&=+$".contains(c) {
            out.push(c);
        } else {
            let mut buf = [0u8; 4];
            for b in c.encode_utf8(&mut buf).bytes() {
                out.push_str(&format!("%{b:02X}"));
            }
        }
    }
    out
}

pub fn href(rel: &str) -> String {
    rel.split('/').map(encode).collect::<Vec<_>>().join("/")
}

pub fn decode(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        let hex = |b: u8| (b as char).to_digit(16).map(|d| d as u8);
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(hi), Some(lo)) = (hex(bytes[i + 1]), hex(bytes[i + 2])) {
                out.push(hi * 16 + lo);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8(out).unwrap_or_else(|_| text.to_string())
}

fn external(dest: &str) -> bool {
    let scheme = dest.split_once(':').is_some_and(|(s, _)| {
        !s.is_empty() && s.chars().next().is_some_and(|c| c.is_ascii_alphabetic()) && s.chars().all(|c| c.is_ascii_alphanumeric() || "+.-".contains(c))
    });
    scheme || dest.starts_with('#') || dest.starts_with('/')
}

fn escape_text(text: &str) -> String {
    text.replace('[', "\\[").replace(']', "\\]")
}

fn asset(name: &str) -> String {
    format!("{ASSETS_DIR}/{name}")
}

struct Pass<'a> {
    links: &'a dyn Links,
    unresolved: usize,
}

impl Pass<'_> {
    /// `[[inner]]` → a Markdown link, or None to keep it.
    fn wiki(&mut self, inner: &str) -> Option<String> {
        let (target, alias) = match inner.split_once('|') {
            Some((t, a)) => (t.trim_end_matches('\\'), Some(a.trim())),
            None => (inner, None),
        };
        let (name, heading) = match target.split_once('#') {
            Some((n, h)) if !h.starts_with('^') => (n, Some(h.trim())),
            Some((n, _)) => (n, None),
            None => (target, None),
        };
        if name.trim().is_empty() {
            return None; // a heading of the same note
        }
        let Some((rel, title)) = self.links.wiki(name.trim()) else {
            self.unresolved += 1;
            return None;
        };
        let heading = heading.filter(|h| !h.is_empty());
        let text = match (alias, heading) {
            (Some(a), _) if !a.is_empty() => a.to_string(),
            (_, Some(h)) => format!("{title} › {h}"),
            _ => title,
        };
        let anchor = heading.map(|h| format!("#{}", encode(h))).unwrap_or_default();
        Some(format!("[{}]({}{anchor})", escape_text(&text), href(&rel)))
    }

    /// `![[inner]]`: an image, or a note shown as a link to it.
    fn embed(&mut self, inner: &str) -> Option<String> {
        let target = inner.split('|').next().unwrap_or("").trim();
        if is_image(target) {
            return match self.links.image(target) {
                Some(name) => Some(format!("![]({})", asset(&name))),
                None => {
                    self.unresolved += 1;
                    None
                }
            };
        }
        if target.rsplit_once('.').is_some_and(|(_, ext)| !ext.eq_ignore_ascii_case("md") && !ext.contains(' ')) {
            return None; // a PDF or other file: copied as it is, the embed stays
        }
        self.wiki(inner)
    }

    /// `[text](dest)` / `![alt](dest)` with a relative destination → new destination.
    fn destination(&mut self, image: bool, dest: &str) -> Option<String> {
        if external(dest) {
            return None;
        }
        let decoded = decode(dest);
        if image {
            return self.links.image(&decoded).map(|name| asset(&name));
        }
        let (path, anchor) = match decoded.split_once('#') {
            Some((p, a)) => (p, format!("#{}", encode(a))),
            None => (decoded.as_str(), String::new()),
        };
        if !path.to_ascii_lowercase().ends_with(".md") {
            return None;
        }
        self.links.note_at(path).map(|(rel, _)| format!("{}{anchor}", href(&rel)))
    }

    /// One Markdown link starting at `[` (`start` may point at its `!`): the
    /// rewritten link and where it ends, or None when it isn't one.
    fn markdown_link(&mut self, s: &str, start: usize) -> Option<(String, usize)> {
        let image = s[start..].starts_with('!');
        let open = start + usize::from(image);
        let close = open + s[open..].find(']')?;
        if !s[close + 1..].starts_with('(') {
            return None;
        }
        let body = close + 2;
        let (dest, dest_end, angled) = if s[body..].starts_with('<') {
            let end = body + 1 + s[body + 1..].find('>')?;
            (&s[body + 1..end], end + 1, true)
        } else {
            let end = body + s[body..].find(|c: char| c == ')' || c.is_whitespace()).unwrap_or(s.len() - body);
            (&s[body..end], end, false)
        };
        let end = dest_end + s[dest_end..].find(')')? + 1;
        let next = self.destination(image, dest)?;
        let next = if angled { format!("<{next}>") } else { next };
        Some((format!("{}{next}{}", &s[start..body], &s[dest_end..end]), end))
    }

    fn line(&mut self, line: &str) -> String {
        let mut out = String::with_capacity(line.len());
        let mut i = 0;
        while i < line.len() {
            let rest = &line[i..];
            if rest.starts_with('`') {
                let run = rest.bytes().take_while(|b| *b == b'`').count();
                let fence = &rest[..run];
                let close = rest[run..].find(fence).map(|p| run + p + run);
                let span = close.unwrap_or(run);
                out.push_str(&rest[..span]);
                i += span;
                continue;
            }
            let (embed, open) = if rest.starts_with("![[") { (true, 3) } else if rest.starts_with("[[") { (false, 2) } else { (false, 0) };
            if open > 0 {
                if let Some(close) = rest[open..].find("]]") {
                    let inner = &rest[open..open + close];
                    let done = if embed { self.embed(inner) } else { self.wiki(inner) };
                    out.push_str(&done.unwrap_or_else(|| rest[..open + close + 2].to_string()));
                    i += open + close + 2;
                    continue;
                }
            }
            if rest.starts_with("![") || rest.starts_with('[') {
                if let Some((link, end)) = self.markdown_link(line, i) {
                    out.push_str(&link);
                    i = end;
                    continue;
                }
            }
            let c = rest.chars().next().unwrap_or(' ');
            out.push(c);
            i += c.len_utf8();
        }
        out
    }
}

pub fn convert(text: &str, links: &dyn Links) -> Converted {
    let mut pass = Pass { links, unresolved: 0 };
    let mut fence: Option<String> = None;
    let mut lines = Vec::new();
    for line in text.split('\n') {
        let t = line.trim_start();
        let mark = ["```", "~~~"].iter().find(|f| t.starts_with(**f));
        if let Some(mark) = mark {
            let tick = mark.as_bytes()[0] as char;
            let run: String = t.chars().take_while(|c| *c == tick).collect();
            fence = match &fence {
                Some(open) if run.starts_with(open.as_str()) => None,
                None => Some(run),
                other => other.clone(),
            };
            lines.push(line.to_string());
            continue;
        }
        lines.push(if fence.is_some() { line.to_string() } else { pass.line(line) });
    }
    Converted { text: lines.join("\n"), unresolved: pass.unresolved }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Fake;
    impl Links for Fake {
        fn wiki(&self, target: &str) -> Option<(String, String)> {
            match target.to_lowercase().as_str() {
                "plan" | "work/plan" => Some(("Imported/work/Plan.md".into(), "Plan".into())),
                "a b" => Some(("Imported/A b.md".into(), "A b".into())),
                _ => None,
            }
        }
        fn note_at(&self, path: &str) -> Option<(String, String)> {
            (path == "../work/Plan.md" || path == "Plan.md").then(|| ("Imported/work/Plan.md".into(), "Plan".into()))
        }
        fn image(&self, target: &str) -> Option<String> {
            matches!(target, "Pasted image 1.png" | "../assets/pic.png").then(|| "Pasted-image-1.png".into())
        }
    }

    fn run(text: &str) -> (String, usize) {
        let c = convert(text, &Fake);
        (c.text, c.unresolved)
    }

    #[test]
    fn wiki_links_become_vault_links_with_headings_and_aliases() {
        assert_eq!(run("See [[Plan]] and [[work/plan#Next steps|the next steps]]."),
            ("See [Plan](Imported/work/Plan.md) and [the next steps](Imported/work/Plan.md#Next%20steps).".into(), 0));
        assert_eq!(run("[[Plan#Goals]] [[a b]] [[Plan#^block]]").0,
            "[Plan › Goals](Imported/work/Plan.md#Goals) [A b](Imported/A%20b.md) [Plan](Imported/work/Plan.md)");
        assert_eq!(run("| [[Plan\\|alias]] |").0, "| [alias](Imported/work/Plan.md) |");
    }

    #[test]
    fn images_and_relative_links_point_into_the_vault() {
        assert_eq!(run("![[Pasted image 1.png|300]]").0, "![](.ornata/assets/Pasted-image-1.png)");
        assert_eq!(run("![pic](../assets/pic.png \"cap\")").0, "![pic](.ornata/assets/Pasted-image-1.png \"cap\")");
        assert_eq!(run("[go](../work/Plan.md#Top) [web](https://x.y/a.md)").0,
            "[go](Imported/work/Plan.md#Top) [web](https://x.y/a.md)");
        assert_eq!(run("![[Plan]]").0, "[Plan](Imported/work/Plan.md)");
        assert_eq!(run("![[report.pdf]]"), ("![[report.pdf]]".into(), 0));
    }

    #[test]
    fn unknown_targets_and_code_are_left_as_written() {
        assert_eq!(run("[[Nowhere]] ![[gone.png]]"), ("[[Nowhere]] ![[gone.png]]".into(), 2));
        assert_eq!(run("`[[Plan]]` ``a ` [[Plan]]``").0, "`[[Plan]]` ``a ` [[Plan]]``");
        assert_eq!(run("```\n[[Plan]]\n```\n[[Plan]]").0, "```\n[[Plan]]\n```\n[Plan](Imported/work/Plan.md)");
        assert_eq!(run("[[#Same note]] [not a link] [x] (y)").0, "[[#Same note]] [not a link] [x] (y)");
        assert_eq!(decode("A%20b%E4%B8%AD"), "A b中");
        assert_eq!(href("文件夹/A (1).md"), "%E6%96%87%E4%BB%B6%E5%A4%B9/A%20%281%29.md");
    }
}
