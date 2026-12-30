//! What a device may send.

use serde::{Deserialize, Serialize};

pub const MAX_ITEMS: usize = 50;
/// D1 holds at most 2 MB in a row.
pub const MAX_BODY: usize = 1_900_000;

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    pub kind: String,
    pub id: String,
    /// JSON text, or null for a deleted item.
    pub body: Option<String>,
    pub changed_at: String,
}

#[derive(Deserialize, Debug)]
pub struct SyncRequest {
    /// The last `seq` this device has received.
    pub cursor: i64,
    pub items: Vec<Item>,
}

/// `2026-12-30T01:02:03.456Z`. Timestamps are compared as text, so the shape must be exact.
fn is_timestamp(v: &str) -> bool {
    v.len() == 24
        && v.bytes().enumerate().all(|(i, c)| match i {
            4 | 7 => c == b'-',
            10 => c == b'T',
            13 | 16 => c == b':',
            19 => c == b'.',
            23 => c == b'Z',
            _ => c.is_ascii_digit(),
        })
}

pub fn validate(req: &SyncRequest) -> Result<(), &'static str> {
    if req.cursor < 0 || req.items.len() > MAX_ITEMS {
        return Err("同期の範囲が正しくありません");
    }
    for item in &req.items {
        if !matches!(item.kind.as_str(), "character" | "part") || item.id.is_empty() || item.id.len() > 100 {
            return Err("同期する項目が正しくありません");
        }
        if !is_timestamp(&item.changed_at) {
            return Err("変更日時が正しくありません");
        }
        if let Some(body) = &item.body {
            if body.len() > MAX_BODY {
                return Err("項目が大きすぎます");
            }
            if serde_json::from_str::<serde::de::IgnoredAny>(body).is_err() {
                return Err("項目の中身が JSON ではありません");
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(kind: &str, changed_at: &str, body: Option<&str>) -> SyncRequest {
        SyncRequest {
            cursor: 0,
            items: vec![Item { kind: kind.into(), id: "a".into(), body: body.map(Into::into), changed_at: changed_at.into() }],
        }
    }

    #[test]
    fn accepts_changes_and_deletions() {
        assert!(validate(&item("character", "2026-12-30T01:02:03.456Z", Some("{}"))).is_ok());
        assert!(validate(&item("part", "2026-12-30T01:02:03.456Z", None)).is_ok());
    }

    #[test]
    fn rejects_what_would_break_comparison_or_storage() {
        assert!(validate(&item("other", "2026-12-30T01:02:03.456Z", None)).is_err());
        assert!(validate(&item("part", "2026-12-30 01:02:03", None)).is_err());
        assert!(validate(&item("part", "2026-12-30T01:02:03.456Z", Some("{"))).is_err());
    }
}
