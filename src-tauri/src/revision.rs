//! A note's revision as agents see it: a short hash of its text. `read_note`
//! hands it out; a write that passes it back as `expectedRev` is refused when
//! the note has changed since (the user may be typing in it), so an agent never
//! overwrites an edit it has not seen. FNV-1a, written out so the value is the
//! same in every build (the app and an older `ornata` on the PATH agree).

use crate::error::{AppError, AppResult};

pub fn of(text: &str) -> String {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for byte in text.as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    format!("{:012x}", hash >> 16)
}

/// Refuse when `expected` is given and `current` no longer matches it.
pub fn check(rel: &str, current: &str, expected: Option<&str>) -> AppResult<()> {
    let Some(expected) = expected.map(str::trim).filter(|e| !e.is_empty()) else {
        return Ok(());
    };
    let now = of(current);
    if now == expected {
        return Ok(());
    }
    Err(AppError::Conflict(format!(
        "{rel} changed since you read it (expected rev {expected}, now {now}). \
         Read it again and redo the edit on the new text; do not overwrite it blindly."
    )))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn same_text_same_rev_and_any_change_moves_it() {
        assert_eq!(of("# Plan\n"), of("# Plan\n"));
        assert_ne!(of("# Plan\n"), of("# Plan \n"));
        assert_eq!(of("").len(), 12);
    }

    #[test]
    fn a_stale_rev_is_a_conflict_and_no_rev_is_not_checked() {
        let rev = of("a");
        assert!(check("n.md", "a", Some(&rev)).is_ok());
        assert!(check("n.md", "b", None).is_ok());
        assert!(check("n.md", "b", Some("")).is_ok());
        let err = check("n.md", "b", Some(&rev)).unwrap_err();
        assert!(matches!(err, AppError::Conflict(_)));
        assert!(err.to_string().contains("Read it again"));
    }
}
