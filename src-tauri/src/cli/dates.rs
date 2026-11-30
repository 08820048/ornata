//! Dates for the daily-note tools, in the local time zone.

use std::process::Command;

use serde_json::Value;

use super::tools::opt;
use crate::error::{AppError, AppResult};

/// `date` with a format; the local time zone needs no extra dependency.
/// `format` is a strftime pattern with a leading `+`.
pub(super) fn local(format: &str) -> String {
    #[cfg(windows)]
    let out = {
        use std::os::windows::process::CommandExt;
        let net = format
            .trim_start_matches('+')
            .replace("%Y", "yyyy").replace("%m", "MM").replace("%d", "dd")
            .replace("%H", "HH").replace("%M", "mm");
        Command::new("powershell")
            .args(["-NoProfile", "-Command", &format!("Get-Date -Format '{net}'")])
            .creation_flags(0x0800_0000)
            .output()
    };
    #[cfg(not(windows))]
    let out = Command::new("date").arg(format).output();
    out
        .ok()
        .and_then(|out| String::from_utf8(out.stdout).ok())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "1970-01-01".into())
}

pub(super) fn day(args: &Value) -> AppResult<String> {
    let date = opt(args, "date");
    if date.is_empty() {
        return Ok(local("+%Y-%m-%d"));
    }
    let ok = date.len() == 10
        && date.char_indices().all(|(i, c)| if i == 4 || i == 7 { c == '-' } else { c.is_ascii_digit() });
    ok.then(|| date.to_string())
        .ok_or_else(|| AppError::InvalidInput("date must look like 2026-10-18".into()))
}
